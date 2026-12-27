#!/usr/bin/env bash
set -euo pipefail
pkg=$(realpath "$1");repo=$(realpath "$2");here=$(cd -- "$(dirname -- "$0")"&&pwd);stageMode=${3:-both}
a=$(mktemp -d); mock=''; trap 'rc=$?; [[ -z $mock ]]||kill "$mock" 2>/dev/null||true; echo "Evidence: $a";exit "$rc"' EXIT
cp -a "$repo/src" "$a/src"
mkdir -p "$a"/{home,data,config,cache,runtime};chmod 700 "$a/runtime"
app=com.github.johnfactotum.Foliate;dpkg-deb -x "$pkg" "$a/root";glib-compile-schemas "$a/root/usr/share/glib-2.0/schemas"
sed "s@'/usr/share'@'$a/root/usr/share'@g" "$a/root/usr/bin/foliate" > "$a/launch.js"
/usr/bin/python3 "$here/fixture.py" "$a/book.pdf"
/usr/bin/python3 "$repo/tests/noble-pagination/fixture.py" "$a/reflow.epub"
/usr/bin/python3 "$repo/tests/noble-resume/instrument.py" "$a/src" "$here/probe.js"
/usr/bin/python3 "$here/reader-instrument.py" "$a/src"
glib-compile-resources --sourcedir="$a/src" --target="$a/root/usr/share/$app/$app.gresource" "$a/src/gresource.xml"
cat > "$a/bus.conf" <<END
<!DOCTYPE busconfig PUBLIC "-//freedesktop//DTD D-Bus Bus Configuration 1.0//EN" "http://www.freedesktop.org/standards/dbus/1.0/busconfig.dtd">
<busconfig><type>session</type><listen>unix:tmpdir=$a/runtime</listen><auth>EXTERNAL</auth><policy context="default"><allow send_destination="*" eavesdrop="true"/><allow receive_sender="*" eavesdrop="true"/><allow own="*"/></policy></busconfig>
END
for stage in initial reopen reflow;do
 /usr/bin/python3 "$repo/tests/noble-resume/ssip.py" "$a/$stage.sock" "$stage" > "$a/$stage.mock.log" 2>&1 & mock=$!
 for i in {1..20};do [[ -S "$a/$stage.sock" ]]&&break;sleep .1;done
 export a app stage
 if [[ $stage == reflow ]];then book="$a/reflow.epub";else book="$a/book.pdf";fi
 export book
 xvfb-run -a -s '-screen 0 1500x900x24' dbus-run-session --config-file="$a/bus.conf" -- bash -c 'set -eu; export HOME="$a/home" XDG_DATA_HOME="$a/data" XDG_CONFIG_HOME="$a/config" XDG_CACHE_HOME="$a/cache" XDG_RUNTIME_DIR="$a/runtime" GSETTINGS_SCHEMA_DIR="$a/root/usr/share/glib-2.0/schemas" GSETTINGS_BACKEND=keyfile GIO_USE_VFS=local GTK_USE_PORTAL=0 GTK_A11Y=none ADW_DISABLE_PORTAL=1 GDK_DEBUG=no-portals LANG=C.UTF-8 SPEECHD_ADDRESS="unix_socket:$a/$stage.sock" SPEECHD_CMD=/bin/true FIXED_SPEECH_STAGE="$stage"; gsettings set "$app.viewer.view" max-column-count 2; timeout 24s gjs-console -m "$a/launch.js" "$book" > "$a/$stage.app.log" 2>&1' || { cat "$a/$stage.app.log" "$a/$stage.mock.log";exit 1; }
 wait "$mock";mock=''
 grep 'FIXED_SPEECH_' "$a/$stage.app.log";grep 'UTTERANCE' "$a/$stage.mock.log"
 if [[ "$stageMode" == initial ]]; then break;fi
done

/usr/bin/python3 - "$a" <<'PY2'
from pathlib import Path
import json,sys
p=Path(sys.argv[1])
def utterances(stage):
 return [json.loads(x.split('UTTERANCE ',1)[1])['text'] for x in (p/f'{stage}.mock.log').read_text().splitlines() if x.startswith('UTTERANCE ')]
a,b,c=utterances('initial'),utterances('reopen'),utterances('reflow')
assert a==['UNIQUE DELTA ECHO FOXTROT GOLF','FOXTROT GOLF','FOXTROT GOLF'],a
assert b==['FOXTROT GOLF','CHARLIE DELTA ECHO FOXTROT','ECHO FOXTROT'],b
assert len(c)==3 and c[0].startswith('steady reading') and c[1]=='ALPHA CHAPTER' and c[2].startswith('Chapter 1, paragraph 1.'),c
assert 'WrongDocumentError' not in ''.join((p/f'{stage}.app.log').read_text() for stage in ['initial','reopen','reflow'])
print('PASS: actual right-page selection, marked pause/stop/restart, left and repeated selection, reflow selection and previous/next')
PY2
