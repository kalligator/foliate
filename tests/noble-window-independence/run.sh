#!/usr/bin/env bash
set -euo pipefail
[[ $# -ge 1 && -f $1 ]] || { echo "Usage: $0 package.deb [baseline|candidate]"; exit 2; }
pkg=$(realpath "$1"); mode=${2:-candidate}; here=$(cd -- "$(dirname -- "$0")" && pwd); repo=$(cd "$here/../.." && pwd)
d=$(mktemp -d); trap 'echo "Evidence: $d"' EXIT
cp -a "$repo/src" "$d/src"; dpkg-deb -x "$pkg" "$d/root"; app=com.github.johnfactotum.Foliate
glib-compile-schemas "$d/root/usr/share/glib-2.0/schemas"
sed "s@'/usr/share'@'$d/root/usr/share'@g" "$d/root/usr/bin/foliate" > "$d/launch.js"
/usr/bin/python3 "$repo/tests/noble-pagination/fixture.py" "$d/a.epub"
/usr/bin/python3 - "$d/a.epub" "$d/b.epub" <<'PY'
import sys,zipfile
with zipfile.ZipFile(sys.argv[1]) as a, zipfile.ZipFile(sys.argv[2],'w') as b:
 for i in a.infolist():
  x=a.read(i); b.writestr(i,x.replace(b'foliate-pagination',b'foliate-window-B').replace(b'Foliate Pagination Regression',b'Foliate Window B') if i.filename=='package.opf' else x)
PY
/usr/bin/python3 - "$d/src/app.js" "$here/probe.js" "$mode" <<'PY'
from pathlib import Path
import sys
p=Path(sys.argv[1]); s=p.read_text(); n='''            win.present()
        }
    }
    quit() {''';assert s.count(n)==1
s=s.replace(n,'''            win.present()
        }
'''+Path(sys.argv[2]).read_text()+'''    }
    quit() {''')
p.write_text(s)
PY
glib-compile-resources --sourcedir="$d/src" --target="$d/root/usr/share/$app/$app.gresource" "$d/src/gresource.xml"
mkdir -p "$d"/{home,data,config,cache,runtime}; chmod 700 "$d/runtime"
cat > "$d/bus.conf" <<EOT
<!DOCTYPE busconfig PUBLIC "-//freedesktop//DTD D-Bus Bus Configuration 1.0//EN" "http://www.freedesktop.org/standards/dbus/1.0/busconfig.dtd">
<busconfig><type>session</type><listen>unix:tmpdir=$d/runtime</listen><auth>EXTERNAL</auth><policy context="default"><allow send_destination="*" eavesdrop="true"/><allow receive_sender="*"/><allow own="*"/></policy></busconfig>
EOT
export HOME="$d/home" XDG_DATA_HOME="$d/data" XDG_CONFIG_HOME="$d/config" XDG_CACHE_HOME="$d/cache" XDG_RUNTIME_DIR="$d/runtime" GSETTINGS_SCHEMA_DIR="$d/root/usr/share/glib-2.0/schemas" GSETTINGS_BACKEND=keyfile GIO_USE_VFS=local GTK_USE_PORTAL=0 GTK_A11Y=none ADW_DISABLE_PORTAL=1 GDK_DEBUG=no-portals LANG=C.UTF-8 SPEECHD_ADDRESS="unix_socket:$d/no-speech.sock" SPEECHD_CMD=/bin/true FOLIATE_WINDOW_FIXTURE=1
xvfb-run -a -s '-screen 0 1920x1080x24 -dpi 96' dbus-run-session --config-file="$d/bus.conf" -- bash -c 'set -eu; gsettings set com.github.johnfactotum.Foliate.window default-width 820; gsettings set com.github.johnfactotum.Foliate.window default-height 640; timeout 35s gjs-console -m "$1/launch.js" "$1/a.epub" "$1/b.epub"' _ "$d" >"$d/app.log" 2>&1 || { cat "$d/app.log"; exit 1; }
grep 'WINDOW_SIZES' "$d/app.log"
/usr/bin/python3 - "$d" "$mode" <<'PYASSERT'
import json,sys,pathlib,configparser
p=pathlib.Path(sys.argv[1]); lines=(p/'app.log').read_text().splitlines(); checks=json.loads(next(l.split('WINDOW_SIZES_COMPLETE ',1)[1] for l in lines if 'WINDOW_SIZES_COMPLETE ' in l)); geometry=json.loads(next(l.split('WINDOW_SIZES ',1)[1] for l in lines if 'WINDOW_SIZES ' in l));
if sys.argv[2]=='candidate':
 assert all(checks.values()),checks
 assert geometry['afterA'][1]==geometry['start'][1],geometry
 assert geometry['afterB'][0]==geometry['afterA'][0],geometry
 assert geometry['afterA'][0]['w']>geometry['start'][0]['w'] and geometry['afterB'][1]['w']<geometry['afterA'][1]['w'],geometry
 c=configparser.ConfigParser();c.read(p/'config/glib-2.0/settings/keyfile');section=c['com/github/johnfactotum/Foliate/window']; assert section.getint('default-width')==710 and section.getint('default-height')==540
 print('PASS: independent actual allocated GTK sizes; saved last geometry on disk and new window inherits it')
else:
 assert not checks['bIndependent'] and not checks['aIndependent'],checks
 print('BASELINE: bidirectional resize coupling reproduced')
PYASSERT
