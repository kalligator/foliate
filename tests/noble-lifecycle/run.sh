#!/usr/bin/env bash
set -euo pipefail
[[ $# -ge 1 && -f $1 ]] || { echo "Usage: $0 package.deb [baseline|candidate]" >&2; exit 2; }
pkg=$(realpath "$1"); mode=${2:-candidate}; h=$(cd "$(dirname "$0")" && pwd); repo=$(cd "$h/../.." && pwd); d=$(mktemp -d)
trap 'rc=$?; echo "Evidence: $d"; exit "$rc"' EXIT
cp -a "$repo/src" "$d/src"; dpkg-deb -x "$pkg" "$d/root"; app=com.github.johnfactotum.Foliate; glib-compile-schemas "$d/root/usr/share/glib-2.0/schemas"
sed "s@'/usr/share'@'$d/root/usr/share'@g" "$d/root/usr/bin/foliate" > "$d/launch.js"
/usr/bin/python3 "$repo/tests/noble-pagination/fixture.py" "$d/fixture.epub"
/usr/bin/python3 - "$d/src" "$h/probe.js" <<'PY'
from pathlib import Path
import sys
r=Path(sys.argv[1]);p=r/'app.js';s=p.read_text();n='    connectActivate(application) {';assert s.count(n)==1;p.write_text("import { gc } from 'system'\n"+s.replace(n,n+Path(sys.argv[2]).read_text()))
p=r/'book-viewer.js';s=p.read_text();n='        else await this._view.next()\n    }\n    #onRelocate';assert s.count(n)==1;s=s.replace(n,'        else await this._view.next()\n        globalThis.lifecycleReady=(globalThis.lifecycleReady??0)+1\n    }\n    #onRelocate');n='        const cover = await view.getCover()';assert s.count(n)==1;s=s.replace(n,n+"\n        if(globalThis.lifecycleDelayCover){globalThis.lifecycleCoverWaiting=true;await utils.wait(300)}");p.write_text(s)
PY
glib-compile-resources --sourcedir="$d/src" --target="$d/root/usr/share/$app/$app.gresource" "$d/src/gresource.xml"
mkdir -p "$d"/{data,config,cache,runtime}; chmod 700 "$d/runtime"
cat > "$d/bus.conf" <<EOF
<!DOCTYPE busconfig PUBLIC "-//freedesktop//DTD D-Bus Bus Configuration 1.0//EN" "http://www.freedesktop.org/standards/dbus/1.0/busconfig.dtd">
<busconfig><type>session</type><listen>unix:tmpdir=$d/runtime</listen><auth>EXTERNAL</auth><policy context="default"><allow send_destination="*" eavesdrop="true"/><allow eavesdrop="true"/><allow own="*"/></policy></busconfig>
EOF
export XDG_DATA_HOME="$d/data" XDG_CONFIG_HOME="$d/config" XDG_CACHE_HOME="$d/cache" XDG_RUNTIME_DIR="$d/runtime" GSETTINGS_SCHEMA_DIR="$d/root/usr/share/glib-2.0/schemas" GSETTINGS_BACKEND=keyfile GIO_USE_VFS=local GTK_USE_PORTAL=0 GTK_A11Y=none ADW_DISABLE_PORTAL=1 GDK_DEBUG=no-portals LANG=C.UTF-8 SPEECHD_ADDRESS="unix_socket:$d/no-speech.sock" SPEECHD_CMD=/bin/true LIFECYCLE_TEST_FILE="$d/fixture.epub"
xvfb-run -a dbus-run-session --config-file="$d/bus.conf" -- timeout 60s gjs-console -m "$d/launch.js" > "$d/app.log" 2>&1 || { tail -30 "$d/app.log"; exit 1; }
grep 'LIFECYCLE_' "$d/app.log"
/usr/bin/python3 - "$d/app.log" "$mode" <<'PY'
from pathlib import Path
import sys
s=Path(sys.argv[1]).read_text(); count=s.count('has been already disposed'); shutdown=s.count('Attempting to run a JS callback during shutdown'); print('disposed callback failures:',count,'shutdown callback failures:',shutdown)
assert s.count('LIFECYCLE_CYCLE ')==6 and 'LIFECYCLE_RAPID_AND_STYLE_COMPLETE' in s and 'LIFECYCLE_CLOSE_DURING_COVER_PASS' in s
if sys.argv[2]=='candidate':assert count==0 and shutdown==0 and '-CRITICAL' not in s,(count,shutdown)
PY
