#!/usr/bin/env bash
set -euo pipefail
[[ $# == 3 && -f $1 && -d $3 ]] || { echo "Usage: $0 package.deb kokoro-heart|pocket-eleni trial-dir" >&2; exit 2; }
pkg=$(realpath "$1"); provider=$2; trial=$(realpath "$3"); here=$(cd "$(dirname "$0")" && pwd); repo=$(cd "$here/../.." && pwd)
case "$provider" in kokoro-heart) lang=en;; pocket-eleni) lang=el;; *) exit 2;; esac
if [[ ${FOLIATE_PRIVATE_AUDIO:-} != 1 ]]; then
 r=$(mktemp -d /tmp/foliate-neural-audio.XXXXXX); chmod 700 "$r"; mkdir -m700 "$r/pulse" "$r/config" "$r/state"; export XDG_RUNTIME_DIR="$r" PIPEWIRE_RUNTIME_DIR="$r" PULSE_RUNTIME_PATH="$r/pulse" PULSE_SERVER="unix:$r/pulse/native" XDG_CONFIG_HOME="$r/config" XDG_STATE_HOME="$r/state" GIO_USE_VFS=local FOLIATE_PRIVATE_AUDIO=1; unset PIPEWIRE_REMOTE; echo "Private audio evidence: $r"; exec dbus-run-session -- bash "$0" "$pkg" "$provider" "$trial"
