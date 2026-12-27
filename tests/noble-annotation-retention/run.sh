#!/usr/bin/env bash
# Original synthetic EPUB, three native launches, preserve stale annotation records.
set -euo pipefail
[[ $# == 1 && -f $1 ]] || { echo "Usage: $0 package.deb" >&2; exit 2; }
pkg=$(realpath "$1"); here=$(cd -- "$(dirname -- "$0")" && pwd); repo=$(cd "$here/../.." && pwd)
d=$(mktemp -d); trap 'echo "Evidence: $d"' EXIT
cp -a "$repo/src" "$d/src"; dpkg-deb -x "$pkg" "$d/root"
app=com.github.johnfactotum.Foliate
glib-compile-schemas "$d/root/usr/share/glib-2.0/schemas"
sed "s@'/usr/share'@'$d/root/usr/share'@g" "$d/root/usr/bin/foliate" > "$d/launch.js"
/usr/bin/python3 "$repo/tests/noble-pagination/fixture.py" "$d/book.epub"
/usr/bin/python3 "$repo/tests/noble-scroll-history/instrument.py" "$d/src/book-viewer.js" "$here/probe.js"
glib-compile-resources --sourcedir="$d/src" --target="$d/root/usr/share/$app/$app.gresource" "$d/src/gresource.xml"
mkdir -p "$d"/{home,data,config,cache,runtime}; chmod 700 "$d/runtime"
cat > "$d/bus.conf" <<EOF
<!DOCTYPE busconfig PUBLIC "-//freedesktop//DTD D-Bus Bus Configuration 1.0//EN" "http://www.freedesktop.org/standards/dbus/1.0/busconfig.dtd">
<busconfig><type>session</type><listen>unix:tmpdir=$d/runtime</listen><auth>EXTERNAL</auth><policy context="default"><allow send_destination="*" eavesdrop="true"/><allow eavesdrop="true"/><allow own="*"/></policy></busconfig>
EOF
export HOME="$d/home" XDG_DATA_HOME="$d/data" XDG_CONFIG_HOME="$d/config" XDG_CACHE_HOME="$d/cache" XDG_RUNTIME_DIR="$d/runtime" GSETTINGS_SCHEMA_DIR="$d/root/usr/share/glib-2.0/schemas" GSETTINGS_BACKEND=keyfile GIO_USE_VFS=local GTK_USE_PORTAL=0 GTK_A11Y=none ADW_DISABLE_PORTAL=1 GDK_DEBUG=no-portals LANG=C.UTF-8 SPEECHD_ADDRESS="unix_socket:$d/no-speech.sock" SPEECHD_CMD=/bin/true
for stage in initial reopen second_reopen; do
 export ANNOT_REPLAY_STAGE="$stage"
 xvfb-run -a dbus-run-session --config-file="$d/bus.conf" -- timeout 35s gjs-console -m "$d/launch.js" "$d/book.epub" >"$d/$stage.app.log" 2>&1 || { cat "$d/$stage.app.log"; exit 1; }
 grep 'ANNOT_REPLAY' "$d/$stage.app.log"
 grep -q "ANNOT_REPLAY_STAGE $stage" "$d/$stage.app.log"
 ! grep -q ANNOT_REPLAY_FAILED "$d/$stage.app.log"
 ! grep -q 'Foliate-CRITICAL' "$d/$stage.app.log"
 if [[ $stage == initial ]]; then
  /usr/bin/python3 - "$d/data/$app/foliate-pagination.json" <<'PY2'
import json,sys
from pathlib import Path
p=Path(sys.argv[1]);d=json.loads(p.read_text());a=d['annotations'][0];print('valid CFI',a['value']);cfi=a['value'];invalid=['not-an-anchor','epubcfi(/6/999!/4/2/1:0)',cfi.split('!')[0]+'!/4/999/1:0)'];d['annotations'] += [{**a,'value':value,'text':'synthetic stale record '+str(i),'note':'Retain raw note '+str(i),'futureField': {'id':i,'preserve':True}} for i,value in enumerate(invalid)];p.write_text(json.dumps(d));p.with_suffix('.seeded.json').write_text(json.dumps(d))
PY2
 fi
 if [[ $stage == reopen ]]; then test "$(grep -c 'Could not render annotation' "$d/$stage.app.log")" -eq 2; grep -q 'ANNOT_REPLAY_SHARED_COPY 2' "$d/$stage.app.log"; cp "$d/data/$app/foliate-pagination.json" "$d/reopen.saved.json"; fi
done
/usr/bin/python3 - "$d" "$app" <<'PY2'
import sys,json
from pathlib import Path
d=Path(sys.argv[1]);p=d/'data'/sys.argv[2]/'foliate-pagination.json';final=json.loads(p.read_text())['annotations'];seed=json.loads(p.with_suffix('.seeded.json').read_text())['annotations'];reopen=json.loads((d/'reopen.saved.json').read_text())['annotations']
for records, expected in ((reopen,5),(final,6)):
 by={a['value']:a for a in records};assert len(by)==len(records)==expected,records
 assert seed[0]['value'] not in by,'explicitly deleted valid note reappeared'
 assert by[seed[1]['value']]['note']=='Edited valid note','valid note edit lost'
 assert all(by.get(a['value'])==a for a in seed[2:]),'original stale raw note lost or changed'
print('PASS: all three original stale records preserved exactly over two reopen/save cycles, valid edit and explicit deletion preserved, no duplicate records')
PY2
