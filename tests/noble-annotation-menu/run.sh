#!/usr/bin/env bash
# Isolated native two-page PDF; controlled visualViewport events (not hardware pinch).
set -euo pipefail
[[ $# -ge 1 && -f $1 ]] || { echo "Usage: $0 package.deb" >&2; exit 2; }
pkg=$(realpath "$1"); here=$(cd -- "$(dirname -- "$0")" && pwd); repo=$(cd "$here/../.." && pwd)
d=$(mktemp -d); trap 'echo "Evidence: $d"' EXIT
cp -a "$repo/src" "$d/src"; dpkg-deb -x "$pkg" "$d/root"
app=com.github.johnfactotum.Foliate
glib-compile-schemas "$d/root/usr/share/glib-2.0/schemas"
sed "s@'/usr/share'@'$d/root/usr/share'@g" "$d/root/usr/bin/foliate" > "$d/launch.js"
/usr/bin/python3 "$repo/tests/noble-pagination/fixture.py" "$d/fixture.epub"
/usr/bin/python3 "$repo/tests/noble-scroll-history/instrument.py" "$d/src/book-viewer.js" "$here/probe.js"
glib-compile-resources --sourcedir="$d/src" --target="$d/root/usr/share/$app/$app.gresource" "$d/src/gresource.xml"
mkdir -p "$d"/{home,data,config,cache,runtime}; chmod 700 "$d/runtime"
cat > "$d/bus.conf" <<EOF
<!DOCTYPE busconfig PUBLIC "-//freedesktop//DTD D-Bus Bus Configuration 1.0//EN" "http://www.freedesktop.org/standards/dbus/1.0/busconfig.dtd">
<busconfig><type>session</type><listen>unix:tmpdir=$d/runtime</listen><auth>EXTERNAL</auth><policy context="default"><allow send_destination="*" eavesdrop="true"/><allow eavesdrop="true"/><allow own="*"/></policy></busconfig>
EOF
export HOME="$d/home" XDG_DATA_HOME="$d/data" XDG_CONFIG_HOME="$d/config" XDG_CACHE_HOME="$d/cache" XDG_RUNTIME_DIR="$d/runtime" GSETTINGS_SCHEMA_DIR="$d/root/usr/share/glib-2.0/schemas" GSETTINGS_BACKEND=keyfile GIO_USE_VFS=local GTK_USE_PORTAL=0 GTK_A11Y=none ADW_DISABLE_PORTAL=1 GDK_DEBUG=no-portals LANG=C.UTF-8 SPEECHD_ADDRESS="unix_socket:$d/no-speech.sock" SPEECHD_CMD=/bin/true
xvfb-run -a -s '-screen 0 1920x1080x24 -dpi 120' dbus-run-session --config-file="$d/bus.conf" -- bash -c '
 set -eu
 gsettings set com.github.johnfactotum.Foliate.window default-width 1650
 gsettings set com.github.johnfactotum.Foliate.window default-height 920
 gsettings set com.github.johnfactotum.Foliate.viewer.view max-column-count 2
 timeout 45s gjs-console -m "$1/launch.js" "$1/fixture.epub"' _ "$d" >"$d/app.log" 2>&1 || { cat "$d/app.log"; exit 1; }
grep 'ANNOTATION_MENU' "$d/app.log"
/usr/bin/python3 - "$d/app.log" <<'PYASSERT'
import json,sys
r=json.loads(next(l.split('ANNOTATION_MENU_COMPLETE ',1)[1] for l in open(sys.argv[1]) if 'ANNOTATION_MENU_COMPLETE ' in l));assert all(r[k] for k in ('beforeMenuOutside','expanded','nestedClosed','changed','moreClosed','deleted')),r
print('PASS: nested annotation style selection, Escape, more and delete do not crash; after-menu outside dismissal:',r['outsideClosed'])
if not r['outsideClosed']: print('OBSERVED LIMITATION: outer annotation remains open after nested menu closes; exact crash not reproduced')
PYASSERT
