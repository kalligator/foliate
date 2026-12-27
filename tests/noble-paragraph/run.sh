#!/usr/bin/env bash
set -euo pipefail
[[ $# == 2 && -f $1 ]] || { echo "Usage: $0 package.deb repo";exit 2; }
pkg=$(realpath "$1");repo=$(realpath "$2");here=$(cd -- "$(dirname -- "$0")" && pwd)
a=$(mktemp -d); mock=''; trap 'rc=$?; [[ -z $mock ]] || kill "$mock" 2>/dev/null || true; echo "Evidence: $a"; exit "$rc"' EXIT
cp -a "$repo/src" "$a/src"
mkdir -p "$a"/{home,data,config,cache,runtime};chmod 700 "$a/runtime"
app=com.github.johnfactotum.Foliate; dpkg-deb -x "$pkg" "$a/root"; glib-compile-schemas "$a/root/usr/share/glib-2.0/schemas"
sed "s@'/usr/share'@'$a/root/usr/share'@g" "$a/root/usr/bin/foliate" > "$a/launch.js"
/usr/bin/python3 "$here/fixture.py" "$a/book.epub"
/usr/bin/python3 "$repo/tests/noble-resume/instrument.py" "$a/src" "$here/probe.js"
glib-compile-resources --sourcedir="$a/src" --target="$a/root/usr/share/$app/$app.gresource" "$a/src/gresource.xml"
cat > "$a/bus.conf" <<EOF
<!DOCTYPE busconfig PUBLIC "-//freedesktop//DTD D-Bus Bus Configuration 1.0//EN" "http://www.freedesktop.org/standards/dbus/1.0/busconfig.dtd">
<busconfig><type>session</type><listen>unix:tmpdir=$a/runtime</listen><auth>EXTERNAL</auth><policy context="default"><allow send_destination="*" eavesdrop="true"/><allow receive_sender="*" eavesdrop="true"/><allow own="*"/></policy></busconfig>
EOF
for stage in initial reopen;do
 /usr/bin/python3 "$repo/tests/noble-resume/ssip.py" "$a/$stage.sock" paragraph > "$a/$stage.mock.log" 2>&1 & mock=$!
 for i in {1..20};do [[ -S "$a/$stage.sock" ]] && break;sleep .1;done
 export a app stage
 xvfb-run -a dbus-run-session --config-file="$a/bus.conf" -- bash -c 'set -eu; export HOME="$a/home" XDG_DATA_HOME="$a/data" XDG_CONFIG_HOME="$a/config" XDG_CACHE_HOME="$a/cache" XDG_RUNTIME_DIR="$a/runtime" GSETTINGS_SCHEMA_DIR="$a/root/usr/share/glib-2.0/schemas" GSETTINGS_BACKEND=keyfile GIO_USE_VFS=local GTK_USE_PORTAL=0 GTK_A11Y=none ADW_DISABLE_PORTAL=1 GDK_DEBUG=no-portals LANG=C.UTF-8 SPEECHD_ADDRESS="unix_socket:$a/$stage.sock" SPEECHD_CMD=/bin/true PARAGRAPH_TEST_STAGE="$stage"; gsettings set "$app.viewer.view" show-reading-marker true; timeout 30s gjs-console -m "$a/launch.js" "$a/book.epub" > "$a/$stage.app.log" 2>&1' || { cat "$a/$stage.app.log" "$a/$stage.mock.log";exit 1; }
 wait "$mock";mock=''
 grep 'PARAGRAPH_STATE' "$a/$stage.app.log"
 grep 'UTTERANCE' "$a/$stage.mock.log"
 cp "$a/data/$app/foliate-paragraph.json" "$a/$stage.saved.json"
done
/usr/bin/python3 - "$a" <<'PY'
from pathlib import Path
import json,sys
p=Path(sys.argv[1])
def utterances(stage):
 return [json.loads(x.split('UTTERANCE ',1)[1])['text'].split()[0] for x in (p/f'{stage}.mock.log').read_text().splitlines() if x.startswith('UTTERANCE ')]
a,b=utterances('initial'),utterances('reopen')
assert a==['BRAVO','ALPHA','BRAVO'],a
assert b==['DELTA'],b
initial=json.loads((p/'initial.saved.json').read_text())
reopened=json.loads((p/'reopen.saved.json').read_text())
saved=initial['narrationPosition']
assert saved['precision']=='paragraph' and saved['index']==2,saved
# The real persisted red marker follows the selected paragraph in the same chapter.
marker=initial['readingMarker']; final_marker=reopened['readingMarker']
assert marker['section']==final_marker['section']==2 and final_marker['ratio']>marker['ratio'],(marker,final_marker)
print('PASS: native quick controls, stopped/paused silent seek, playing prev/next, cross-empty-section, start/end boundaries, rapid alternating, stop/restart paragraph persistence')
PY
