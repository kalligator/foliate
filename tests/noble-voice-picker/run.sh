#!/usr/bin/env bash
# Real GTK widgets and SSIP commands; no speaker output or user book data.
set -euo pipefail
[[ $# == 2 && -f $1 ]] || { echo "Usage: $0 /path/to/foliate.deb mixed|basic-only|saved-basic" >&2; exit 2; }
pkg=$(realpath "$1"); here=$(cd -- "$(dirname -- "$0")" && pwd); repo=$(cd "$here/../.." && pwd)
d=$(mktemp -d); mock=''
trap 'rc=$?; [[ -z $mock ]] || kill "$mock" 2>/dev/null || true; if (( rc == 0 )); then rm -rf -- "$d"; else echo "Evidence: $d"; fi' EXIT
dpkg-deb -x "$pkg" "$d/root"; glib-compile-schemas "$d/root/usr/share/glib-2.0/schemas"
sed "s@'/usr/share'@'$d/root/usr/share'@g" "$d/root/usr/bin/foliate" > "$d/launch.js"
python3 "$repo/tests/noble-pagination/fixture.py" "$d/long.epub"
python3 - "$d" "$here/probe.js" <<'PYEXTRACT'
from pathlib import Path
import sys, subprocess, xml.etree.ElementTree as ET
p=Path(sys.argv[1]); src=p/'src'; src.mkdir(); resource=p/'root/usr/share/com.github.johnfactotum.Foliate/com.github.johnfactotum.Foliate.gresource'
manifest=ET.Element('gresources'); group=ET.SubElement(manifest,'gresource',prefix='/')
for name in subprocess.check_output(['gresource','list',str(resource)],text=True).splitlines():
    rel=name.lstrip('/'); dest=src/rel; dest.parent.mkdir(parents=True,exist_ok=True); dest.write_bytes(subprocess.check_output(['gresource','extract',str(resource),name])); ET.SubElement(group,'file',compressed='true').text=rel
book=src/'com/github/johnfactotum/Foliate/book-viewer.js'; s=book.read_text(); marker='        else await this._view.next()\n    }\n    #onRelocate'; assert s.count(marker)==1; book.write_text(s.replace(marker,'        else await this._view.next()\n'+Path(sys.argv[2]).read_text()+'    }\n    #onRelocate'))
xml=p/'resource.xml'; ET.ElementTree(manifest).write(xml,encoding='utf-8',xml_declaration=True); subprocess.run(['glib-compile-resources','--sourcedir='+str(src),'--target='+str(resource),str(xml)],check=True)
PYEXTRACT
mkdir -p "$d"/{data,config,cache,runtime}; chmod 700 "$d/runtime"
cat > "$d/bus.conf" <<EOF
<!DOCTYPE busconfig PUBLIC "-//freedesktop//DTD D-Bus Bus Configuration 1.0//EN" "http://www.freedesktop.org/standards/dbus/1.0/busconfig.dtd">
<busconfig><type>session</type><listen>unix:tmpdir=$d/runtime</listen><auth>EXTERNAL</auth><policy context="default"><allow send_destination="*" eavesdrop="true"/><allow eavesdrop="true"/><allow own="*"/></policy></busconfig>
EOF
python3 "$here/ssip.py" "$d/speech.sock" "$2" > "$d/mock.log" 2>&1 & mock=$!
for i in {1..20}; do [[ -S "$d/speech.sock" ]] && break; sleep .1; done
export XDG_DATA_HOME="$d/data" XDG_CONFIG_HOME="$d/config" XDG_CACHE_HOME="$d/cache" XDG_RUNTIME_DIR="$d/runtime" GSETTINGS_SCHEMA_DIR="$d/root/usr/share/glib-2.0/schemas" GSETTINGS_BACKEND=keyfile GIO_USE_VFS=local GTK_USE_PORTAL=0 GTK_A11Y=none NO_AT_BRIDGE=1 ADW_DISABLE_PORTAL=1 GDK_DEBUG=no-portals LANG=C.UTF-8 SPEECHD_ADDRESS="unix_socket:$d/speech.sock" SPEECHD_CMD=/bin/true
export NOBLE_VOICE_PICKER_MODE="$2"
schema=com.github.johnfactotum.Foliate.narration
if [[ "$2" == saved-basic ]]; then
  gsettings set "$schema" output-module espeak-ng
  gsettings set "$schema" voice-name 'Greek Voice 987'
  gsettings set "$schema" voice-language el
fi
if [[ "$2" == mixed ]]; then
  app="$d/config/com.github.johnfactotum.Foliate"; mkdir -p "$app"
  printf 'no inference invoked\n' > "$d/worker.py"
  python3 - "$app/neural-voices.json" "$d" <<'PYREG'
import sys,json
from pathlib import Path
p=Path(sys.argv[1]); d=Path(sys.argv[2]); r=d/'voices.json'; r.write_text(json.dumps({'schema':1,'providers':[{'id':'kokoro-heart','engine':'kokoro','label':'Heart','language':'en-US','rate':True,'pitch':False,'exactWordMarks':False},{'id':'pocket-eleni','engine':'pocket','label':'Eleni','language':'el-GR','rate':False,'pitch':False,'exactWordMarks':False}]})); p.write_text(json.dumps({'enabled':True,'python':'/usr/bin/python3','worker':str(d/'worker.py'),'registry':str(r),'server':'unix:'+str(d/'unused'),'sink':'unused'}))
PYREG
fi
xvfb-run -a dbus-run-session --config-file="$d/bus.conf" -- timeout 35s gjs-console -m "$d/launch.js" "$d/long.epub" > "$d/app.log" 2>&1 || { cat "$d/app.log"; tail -n 25 "$d/mock.log"; exit 1; }
grep VOICE_PICKER_PASS "$d/app.log"; grep -q "VOICE_PICKER_COMPLETE $2" "$d/app.log"
! grep -q '^SPEAK$' "$d/mock.log"
