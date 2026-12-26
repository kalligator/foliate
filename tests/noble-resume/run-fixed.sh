#!/usr/bin/env bash
set -euo pipefail
[[ $# -ge 2 && -f $1 ]] || { echo "Usage: $0 package.deb repo [source-override-dir] [guarded|unguarded]"; exit 2; }
pkg=$(realpath "$1"); repo=$(realpath "$2"); override=${3:-}; mode=${4:-guarded}; here=$(cd -- "$(dirname -- "$0")" && pwd)
a=$(mktemp -d); mock=''; trap 'rc=$?; [[ -z $mock ]] || kill "$mock" 2>/dev/null || true; echo "Evidence: $a"; exit "$rc"' EXIT
cp -a "$repo/src" "$a/src"; if [[ -n "$override" ]]; then path="$override/app/new/src"; [[ $mode == guarded ]] || path="$override/initial/app/new/src"; cp "$path/book-viewer.js" "$a/src/book-viewer.js"; cp "$path/data.js" "$a/src/data.js"; cp "$path/reader/reader.js" "$a/src/reader/reader.js"; cp "$override/renderer/new/view.js" "$a/src/foliate-js/view.js"; fi
mkdir -p "$a"/{home,data,config,cache,runtime}; chmod 700 "$a/runtime"
app=com.github.johnfactotum.Foliate; dpkg-deb -x "$pkg" "$a/root"; glib-compile-schemas "$a/root/usr/share/glib-2.0/schemas"
sed "s@'/usr/share'@'$a/root/usr/share'@g" "$a/root/usr/bin/foliate" > "$a/launch.js"
/usr/bin/python3 "$here/fixed-fixture.py" "$a/fixed.epub"
/usr/bin/python3 "$here/instrument.py" "$a/src" "$here/fixed-probe.js"
glib-compile-resources --sourcedir="$a/src" --target="$a/root/usr/share/$app/$app.gresource" "$a/src/gresource.xml"
cat > "$a/bus.conf" <<EOF
<!DOCTYPE busconfig PUBLIC "-//freedesktop//DTD D-Bus Bus Configuration 1.0//EN" "http://www.freedesktop.org/standards/dbus/1.0/busconfig.dtd">
<busconfig><type>session</type><listen>unix:tmpdir=$a/runtime</listen><auth>EXTERNAL</auth><policy context="default"><allow send_destination="*" eavesdrop="true"/><allow eavesdrop="true"/><allow own="*"/></policy></busconfig>
EOF
/usr/bin/python3 "$here/ssip.py" "$a/fixed.sock" fixed > "$a/mock.log" 2>&1 & mock=$!
for i in {1..20}; do [[ -S "$a/fixed.sock" ]] && break; sleep .1; done
export a app mode
xvfb-run -a -s '-screen 0 1920x1080x24 -dpi 120' dbus-run-session --config-file="$a/bus.conf" -- bash -c 'set -eu; export HOME="$a/home" XDG_DATA_HOME="$a/data" XDG_CONFIG_HOME="$a/config" XDG_CACHE_HOME="$a/cache" XDG_RUNTIME_DIR="$a/runtime" GSETTINGS_SCHEMA_DIR="$a/root/usr/share/glib-2.0/schemas" GSETTINGS_BACKEND=keyfile GIO_USE_VFS=local GTK_USE_PORTAL=0 GTK_A11Y=none ADW_DISABLE_PORTAL=1 GDK_DEBUG=no-portals LANG=C.UTF-8 SPEECHD_ADDRESS="unix_socket:$a/fixed.sock" SPEECHD_CMD=/bin/true FIXED_EXPECT="$mode"; gsettings set "$app.viewer.view" show-reading-marker false; gsettings set "$app.window" default-width 1800; gsettings set "$app.window" default-height 1000; timeout 22s gjs-console -m "$a/launch.js" "$a/fixed.epub" > "$a/app.log" 2>&1' || { cat "$a/app.log" "$a/mock.log"; exit 1; }
wait "$mock"; mock=''
grep FIXED_ "$a/app.log"; grep UTTERANCE "$a/mock.log"
if [[ $mode == guarded ]]; then grep -q FIXED_RESIZE_SAVED "$a/app.log"; grep -q CHARLIE "$a/mock.log"; else grep -q 'state=stopped' "$a/app.log"; fi
