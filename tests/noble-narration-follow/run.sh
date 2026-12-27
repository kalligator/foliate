#!/usr/bin/env bash
# Real GTK reader and silent SSIP mock; no private data or audible output.
set -euo pipefail
[[ $# == 3 && -f $1 && $2 =~ ^(baseline|candidate)$ && $3 =~ ^(unmarked-on|unmarked-off|marked-off)$ ]] || { echo "Usage: $0 package.deb baseline|candidate unmarked-on|unmarked-off|marked-off" >&2; exit 2; }
pkg=$(realpath "$1"); here=$(cd -- "$(dirname -- "$0")" && pwd); repo=$(cd "$here/../.." && pwd); expect=$2; mode=$3
a=$(mktemp -d); mock=''
trap 'rc=$?; [[ -z $mock ]] || kill "$mock" 2>/dev/null || true; echo "Evidence: $a"' EXIT
mkdir -p "$a/src"; dpkg-deb -x "$pkg" "$a/root"; glib-compile-schemas "$a/root/usr/share/glib-2.0/schemas"
/usr/bin/python3 - "$a" <<'PYEXTRACT'
import pathlib,subprocess,sys,xml.etree.ElementTree as ET
p=pathlib.Path(sys.argv[1]);id='com.github.johnfactotum.Foliate';prefix='/'+id.replace('.','/');r=p/'root/usr/share'/id/(id+'.gresource');src=p/'src';tree=ET.Element('gresources');g=ET.SubElement(tree,'gresource',prefix=prefix)
for name in subprocess.check_output(['gresource','list',str(r)],text=True).splitlines():
 assert name.startswith(prefix+'/');rel=name[len(prefix)+1:];dest=src/rel;dest.parent.mkdir(parents=True,exist_ok=True);dest.write_bytes(subprocess.check_output(['gresource','extract',str(r),name]));ET.SubElement(g,'file').text=rel
ET.ElementTree(tree).write(src/'gresource.xml',encoding='utf-8',xml_declaration=True)
PYEXTRACT
sed "s@'/usr/share'@'$a/root/usr/share'@g" "$a/root/usr/bin/foliate" > "$a/launch.js"
/usr/bin/python3 "$here/fixture.py" "$a/long.epub"
python3 "$here/instrument.py" "$a/src" "$here/probe.js"
glib-compile-resources --sourcedir="$a/src" --target="$a/root/usr/share/com.github.johnfactotum.Foliate/com.github.johnfactotum.Foliate.gresource" "$a/src/gresource.xml"
mkdir -p "$a"/{data,config,cache,runtime}; chmod 700 "$a/runtime"
cat > "$a/bus.conf" <<EOF
<!DOCTYPE busconfig PUBLIC "-//freedesktop//DTD D-Bus Bus Configuration 1.0//EN" "http://www.freedesktop.org/standards/dbus/1.0/busconfig.dtd">
<busconfig><type>session</type><listen>unix:tmpdir=$a/runtime</listen><auth>EXTERNAL</auth><policy context="default"><allow send_destination="*" eavesdrop="true"/><allow eavesdrop="true"/><allow own="*"/></policy></busconfig>
EOF
/usr/bin/python3 "$here/ssip.py" "$a/speech.sock" "$mode" > "$a/mock.log" 2>&1 & mock=$!
for i in {1..20}; do [[ -S "$a/speech.sock" ]] && break; sleep .1; done
export a FOLLOW_MODE="$mode"
xvfb-run -a -s '-screen 0 800x600x24 -dpi 96' dbus-run-session --config-file="$a/bus.conf" -- bash -c 'set -eu; export XDG_DATA_HOME="$a/data" XDG_CONFIG_HOME="$a/config" XDG_CACHE_HOME="$a/cache" XDG_RUNTIME_DIR="$a/runtime" GSETTINGS_SCHEMA_DIR="$a/root/usr/share/glib-2.0/schemas" GSETTINGS_BACKEND=keyfile GIO_USE_VFS=local GTK_USE_PORTAL=0 GTK_A11Y=none ADW_DISABLE_PORTAL=1 GDK_DEBUG=no-portals LANG=C.UTF-8 SPEECHD_ADDRESS="unix_socket:$a/speech.sock" SPEECHD_CMD=/bin/true; app=com.github.johnfactotum.Foliate; if [[ "$FOLLOW_MODE" == unmarked-on ]]; then marker=true; else marker=false; fi; gsettings set "$app.viewer.view" show-reading-marker "$marker"; gsettings set "$app.window" default-width 680; gsettings set "$app.window" default-height 440; gsettings set "$app.viewer.view" max-column-count 1; timeout 25s gjs-console -m "$a/launch.js" "$a/long.epub" > "$a/app.log" 2>&1' || { tail -50 "$a/app.log"; cat "$a/mock.log"; exit 1; }
/usr/bin/python3 - "$a/app.log" "$a/mock.log" "$expect" "$mode" <<'PY2'
from pathlib import Path
import sys,json
s=Path(sys.argv[1]).read_text();m=Path(sys.argv[2]).read_text();expect,mode=sys.argv[3:];rows=[json.loads(l.split('FOLLOW_RANGE ',1)[1]) for l in s.splitlines() if 'FOLLOW_RANGE ' in l];print('FOLLOW_RESULTS',json.dumps(rows));assert 'FOLLOW_NATIVE_COMPLETE' in s and 'DISCONNECTED' in m
if mode.endswith('-off'):assert all(v['marker']=='none' for v in rows),rows
else:assert all(v['marker']=='block' for v in rows),rows
if mode=='marked-off':
 marks=[v for v in rows if v['kind']=='mark'];assert len(marks)==1 and marks[0]['visible'] and marks[0]['start']>0,rows
else:
 r=[v for v in rows if v['kind']=='begin'];assert len(r)>=4,r
 if expect=='baseline' and mode=='unmarked-off':assert sum(v['visible'] for v in r)==1 and len({v['start'] for v in r})==1,r
 else:assert all(v['visible'] for v in r) and len({v['start'] for v in r})>=3,r
print('PASS',expect,mode)
PY2
