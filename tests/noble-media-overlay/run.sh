#!/usr/bin/env bash
# Exact package resources in native WebKit, synthetic SMIL, silent controlled media.
set -euo pipefail
[[ $# == 2 && -f $1 && $2 =~ ^(baseline|candidate)$ ]] || {
    echo "Usage: $0 package.deb baseline|candidate" >&2; exit 2;
}
pkg=$(realpath "$1"); expect=$2
here=$(cd -- "$(dirname -- "$0")" && pwd); repo=$(cd "$here/../.." && pwd)
d=$(mktemp -d /tmp/foliate-media-package.XXXXXX); pid=''
trap '[[ -z $pid ]] || kill "$pid" 2>/dev/null || true; echo "Evidence: $d"' EXIT
mkdir -p "$d"/{renderer/tests,home,data,config,cache,runtime}; chmod 700 "$d/runtime"
dpkg-deb -x "$pkg" "$d/root"
python3 - "$d" <<'PY2'
from pathlib import Path
import subprocess,sys
d=Path(sys.argv[1]); app='com.github.johnfactotum.Foliate'
resource=d/'root/usr/share'/app/(app+'.gresource')
prefix='/'+app.replace('.','/')+'/foliate-js/'
for name in subprocess.check_output(['gresource','list',str(resource)],text=True).splitlines():
    if name.startswith(prefix):
        dest=d/'renderer'/name[len(prefix):]
        dest.parent.mkdir(parents=True,exist_ok=True)
        dest.write_bytes(subprocess.check_output(['gresource','extract',str(resource),name]))
PY2
cp "$repo/src/foliate-js/tests/noble-media-race-tests.js" "$d/renderer/tests/"
cat > "$d/renderer/media-race.html" <<'HTML'
<!doctype html><meta charset="utf-8"><script type="module">
try { await import('./tests/noble-media-race-tests.js') }
catch(e) { console.error(e.message,e.stack); console.log('MEDIA_RACE_FATAL') }
document.title='foliate-gate-complete'
</script>
HTML
port=$(python3 -c 'import socket;s=socket.socket();s.bind(("127.0.0.1",0));print(s.getsockname()[1]);s.close()')
(cd "$d/renderer"; exec python3 -m http.server "$port" --bind 127.0.0.1) >"$d/http.log" 2>&1 & pid=$!
sleep .3
HOME="$d/home" XDG_DATA_HOME="$d/data" XDG_CONFIG_HOME="$d/config" XDG_CACHE_HOME="$d/cache" XDG_RUNTIME_DIR="$d/runtime" GTK_A11Y=none GSETTINGS_BACKEND=memory xvfb-run -a dbus-run-session -- gjs -m "$here/runner.js" "http://127.0.0.1:$port/media-race.html" >"$d/app.log" 2>&1
grep 'MEDIA_RACE_' "$d/app.log"
if [[ $expect == candidate ]]; then
    grep -q 'MEDIA_RACE_COMPLETE 15 0' "$d/app.log"
else
    grep -q 'MEDIA_RACE_COMPLETE 1 14' "$d/app.log"
fi
! grep -q 'MEDIA_RACE_FATAL' "$d/app.log"
