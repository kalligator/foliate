#!/usr/bin/env bash
set -euo pipefail
[[ $# == 1 && -f $1 ]] || { echo "Usage: $0 /path/to/foliate.deb" >&2; exit 2; }
pkg=$(realpath "$1"); here=$(cd -- "$(dirname -- "$0")" && pwd); repo=$(cd "$here/../.." && pwd); d=$(mktemp -d)
trap 'rc=$?; if (( rc == 0 )); then rm -rf -- "$d"; else echo "Evidence: $d"; fi' EXIT
cp -a "$repo/src" "$d/src"; dpkg-deb -x "$pkg" "$d/root"; glib-compile-schemas "$d/root/usr/share/glib-2.0/schemas"
sed "s@'/usr/share'@'$d/root/usr/share'@g" "$d/root/usr/bin/foliate" > "$d/launch.js"
python3 "$repo/tests/noble-pagination/fixture.py" "$d/long.epub"
python3 - "$d/src/book-viewer.js" "$here/selection-probe.js" <<'PY'
from pathlib import Path
import sys
p=Path(sys.argv[1]); s=p.read_text(); n='        else await this._view.next()\n    }\n    #onRelocate'; assert s.count(n)==1
p.write_text(s.replace(n,'        else await this._view.next()\n'+Path(sys.argv[2]).read_text()+'    }\n    #onRelocate'))
PY
glib-compile-resources --sourcedir="$d/src" --target="$d/root/usr/share/com.github.johnfactotum.Foliate/com.github.johnfactotum.Foliate.gresource" "$d/src/gresource.xml"
mkdir -p "$d"/{data,config,cache,runtime}; chmod 700 "$d/runtime"
cat > "$d/bus.conf" <<EOF
<!DOCTYPE busconfig PUBLIC "-//freedesktop//DTD D-Bus Bus Configuration 1.0//EN" "http://www.freedesktop.org/standards/dbus/1.0/busconfig.dtd">
<busconfig><type>session</type><listen>unix:tmpdir=$d/runtime</listen><auth>EXTERNAL</auth><policy context="default"><allow send_destination="*" eavesdrop="true"/><allow eavesdrop="true"/><allow own="*"/></policy></busconfig>
EOF
export XDG_DATA_HOME="$d/data" XDG_CONFIG_HOME="$d/config" XDG_CACHE_HOME="$d/cache" XDG_RUNTIME_DIR="$d/runtime" GSETTINGS_SCHEMA_DIR="$d/root/usr/share/glib-2.0/schemas" GSETTINGS_BACKEND=keyfile GIO_USE_VFS=local GTK_USE_PORTAL=0 GTK_A11Y=none ADW_DISABLE_PORTAL=1 GDK_DEBUG=no-portals LANG=C.UTF-8 SPEECHD_ADDRESS="unix_socket:$d/no-speech.sock" SPEECHD_CMD=/bin/true
xvfb-run -a dbus-run-session --config-file="$d/bus.conf" -- timeout 25s gjs-console -m "$d/launch.js" "$d/long.epub" > "$d/app.log" 2>&1 || { cat "$d/app.log"; exit 1; }
for check in RIGHT_CLICK_OK DISABLED_OK TOUCH_OK; do grep -q "$check" "$d/app.log"; done
printf 'PASS: native selection popup on right click, disabled setting honored, touch behavior preserved\n'
