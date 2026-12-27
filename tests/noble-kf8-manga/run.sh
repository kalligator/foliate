#!/usr/bin/env bash
set -euo pipefail
[[ $# == 1 && -f $1 ]] || { echo "Usage: $0 package.deb" >&2; exit 2; }
pkg=$(realpath "$1"); here=$(cd "$(dirname "$0")" && pwd); repo=$(cd "$here/../.." && pwd); d=$(mktemp -d); trap 'echo "Evidence: $d"' EXIT
cp -a "$repo/src" "$d/src"; dpkg-deb -x "$pkg" "$d/root"; app=com.github.johnfactotum.Foliate; glib-compile-schemas "$d/root/usr/share/glib-2.0/schemas"; sed "s@'/usr/share'@'$d/root/usr/share'@g" "$d/root/usr/bin/foliate" > "$d/launch.js"
/usr/bin/python3 "$here/fixture.py" "$d/fixture.mobi"; /usr/bin/python3 "$repo/tests/noble-scroll-history/instrument.py" "$d/src/book-viewer.js" "$here/probe.js"; glib-compile-resources --sourcedir="$d/src" --target="$d/root/usr/share/$app/$app.gresource" "$d/src/gresource.xml"; mkdir -p "$d"/{home,data,config,cache,runtime}; chmod 700 "$d/runtime"
cat > "$d/bus.conf" <<EOF
<!DOCTYPE busconfig PUBLIC "-//freedesktop//DTD D-Bus Bus Configuration 1.0//EN" "http://www.freedesktop.org/standards/dbus/1.0/busconfig.dtd">
<busconfig><type>session</type><listen>unix:tmpdir=$d/runtime</listen><auth>EXTERNAL</auth><policy context="default"><allow send_destination="*" eavesdrop="true"/><allow eavesdrop="true"/><allow own="*"/></policy></busconfig>
EOF
export HOME="$d/home" XDG_DATA_HOME="$d/data" XDG_CONFIG_HOME="$d/config" XDG_CACHE_HOME="$d/cache" XDG_RUNTIME_DIR="$d/runtime" GSETTINGS_SCHEMA_DIR="$d/root/usr/share/glib-2.0/schemas" GSETTINGS_BACKEND=keyfile GIO_USE_VFS=local GTK_USE_PORTAL=0 GTK_A11Y=none ADW_DISABLE_PORTAL=1 GDK_DEBUG=no-portals LANG=C.UTF-8 SPEECHD_ADDRESS="unix_socket:$d/no-speech.sock" SPEECHD_CMD=/bin/true KF8_FIXTURE="$d"
xvfb-run -a -s '-screen 0 1920x1080x24 -dpi 120' dbus-run-session --config-file="$d/bus.conf" -- bash -c 'set -eu; gsettings set com.github.johnfactotum.Foliate.window default-width 1650; gsettings set com.github.johnfactotum.Foliate.window default-height 920; gsettings set com.github.johnfactotum.Foliate.viewer.view max-column-count 2; timeout 55s gjs-console -m "$1/launch.js" "$1/fixture.mobi"' _ "$d" > "$d/app.log" 2>&1 || { tail -30 "$d/app.log"; exit 1; }; grep KF8_MANGA_ "$d/app.log"; grep -q KF8_MANGA_COMPLETE "$d/app.log"
/usr/bin/python3 - "$d/spread.png" "$d/single.png" <<'PY'
from collections import Counter
from PIL import Image
import sys
for filename, colors in [(sys.argv[1],[(255,165,0),(0,0,128),(128,0,128),(255,255,0)]),(sys.argv[2],[(255,165,0),(0,0,128)])]:
    im=Image.open(filename).convert('RGB'); counts=Counter(im.getdata()); values=[counts[color] for color in colors]
    assert min(values)>im.width*im.height*.10 and min(values)/max(values)>.95, values
    print('PASS: visible original panel halves',values)
PY
