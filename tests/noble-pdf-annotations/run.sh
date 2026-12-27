#!/usr/bin/env bash
# Isolated native two-page PDF; controlled visualViewport events (not hardware pinch).
set -euo pipefail
[[ $# == 1 && -f $1 ]] || { echo "Usage: $0 package.deb" >&2; exit 2; }
pkg=$(realpath "$1"); here=$(cd -- "$(dirname -- "$0")" && pwd); repo=$(cd "$here/../.." && pwd)
d=$(mktemp -d); trap 'echo "Evidence: $d"' EXIT
cp -a "$repo/src" "$d/src"; dpkg-deb -x "$pkg" "$d/root"
app=com.github.johnfactotum.Foliate
glib-compile-schemas "$d/root/usr/share/glib-2.0/schemas"
sed "s@'/usr/share'@'$d/root/usr/share'@g" "$d/root/usr/bin/foliate" > "$d/launch.js"
/usr/bin/python3 "$here/../noble-fixed-speech/fixture.py" "$d/fixture.pdf"
/usr/bin/python3 "$here/../noble-scroll-history/instrument.py" "$d/src/book-viewer.js" "$here/probe.js"
python3 - "$d/src/reader/reader.js" "$here/reader-probe.js" <<'PY2'
from pathlib import Path
import sys
p=Path(sys.argv[1]);s=p.read_text();n='    #showSelection({ index, range, lang, value, pos, text }) {';assert s.count(n)==1;p.write_text(s.replace(n,Path(sys.argv[2]).read_text()+n))
PY2
glib-compile-resources --sourcedir="$d/src" --target="$d/root/usr/share/$app/$app.gresource" "$d/src/gresource.xml"
mkdir -p "$d"/{home,data,config,cache,runtime}; chmod 700 "$d/runtime"
cat > "$d/bus.conf" <<EOF
<!DOCTYPE busconfig PUBLIC "-//freedesktop//DTD D-Bus Bus Configuration 1.0//EN" "http://www.freedesktop.org/standards/dbus/1.0/busconfig.dtd">
<busconfig><type>session</type><listen>unix:tmpdir=$d/runtime</listen><auth>EXTERNAL</auth><policy context="default"><allow send_destination="*" eavesdrop="true"/><allow eavesdrop="true"/><allow own="*"/></policy></busconfig>
EOF
export HOME="$d/home" XDG_DATA_HOME="$d/data" XDG_CONFIG_HOME="$d/config" XDG_CACHE_HOME="$d/cache" XDG_RUNTIME_DIR="$d/runtime" GSETTINGS_SCHEMA_DIR="$d/root/usr/share/glib-2.0/schemas" GSETTINGS_BACKEND=keyfile GIO_USE_VFS=local GTK_USE_PORTAL=0 GTK_A11Y=none ADW_DISABLE_PORTAL=1 GDK_DEBUG=no-portals LANG=C.UTF-8 SPEECHD_ADDRESS="unix_socket:$d/no-speech.sock" SPEECHD_CMD=/bin/true
for stage in initial reopen; do
 export PDF_ANNOT_STAGE="$stage"
 xvfb-run -a -s '-screen 0 1920x1080x24 -dpi 120' dbus-run-session --config-file="$d/bus.conf" -- bash -c '
 set -eu
 gsettings set com.github.johnfactotum.Foliate.window default-width 1650
 gsettings set com.github.johnfactotum.Foliate.window default-height 920
 gsettings set com.github.johnfactotum.Foliate.viewer.view max-column-count 2
 timeout 45s gjs-console -m "$1/launch.js" "$1/fixture.pdf"' _ "$d" >"$d/$stage.app.log" 2>&1 || { cat "$d/$stage.app.log"; exit 1; }
grep -E 'NATIVE_PDF_ANNOTATION' "$d/$stage.app.log"
grep -q NATIVE_PDF_ANNOTATION_COMPLETE "$d/$stage.app.log"

done