fi
r=$XDG_RUNTIME_DIR; d=$(mktemp -d); mock=''; cap=''; p=''; q=''; w=''; trap 'rc=$?; for proc in "$mock" "$cap" "$w" "$q" "$p"; do [[ -z $proc ]] || kill "$proc" 2>/dev/null || true; done; echo "Evidence: $d"; exit "$rc"' EXIT
pipewire > "$r/pipewire.log" 2>&1 & p=$!; for i in {1..30}; do [[ -S "$r/pipewire-0" ]] && break; sleep .1; done; test -S "$r/pipewire-0"
pipewire-pulse > "$r/pulse.log" 2>&1 & q=$!; wireplumber -c policy.conf > "$r/wireplumber.log" 2>&1 & w=$!; for i in {1..40}; do [[ -S "$r/pulse/native" ]] && break; sleep .1; done; test -S "$r/pulse/native"
pactl load-module module-null-sink sink_name=foliate_test sink_properties=device.description=FoliatePrivateTest >/dev/null; sleep .5; [[ $(pactl list short sinks | wc -l) = 1 ]]; pactl list short sinks | grep foliate_test; /usr/bin/parec --raw --device=foliate_test.monitor --rate=24000 --format=s16le --channels=1 --latency-msec=20 --process-time-msec=10 > "$d/monitor.raw" 2> "$d/monitor.log" & cap=$!
cp -a "$repo/src" "$d/src"; dpkg-deb -x "$pkg" "$d/root"; id=com.github.johnfactotum.Foliate; glib-compile-schemas "$d/root/usr/share/glib-2.0/schemas"; sed "s@'/usr/share'@'$d/root/usr/share'@g" "$d/root/usr/bin/foliate" > "$d/launch.js"
mode=${NEURAL_TEST_MODE:-controls}; probe=probe.js
if [[ $mode == lookahead ]]; then [[ $provider == kokoro-heart ]]; probe=probe-lookahead.js; fi
/usr/bin/python3 "$here/fixture.py" "$d/book.epub" "$lang" "$mode"
/usr/bin/python3 - "$d/src/book-viewer.js" "$here/$probe" <<'PY'
from pathlib import Path
import sys
p=Path(sys.argv[1]);s=p.read_text();n='        else await this._view.next()\n    }\n    #onRelocate';assert s.count(n)==1;p.write_text(s.replace(n,'        else await this._view.next()\n'+Path(sys.argv[2]).read_text()+'    }\n    #onRelocate'))
PY
glib-compile-resources --sourcedir="$d/src" --target="$d/root/usr/share/$id/$id.gresource" "$d/src/gresource.xml"; mkdir -p "$d"/{data,config,cache,runtime}; chmod 700 "$d/runtime"; mkdir -p "$d/config/$id"
/usr/bin/python3 - "$d/config/$id/neural-voices.json" "$trial" "$PULSE_SERVER" <<'PY'
import sys,json,os
from pathlib import Path
p,t,s=Path(sys.argv[1]),Path(sys.argv[2]),sys.argv[3]; p.write_text(json.dumps({'enabled':True,'python':str(t/'.venv/bin/python'),'worker':os.environ.get('NEURAL_TEST_WORKER',str(t/'provider-prototype/worker.py')),'registry':str(t/'provider-prototype/voices.json'),'server':s,'sink':'foliate_test'}))
PY
cat > "$d/bus.conf" <<EOF
<!DOCTYPE busconfig PUBLIC "-//freedesktop//DTD D-Bus Bus Configuration 1.0//EN" "http://www.freedesktop.org/standards/dbus/1.0/busconfig.dtd">
<busconfig><type>session</type><listen>unix:tmpdir=$d/runtime</listen><auth>EXTERNAL</auth><policy context="default"><allow send_destination="*" eavesdrop="true"/><allow eavesdrop="true"/><allow own="*"/></policy></busconfig>
EOF
for stage in initial reopen; do
 /usr/bin/python3 "$repo/tests/noble-tts/ssip.py" "$d/$stage.sock" > "$d/$stage.ssip.log" 2>&1 & mock=$!; for i in {1..20}; do [[ -S "$d/$stage.sock" ]] && break; sleep .1; done
 export d provider stage id
 xvfb-run -a dbus-run-session --config-file="$d/bus.conf" -- bash -c 'set -eu; export XDG_DATA_HOME="$d/data" XDG_CONFIG_HOME="$d/config" XDG_CACHE_HOME="$d/cache" XDG_RUNTIME_DIR="$d/runtime" GSETTINGS_SCHEMA_DIR="$d/root/usr/share/glib-2.0/schemas" GSETTINGS_BACKEND=keyfile GIO_USE_VFS=local GTK_USE_PORTAL=0 GTK_A11Y=none ADW_DISABLE_PORTAL=1 GDK_DEBUG=no-portals LANG=C.UTF-8 SPEECHD_ADDRESS="unix_socket:$d/$stage.sock" SPEECHD_CMD=/bin/true NEURAL_TEST_PROVIDER="$provider" NEURAL_TEST_STAGE="$stage"; timeout 130s gjs-console -m "$d/launch.js" "$d/book.epub" > "$d/$stage.app.log" 2>&1' || { tail -50 "$d/$stage.app.log"; exit 1; }
 wait "$mock"; mock=''; grep 'NEURAL_UI_' "$d/$stage.app.log"; grep -q NEURAL_UI_COMPLETE "$d/$stage.app.log"; ! grep -q SPEECH_ACCEPTED "$d/$stage.ssip.log"; cp "$d/data/$id/foliate-neural-$lang.json" "$d/$stage.saved.json"
 [[ -z $(pactl list short sink-inputs) ]]
done
kill "$cap"; wait "$cap" || true; cap=''; /usr/bin/python3 - "$d" <<'PY'
import json,sys,struct
from pathlib import Path
p=Path(sys.argv[1]); a=json.loads((p/'initial.saved.json').read_text())['narrationPosition']; b=json.loads((p/'reopen.saved.json').read_text())['narrationPosition']; assert a['precision']!='mark' and b['precision']!='mark'; data=(p/'monitor.raw').read_bytes();peak=max((abs(x[0]) for x in struct.iter_unpack('<h',data[:len(data)//2*2])),default=0);assert peak>160 and len(data)>10000;print('PASS: actual private monitor PCM, native provider controls, no system SSIP speech, fallback position survived normal reopen; peak',peak)
PY
