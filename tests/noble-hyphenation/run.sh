#!/usr/bin/env bash
set -euo pipefail
[[ $# == 2 && -f $1 && $2 =~ ^(baseline|candidate)$ ]] || { echo "Usage: $0 package.deb baseline|candidate" >&2; exit 2; }
pkg=$(realpath "$1"); here=$(cd -- "$(dirname -- "$0")" && pwd); repo=$(cd "$here/../.." && pwd); expect=$2; d=$(mktemp -d /tmp/foliate-hyphen-probe.XXXXXX)
trap 'echo "Evidence: $d"' EXIT
mkdir -p "$d/src"; dpkg-deb -x "$pkg" "$d/root"; glib-compile-schemas "$d/root/usr/share/glib-2.0/schemas"
python3 - "$d" <<'EXTRACT'
from pathlib import Path
import subprocess,sys,xml.etree.ElementTree as ET
p=Path(sys.argv[1]);app='com.github.johnfactotum.Foliate';prefix='/'+app.replace('.','/');r=p/'root/usr/share'/app/(app+'.gresource');tree=ET.Element('gresources');g=ET.SubElement(tree,'gresource',prefix=prefix)
for n in subprocess.check_output(['gresource','list',str(r)],text=True).splitlines():
 rel=n[len(prefix)+1:];dest=p/'src'/rel;dest.parent.mkdir(parents=True,exist_ok=True);dest.write_bytes(subprocess.check_output(['gresource','extract',str(r),n]));ET.SubElement(g,'file').text=rel
ET.ElementTree(tree).write(p/'src/gresource.xml',encoding='utf-8',xml_declaration=True)
EXTRACT
sed "s@'/usr/share'@'$d/root/usr/share'@g" "$d/root/usr/bin/foliate" > "$d/launch.js"
python3 "$repo/tests/noble-pagination/fixture.py" "$d/long.epub"
python3 - "$d/src/book-viewer.js" "$here/probe.js" <<'PY'
from pathlib import Path
import sys
p=Path(sys.argv[1]); s=p.read_text(); n='        else await this._view.next()\n    }\n    #onRelocate'; assert s.count(n)==1
p.write_text(s.replace(n,'        else await this._view.next()\n'+Path(sys.argv[2]).read_text()+'    }\n    #onRelocate'))
PY
glib-compile-resources --sourcedir="$d/src" --target="$d/root/usr/share/com.github.johnfactotum.Foliate/com.github.johnfactotum.Foliate.gresource" "$d/src/gresource.xml"
mkdir -p "$d"/{data,config,cache,runtime}; chmod 700 "$d/runtime"
cat > "$d/bus.conf" <<EOF
<!DOCTYPE busconfig PUBLIC "-//freedesktop//DTD D-Bus Bus Configuration 1.0//EN" "http://www.freedesktop.org/standards/dbus/1.0/busconfig.dtd">
<busconfig><type>session</type><listen>unix:tmpdir=$d/runtime</listen><auth>EXTERNAL</auth><policy context="default"><allow send_destination="*" eavesdrop="true"/><allow eavesdrop="true"/><allow own="*"/></policy></busconfig>
EOF
export XDG_DATA_HOME="$d/data" XDG_CONFIG_HOME="$d/config" XDG_CACHE_HOME="$d/cache" XDG_RUNTIME_DIR="$d/runtime" GSETTINGS_SCHEMA_DIR="$d/root/usr/share/glib-2.0/schemas" GSETTINGS_BACKEND=keyfile GIO_USE_VFS=local GTK_USE_PORTAL=0 GTK_A11Y=none ADW_DISABLE_PORTAL=1 GDK_DEBUG=no-portals LANG=C.UTF-8 SPEECHD_ADDRESS="unix_socket:$d/no-speech.sock" SPEECHD_CMD=/bin/true
xvfb-run -a dbus-run-session --config-file="$d/bus.conf" -- timeout 25s gjs-console -m "$d/launch.js" "$d/long.epub" > "$d/app.log" 2>&1 || { cat "$d/app.log"; exit 1; }
grep "HYPHEN_" "$d/app.log"; grep -q "HYPHEN_COMPLETE" "$d/app.log"


python3 - "$d/app.log" "$expect" <<'PYASSERT'
from pathlib import Path
import json,sys
rows=[json.loads(line.split('HYPHEN_RESULT ',1)[1]) for line in Path(sys.argv[1]).read_text().splitlines() if 'HYPHEN_RESULT ' in line]
assert [r['enabled'] for r in rows]==[True,False,True]
mode=sys.argv[2]
for r in rows:
 on=r['enabled']
 for lang in ['en','de']:
  p=r[lang+'-p'];d=r[lang+'-div']
  assert p['hyphens']==('auto' if on else 'none')
  assert (p['lines']>1)==on,(lang,p,on)
  if mode=='candidate':
   assert d['hyphens']==p['hyphens'] and d['lines']==p['lines'] and abs(d['width']-p['width'])<.5,(lang,d,p)
  else:
   assert d['hyphens']=='manual' and d['lines']==1,(lang,d)
 for key in ['heading','code','header']:
  assert r[key]['hyphens']=='manual' and r[key]['lines']==1,(key,r[key])
 for key in ['explicit','explicit-div']:
  assert r[key]['hyphens']=='none' and r[key]['lines']==1,(key,r[key])
 assert r['und']['lines']==1,'unknown language unexpectedly auto-hyphenated'
 if mode=='candidate':
  assert r['el-div']['hyphens']==r['el-p']['hyphens'] and r['el-div']['lines']==r['el-p']['lines'],r
print('PASS: actual English/German line breaks, Greek parity, publisher opt-outs, unknown language, headings/code, on/off/on')
PYASSERT
