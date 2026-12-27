#!/usr/bin/env bash
# Real native reading/open/restart against synthetic damaged records.
set -euo pipefail
[[ $# == 1 && -f $1 ]] || { echo "Usage: $0 package.deb" >&2; exit 2; }
pkg=$(realpath "$1"); here=$(cd -- "$(dirname -- "$0")" && pwd); repo=$(cd "$here/../.." && pwd)
d=$(mktemp -d); trap 'echo "Evidence: $d"' EXIT
cp -a "$repo/src" "$d/src"; dpkg-deb -x "$pkg" "$d/root"
app=com.github.johnfactotum.Foliate
glib-compile-schemas "$d/root/usr/share/glib-2.0/schemas"
sed "s@'/usr/share'@'$d/root/usr/share'@g" "$d/root/usr/bin/foliate" > "$d/launch.js"
mkdir -p "$d"/{home,data,config,cache,runtime}; chmod 700 "$d/runtime"
/usr/bin/python3 "$here/fixture.py" "$d" "$app"
/usr/bin/python3 "$here/../noble-scroll-history/instrument.py" "$d/src/book-viewer.js" "$here/probe.js"
# Test-only access to the actual BookList used by the app.
sed -i '/^export const getBookList = () => gotBooks ? getBooks() : null$/a export const corruptTestBooks = getBooks' "$d/src/library.js"
glib-compile-resources --sourcedir="$d/src" --target="$d/root/usr/share/$app/$app.gresource" "$d/src/gresource.xml"
cat > "$d/bus.conf" <<EOF
<!DOCTYPE busconfig PUBLIC "-//freedesktop//DTD D-Bus Bus Configuration 1.0//EN" "http://www.freedesktop.org/standards/dbus/1.0/busconfig.dtd">
<busconfig><type>session</type><listen>unix:tmpdir=$d/runtime</listen><auth>EXTERNAL</auth><policy context="default"><allow send_destination="*" eavesdrop="true"/><allow eavesdrop="true"/><allow own="*"/></policy></busconfig>
EOF
export HOME="$d/home" XDG_DATA_HOME="$d/data" XDG_CONFIG_HOME="$d/config" XDG_CACHE_HOME="$d/cache" XDG_RUNTIME_DIR="$d/runtime" GSETTINGS_SCHEMA_DIR="$d/root/usr/share/glib-2.0/schemas" GSETTINGS_BACKEND=keyfile GIO_USE_VFS=local GTK_USE_PORTAL=0 GTK_A11Y=none ADW_DISABLE_PORTAL=1 GDK_DEBUG=no-portals LANG=C.UTF-8 SPEECHD_ADDRESS="unix_socket:$d/no-speech.sock" SPEECHD_CMD=/bin/true
for id in corrupt-record nonobject-record bad-annotations bad-bookmarks legacy-valid; do
 xvfb-run -a dbus-run-session --config-file="$d/bus.conf" -- timeout 18s gjs-console -m "$d/launch.js" "$d/$id.epub" >"$d/$id.log" 2>&1 || { cat "$d/$id.log";exit 1; }
 grep -q CORRUPT_COMPLETE "$d/$id.log"
done
for id in corrupt-record nonobject-record bad-annotations bad-bookmarks; do
 xvfb-run -a dbus-run-session --config-file="$d/bus.conf" -- timeout 18s gjs-console -m "$d/launch.js" "$d/$id.epub" >"$d/$id-reopen.log" 2>&1 || { cat "$d/$id-reopen.log";exit 1; }
 grep -q CORRUPT_COMPLETE "$d/$id-reopen.log"
done
/usr/bin/python3 "$here/check.py" "$d" "$app"
