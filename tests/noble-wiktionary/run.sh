#!/usr/bin/env bash
# Native popup and selected text, original local fake translation response.
set -euo pipefail
[[ $# == 1 && -f $1 ]] || { echo "Usage: $0 package.deb" >&2; exit 2; }
pkg=$(realpath "$1"); here=$(cd -- "$(dirname -- "$0")" && pwd); repo=$(cd "$here/../.." && pwd)
d=$(mktemp -d); trap 'echo "Evidence: $d"' EXIT
cp -a "$repo/src" "$d/src"; dpkg-deb -x "$pkg" "$d/root"
app=com.github.johnfactotum.Foliate
glib-compile-schemas "$d/root/usr/share/glib-2.0/schemas"
sed "s@'/usr/share'@'$d/root/usr/share'@g" "$d/root/usr/bin/foliate" > "$d/launch.js"
/usr/bin/python3 "$repo/tests/noble-pagination/fixture.py" "$d/book.epub"
/usr/bin/python3 "$here/instrument.py" "$d/src" "$here"
glib-compile-resources --sourcedir="$d/src" --target="$d/root/usr/share/$app/$app.gresource" "$d/src/gresource.xml"
mkdir -p "$d"/{home,data,config,cache,runtime}; chmod 700 "$d/runtime"
cat > "$d/bus.conf" <<EOF
<!DOCTYPE busconfig PUBLIC "-//freedesktop//DTD D-Bus Bus Configuration 1.0//EN" "http://www.freedesktop.org/standards/dbus/1.0/busconfig.dtd">
<busconfig><type>session</type><listen>unix:tmpdir=$d/runtime</listen><auth>EXTERNAL</auth><policy context="default"><allow send_destination="*" eavesdrop="true"/><allow eavesdrop="true"/><allow own="*"/></policy></busconfig>
EOF
export HOME="$d/home" XDG_DATA_HOME="$d/data" XDG_CONFIG_HOME="$d/config" XDG_CACHE_HOME="$d/cache" XDG_RUNTIME_DIR="$d/runtime" GSETTINGS_SCHEMA_DIR="$d/root/usr/share/glib-2.0/schemas" GSETTINGS_BACKEND=keyfile GIO_USE_VFS=local GTK_USE_PORTAL=0 GTK_A11Y=none ADW_DISABLE_PORTAL=1 GDK_DEBUG=no-portals LANG=C.UTF-8 SPEECHD_ADDRESS="unix_socket:$d/no-speech.sock" SPEECHD_CMD=/bin/true
xvfb-run -a dbus-run-session --config-file="$d/bus.conf" -- timeout 35s gjs-console -m "$d/launch.js" "$d/book.epub" >"$d/app.log" 2>&1 || { cat "$d/app.log"; exit 1; }
grep -q WIKTIONARY_NATIVE_COMPLETE "$d/app.log" || { cat "$d/app.log";exit 1; }
grep WIKTIONARY_NATIVE_COMPLETE "$d/app.log"
/usr/bin/python3 - "$d/app.log" <<'PYASSERT'
import json,sys
r=json.loads(next(l.split('WIKTIONARY_NATIVE_COMPLETE ',1)[1] for l in open(sys.argv[1]) if 'WIKTIONARY_NATIVE_COMPLETE ' in l)); assert len(r)==11 and all(r.values()),r
print('PASS: native mocked Wiktionary language grouping, encoded link/query, safe markup, stale response and error behavior')
PYASSERT
