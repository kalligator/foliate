#!/usr/bin/env bash
set -euo pipefail
[[ $# == 2 && -f $1 && -f $2 ]] || { echo "Usage: $0 package.deb fixture.epub" >&2; exit 2; }
pkg=$(realpath "$1"); here=$(cd "$(dirname "$0")" && pwd); repo=$(cd "$here/../.." && pwd); d=$(mktemp -d); trap 'echo "Evidence: $d"' EXIT
cp -a "$repo/src" "$d/src"; dpkg-deb -x "$pkg" "$d/root"; app=com.github.johnfactotum.Foliate; glib-compile-schemas "$d/root/usr/share/glib-2.0/schemas"; sed "s@'/usr/share'@'$d/root/usr/share'@g" "$d/root/usr/bin/foliate" > "$d/launch.js"
cp "$(realpath "$2")" "$d/fixture.epub"; /usr/bin/python3 "$repo/tests/noble-scroll-history/instrument.py" "$d/src/book-viewer.js" "$here/probe.js"; glib-compile-resources --sourcedir="$d/src" --target="$d/root/usr/share/$app/$app.gresource" "$d/src/gresource.xml"; mkdir -p "$d"/{home,data,config,cache,runtime}; chmod 700 "$d/runtime"
cat > "$d/bus.conf" <<EOF
<!DOCTYPE busconfig PUBLIC "-//freedesktop//DTD D-Bus Bus Configuration 1.0//EN" "http://www.freedesktop.org/standards/dbus/1.0/busconfig.dtd">
<busconfig><type>session</type><listen>unix:tmpdir=$d/runtime</listen><auth>EXTERNAL</auth><policy context="default"><allow send_destination="*" eavesdrop="true"/><allow eavesdrop="true"/><allow own="*"/></policy></busconfig>
EOF
export HOME="$d/home" XDG_DATA_HOME="$d/data" XDG_CONFIG_HOME="$d/config" XDG_CACHE_HOME="$d/cache" XDG_RUNTIME_DIR="$d/runtime" GSETTINGS_SCHEMA_DIR="$d/root/usr/share/glib-2.0/schemas" GSETTINGS_BACKEND=keyfile GIO_USE_VFS=local GTK_USE_PORTAL=0 GTK_A11Y=none ADW_DISABLE_PORTAL=1 GDK_DEBUG=no-portals LANG=C.UTF-8 SPEECHD_ADDRESS="unix_socket:$d/no-speech.sock" SPEECHD_CMD=/bin/true ISSUE1712_FIXTURE="$d"
xvfb-run -a -s '-screen 0 1920x1080x24 -dpi 120' dbus-run-session --config-file="$d/bus.conf" -- bash -c 'set -eu; gsettings set com.github.johnfactotum.Foliate.window default-width 1000; gsettings set com.github.johnfactotum.Foliate.window default-height 800; gsettings set com.github.johnfactotum.Foliate.viewer.view max-column-count 2; timeout 55s gjs-console -m "$1/launch.js" "$1/fixture.epub"' _ "$d" > "$d/app.log" 2>&1 || { tail -30 "$d/app.log"; exit 1; }; grep ISSUE1712_ "$d/app.log"; grep -q ISSUE1712_COMPLETE "$d/app.log"
/usr/bin/python3 - "$d/app.log" <<'PY'
import json,sys
lines=open(sys.argv[1]).read().splitlines(); rows={}
for line in lines:
    if 'ISSUE1712_METRIC ' in line:
        key, value=line.split('ISSUE1712_METRIC ',1)[1].split(' ',1); rows[key]=json.loads(value)
assert rows['open']['index']==0 and rows['open']['images']>=1, rows['open']
assert all(rows['goto-'+str(i)]['index']==i for i in range(6)), rows
assert rows['next-7']['index']>=4 and len({rows['next-'+str(i)]['range'] for i in range(8)})==8
assert rows['scrolled-next-4']['index']>=1 and rows['scrolled-next-4']['scrolled']
assert rows['toc-first']['range']!=rows['toc-last']['range']
assert all(x['range'] and x['content']>0 for x in rows.values())
print('PASS: exact public fixture native navigation checkpoints',len(rows))
PY
