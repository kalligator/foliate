#!/usr/bin/env bash
set -euo pipefail
[[ $# -ge 1 && -f $1 ]] || { echo "Usage: $0 package.deb [overlay|classic] [baseline|candidate]" >&2; exit 2; }
pkg=$(realpath "$1"); style=${2:-classic}; mode=${3:-candidate}; h=$(cd "$(dirname "$0")" && pwd); repo=$(cd "$h/../.." && pwd); d=$(mktemp -d)
trap 'rc=$?; echo "Evidence: $d"; exit "$rc"' EXIT
cp -a "$repo/src" "$d/src"; dpkg-deb -x "$pkg" "$d/root"; app=com.github.johnfactotum.Foliate; glib-compile-schemas "$d/root/usr/share/glib-2.0/schemas"
sed "s@'/usr/share'@'$d/root/usr/share'@g" "$d/root/usr/bin/foliate" > "$d/launch.js"
/usr/bin/python3 "$h/fixture.py" "$d/long.epub"
/usr/bin/python3 - "$d/src/book-viewer.js" "$d/src/foliate-js/paginator.js" "$h/probe.js" <<'PY'
from pathlib import Path
import sys
p=Path(sys.argv[1]);s=p.read_text();n='        else await this._view.next()\n    }\n    #onRelocate';assert s.count(n)==1;p.write_text(s.replace(n,'        else await this._view.next()\n'+Path(sys.argv[3]).read_text()+'    }\n    #onRelocate'))
p=Path(sys.argv[2]);s=p.read_text();n='    getContents() {';assert s.count(n)==1;p.write_text(s.replace(n,'''    footnoteTestScroll(){const c=this.#container,r=c.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,top:c.scrollTop,max:c.scrollHeight-c.clientHeight,bar:c.offsetWidth-c.clientWidth}}
    footnoteTestReset(){this.#container.scrollTop=0;return true}
    footnoteTestBottom(){this.#container.scrollTop=this.#container.scrollHeight;return true}
'''+n))
PY
glib-compile-resources --sourcedir="$d/src" --target="$d/root/usr/share/$app/$app.gresource" "$d/src/gresource.xml"
mkdir -p "$d"/{data,config,cache,runtime}; chmod 700 "$d/runtime"
cat > "$d/bus.conf" <<EOF
<!DOCTYPE busconfig PUBLIC "-//freedesktop//DTD D-Bus Bus Configuration 1.0//EN" "http://www.freedesktop.org/standards/dbus/1.0/busconfig.dtd">
<busconfig><type>session</type><listen>unix:tmpdir=$d/runtime</listen><auth>EXTERNAL</auth><policy context="default"><allow send_destination="*" eavesdrop="true"/><allow eavesdrop="true"/><allow own="*"/></policy></busconfig>
EOF
export XDG_DATA_HOME="$d/data" XDG_CONFIG_HOME="$d/config" XDG_CACHE_HOME="$d/cache" XDG_RUNTIME_DIR="$d/runtime" GSETTINGS_SCHEMA_DIR="$d/root/usr/share/glib-2.0/schemas" GSETTINGS_BACKEND=keyfile GIO_USE_VFS=local GTK_USE_PORTAL=0 GTK_A11Y=none ADW_DISABLE_PORTAL=1 GDK_DEBUG=no-portals LANG=C.UTF-8 SPEECHD_ADDRESS="unix_socket:$d/no-speech.sock" SPEECHD_CMD=/bin/true
if [[ $style == classic ]]; then export GTK_OVERLAY_SCROLLING=0; fi
xvfb-run -a -s '-screen 0 1280x900x24' dbus-run-session --config-file="$d/bus.conf" -- timeout 45s gjs-console -m "$d/launch.js" "$d/long.epub" > "$d/app.log" 2>&1 || { tail -40 "$d/app.log"; exit 1; }
grep 'FOOTNOTE_' "$d/app.log"
/usr/bin/python3 - "$d/app.log" "$mode" <<'PY'
import json,sys
r=json.loads(next(l.split('FOOTNOTE_COMPLETE ',1)[1] for l in open(sys.argv[1]) if 'FOOTNOTE_COMPLETE ' in l));print(r)
if sys.argv[2]=='candidate':assert all(r.values()),r
PY
