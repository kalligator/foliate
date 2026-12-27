#!/usr/bin/env bash
# Independent book and ordinary second native process, same isolated settings.
set -euo pipefail
[[ $# == 1 && -f $1 ]] || { echo "Usage: $0 package.deb" >&2; exit 2; }
pkg=$(realpath "$1"); here=$(cd "$(dirname "$0")" && pwd); repo=$(cd "$here/../.." && pwd); d=$(mktemp -d); trap 'echo "Evidence: $d"' EXIT
cp -a "$repo/src" "$d/src"; dpkg-deb -x "$pkg" "$d/root"; app=com.github.johnfactotum.Foliate; glib-compile-schemas "$d/root/usr/share/glib-2.0/schemas"; sed "s@'/usr/share'@'$d/root/usr/share'@g" "$d/root/usr/bin/foliate" > "$d/launch.js"
/usr/bin/python3 "$repo/tests/noble-pagination/fixture.py" "$d/first.epub"
/usr/bin/python3 - "$d/first.epub" "$d/second.epub" <<'PY'
import sys,zipfile
with zipfile.ZipFile(sys.argv[1]) as a,zipfile.ZipFile(sys.argv[2],'w') as b:
 for z in a.infolist():
  x=a.read(z.filename)
  if z.filename=='package.opf':x=x.replace(b'foliate-pagination',b'foliate-fresh-zoom').replace(b'Foliate Pagination Regression',b'Fresh Zoom Regression')
  b.writestr(z,x)
PY
/usr/bin/python3 "$repo/tests/noble-scroll-history/instrument.py" "$d/src/book-viewer.js" "$here/probe.js"; glib-compile-resources --sourcedir="$d/src" --target="$d/root/usr/share/$app/$app.gresource" "$d/src/gresource.xml"; mkdir -p "$d"/{home,data,config,cache,runtime}; chmod 700 "$d/runtime"
cat > "$d/bus.conf" <<EOT
<!DOCTYPE busconfig PUBLIC "-//freedesktop//DTD D-Bus Bus Configuration 1.0//EN" "http://www.freedesktop.org/standards/dbus/1.0/busconfig.dtd"><busconfig><type>session</type><listen>unix:tmpdir=$d/runtime</listen><auth>EXTERNAL</auth><policy context="default"><allow send_destination="*" eavesdrop="true"/><allow eavesdrop="true"/><allow own="*"/></policy></busconfig>
EOT
export HOME="$d/home" XDG_DATA_HOME="$d/data" XDG_CONFIG_HOME="$d/config" XDG_CACHE_HOME="$d/cache" XDG_RUNTIME_DIR="$d/runtime" GSETTINGS_SCHEMA_DIR="$d/root/usr/share/glib-2.0/schemas" GSETTINGS_BACKEND=keyfile GIO_USE_VFS=local GTK_USE_PORTAL=0 GTK_A11Y=none ADW_DISABLE_PORTAL=1 GDK_DEBUG=no-portals LANG=C.UTF-8 SPEECHD_ADDRESS="unix_socket:$d/no-speech.sock" SPEECHD_CMD=/bin/true
for stage in set new; do
 export ZOOM_DEFAULT_STAGE="$stage"; [[ $stage == set ]] && file=first || file=second
 xvfb-run -a dbus-run-session --config-file="$d/bus.conf" -- timeout 40s gjs-console -m "$d/launch.js" "$d/$file.epub" > "$d/$stage.log" 2>&1 || { tail -20 "$d/$stage.log"; exit 1; }; grep 'DEFAULT_ZOOM' "$d/$stage.log"; grep -q "DEFAULT_ZOOM_COMPLETE $stage" "$d/$stage.log"; ! grep -q DEFAULT_ZOOM_FAILED "$d/$stage.log"
done
