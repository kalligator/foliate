#!/usr/bin/env bash
set -euo pipefail
[[ $# -ge 2 && -f $1 ]] || { echo "Usage: $0 package.deb repo [source-override-dir] [baseline|candidate]"; exit 2; }
pkg=$(realpath "$1"); repo=$(realpath "$2"); override=${3:-}; mode=${4:-candidate}; here=$(cd -- "$(dirname -- "$0")" && pwd)
a=$(mktemp -d); mock=''; trap 'rc=$?; [[ -z $mock ]] || kill "$mock" 2>/dev/null || true; echo "Evidence: $a"; exit "$rc"' EXIT
cp -a "$repo/src" "$a/src"; if [[ -n "$override" ]]; then cp "$override/app/$([[ $mode == baseline ]] && echo orig || echo new)/src/book-viewer.js" "$a/src/book-viewer.js"; cp "$override/app/$([[ $mode == baseline ]] && echo orig || echo new)/src/data.js" "$a/src/data.js"; cp "$override/app/$([[ $mode == baseline ]] && echo orig || echo new)/src/reader/reader.js" "$a/src/reader/reader.js"; cp "$override/renderer/$([[ $mode == baseline ]] && echo orig || echo new)/view.js" "$a/src/foliate-js/view.js"; fi
mkdir -p "$a"/{home,data,config,cache,runtime}; chmod 700 "$a/runtime"
app=com.github.johnfactotum.Foliate; dpkg-deb -x "$pkg" "$a/root"; glib-compile-schemas "$a/root/usr/share/glib-2.0/schemas"
sed "s@'/usr/share'@'$a/root/usr/share'@g" "$a/root/usr/bin/foliate" > "$a/launch.js"
/usr/bin/python3 "$repo/tests/noble-pagination/fixture.py" "$a/long.epub"
# First block must be long enough to contain distinct marks.
/usr/bin/python3 - "$a/long.epub" <<'PY'
import zipfile,sys,pathlib
p=pathlib.Path(sys.argv[1]); q=p.with_suffix('.tmp')
with zipfile.ZipFile(p) as inp, zipfile.ZipFile(q,'w') as out:
 for i in inp.infolist():
  b=inp.read(i.filename)
  if i.filename=='c0.xhtml': b=b.replace(b'ALPHA CHAPTER</h1>',b'ALPHA CHAPTER UNIQUE DELTA ECHO FOXTROT GOLF</h1>')
  out.writestr(i,b)
q.replace(p)
other=p.with_name('other.epub')
with zipfile.ZipFile(p) as inp, zipfile.ZipFile(other,'w') as out:
 for i in inp.infolist():
  b=inp.read(i.filename)
  if i.filename=='package.opf': b=b.replace(b'foliate-pagination',b'foliate-resume-other')
  if i.filename=='c0.xhtml': b=b.replace(b'ALPHA CHAPTER UNIQUE DELTA ECHO FOXTROT GOLF',b'OTHER BOOK FIRST SENTENCE')
  out.writestr(i,b)
PY
/usr/bin/python3 "$here/instrument.py" "$a/src" "$here/probe.js"
glib-compile-resources --sourcedir="$a/src" --target="$a/root/usr/share/$app/$app.gresource" "$a/src/gresource.xml"
cat > "$a/bus.conf" <<EOF
<!DOCTYPE busconfig PUBLIC "-//freedesktop//DTD D-Bus Bus Configuration 1.0//EN" "http://www.freedesktop.org/standards/dbus/1.0/busconfig.dtd">
<busconfig><type>session</type><listen>unix:tmpdir=$a/runtime</listen><auth>EXTERNAL</auth><policy context="default"><allow send_destination="*" eavesdrop="true"/><allow eavesdrop="true"/><allow own="*"/></policy></busconfig>
EOF
for stage in initial reopen different; do
 /usr/bin/python3 "$here/ssip.py" "$a/$stage.sock" "$stage" > "$a/$stage.mock.log" 2>&1 & mock=$!
 for i in {1..20}; do [[ -S "$a/$stage.sock" ]] && break; sleep .1; done
 export a app stage
 if [[ $stage == different ]]; then book="$a/other.epub"; else book="$a/long.epub"; fi
 export book
 xvfb-run -a dbus-run-session --config-file="$a/bus.conf" -- bash -c 'set -eu; export HOME="$a/home" XDG_DATA_HOME="$a/data" XDG_CONFIG_HOME="$a/config" XDG_CACHE_HOME="$a/cache" XDG_RUNTIME_DIR="$a/runtime" GSETTINGS_SCHEMA_DIR="$a/root/usr/share/glib-2.0/schemas" GSETTINGS_BACKEND=keyfile GIO_USE_VFS=local GTK_USE_PORTAL=0 GTK_A11Y=none ADW_DISABLE_PORTAL=1 GDK_DEBUG=no-portals LANG=C.UTF-8 SPEECHD_ADDRESS="unix_socket:$a/$stage.sock" SPEECHD_CMD=/bin/true RESUME_TEST_STAGE="$stage"; gsettings set "$app.viewer.view" show-reading-marker false; timeout 22s gjs-console -m "$a/launch.js" "$book" > "$a/$stage.app.log" 2>&1' || { cat "$a/$stage.app.log" "$a/$stage.mock.log"; exit 1; }
 wait "$mock"; mock=''
 if [[ $stage == different ]]; then
  cp "$a/data/$app/foliate-resume-other.json" "$a/$stage.saved.json"
  cmp "$a/data/$app/foliate-pagination.json" "$a/reopen.saved.json"
 else cp "$a/data/$app/foliate-pagination.json" "$a/$stage.saved.json"; fi
 grep 'RESUME_' "$a/$stage.app.log"; grep -E 'UTTERANCE|REAL_MARK' "$a/$stage.mock.log"
done
/usr/bin/python3 - "$a" "$mode" <<'PY'
from pathlib import Path
import json,sys
p=Path(sys.argv[1]); mode=sys.argv[2]
def extract(stage,name):return [json.loads(x.split(name+' ',1)[1]) for x in (p/f'{stage}.mock.log').read_text().splitlines() if x.startswith(name+' ')]
a=extract('initial','UTTERANCE'); b=extract('reopen','UTTERANCE'); mark=extract('initial','REAL_MARK')[0]['text']; print('expected marked word',mark)
assert len(a)==3 and len(b)==3,(a,b)
c=extract('different','UTTERANCE'); assert len(c)==1 and c[0]['text'].startswith('OTHER BOOK'),c
if mode=='candidate':
 assert a[1]['text'].startswith(mark),(mark,a)
 assert a[2]['text'].startswith(mark),(mark,a)
 assert b[0]['text'].startswith(mark),(mark,b)
 assert 'BRAVO CHAPTER' in b[1]['text'],b
 assert b[1]['text']==b[2]['text'],b
 s=json.loads((p/'initial.saved.json').read_text())['narrationPosition'];assert s['cfi'].startswith('epubcfi('),s
 assert 'RESUME_MANUAL_CLEARED null' in (p/'reopen.app.log').read_text()
 print('PASS: actual word resume after Pause, Stop and restart, manual new section, unmarked utterance resumes same start, second book leaves first anchor untouched')
else:
 assert not a[1]['text'].startswith(mark) or not b[0]['text'].startswith(mark),(a,b)
 print('BASELINE: exact word not preserved')
PY
