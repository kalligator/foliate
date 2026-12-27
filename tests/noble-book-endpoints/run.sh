#!/usr/bin/env bash
# Real native search panel; only original synthetic material in disposable profile.
set -euo pipefail
[[ $# -ge 2 && $# -le 3 && -f $1 ]] || { echo "Usage: $0 package.deb epub|pdf|cbz [external EPUB fixture]" >&2; exit 2; }
pkg=$(realpath "$1"); format=$2; here=$(cd -- "$(dirname -- "$0")" && pwd); repo=$(cd "$here/../.." && pwd)
d=$(mktemp -d); trap 'echo "Evidence: $d"' EXIT
cp -a "$repo/src" "$d/src"; dpkg-deb -x "$pkg" "$d/root"
app=com.github.johnfactotum.Foliate
glib-compile-schemas "$d/root/usr/share/glib-2.0/schemas"
sed "s@'/usr/share'@'$d/root/usr/share'@g" "$d/root/usr/bin/foliate" > "$d/launch.js"
case "$format" in
 epub) if [[ $# == 3 ]]; then cp "$(realpath "$3")" "$d/fixture.epub"; else /usr/bin/python3 "$repo/tests/noble-pagination/fixture.py" "$d/fixture.epub"; fi;;
 pdf) /usr/bin/python3 "$repo/tests/noble-fixed-speech/fixture.py" "$d/fixture.pdf";;
 cbz) /usr/bin/python3 "$repo/tests/noble-fixed-reader-zoom/cbz.py" "$d/fixture.cbz";;
 *) exit 2;;
esac
python3 "$here/../noble-scroll-history/instrument.py" "$d/src/book-viewer.js" "$here/probe.js"
glib-compile-resources --sourcedir="$d/src" --target="$d/root/usr/share/$app/$app.gresource" "$d/src/gresource.xml"
mkdir -p "$d"/{home,data,config,cache,runtime}; chmod 700 "$d/runtime"
cat > "$d/bus.conf" <<EOF
<!DOCTYPE busconfig PUBLIC "-//freedesktop//DTD D-Bus Bus Configuration 1.0//EN" "http://www.freedesktop.org/standards/dbus/1.0/busconfig.dtd">
<busconfig><type>session</type><listen>unix:tmpdir=$d/runtime</listen><auth>EXTERNAL</auth><policy context="default"><allow send_destination="*" eavesdrop="true"/><allow eavesdrop="true"/><allow own="*"/></policy></busconfig>
EOF
export ENDPOINT_FORMAT="$format" HOME="$d/home" XDG_DATA_HOME="$d/data" XDG_CONFIG_HOME="$d/config" XDG_CACHE_HOME="$d/cache" XDG_RUNTIME_DIR="$d/runtime" GSETTINGS_SCHEMA_DIR="$d/root/usr/share/glib-2.0/schemas" GSETTINGS_BACKEND=keyfile GIO_USE_VFS=local GTK_USE_PORTAL=0 GTK_A11Y=none ADW_DISABLE_PORTAL=1 GDK_DEBUG=no-portals LANG=C.UTF-8 SPEECHD_ADDRESS="unix_socket:$d/no-speech.sock" SPEECHD_CMD=/bin/true
xvfb-run -a dbus-run-session --config-file="$d/bus.conf" -- timeout 60s gjs-console -m "$d/launch.js" "$d/fixture.$format" >"$d/app.log" 2>&1 || { cat "$d/app.log"; exit 1; }
grep -E 'BOOK_ENDPOINT' "$d/app.log"
grep -q BOOK_ENDPOINT_COMPLETE "$d/app.log"

! grep -q "BOOK_ENDPOINT_FAIL" "$d/app.log"
