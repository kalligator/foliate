#!/usr/bin/env bash
set -euo pipefail
[[ $# == 1 && -f $1 ]] || { echo "Usage: $0 PACKAGE.deb" >&2; exit 2; }
package=$(realpath "$1"); here=$(cd -- "$(dirname -- "$0")" && pwd); repo=$(cd "$here/../.." && pwd); d=$(mktemp -d)
trap 'rc=$?; if (( rc == 0 )); then rm -rf -- "$d"; else echo "Evidence: $d"; fi' EXIT
export D="$d" HERE="$here"
dpkg-deb -x "$package" "$d/root"; glib-compile-schemas "$d/root/usr/share/glib-2.0/schemas"
app=com.github.johnfactotum.Foliate; resource="$d/root/usr/share/$app/$app.gresource"
sed "s@'/usr/share'@'$d/root/usr/share'@g" "$d/root/usr/bin/foliate" > "$d/launch.js"
export RESOURCE="$resource"
python3 - <<'PY'
import os,subprocess,xml.etree.ElementTree as ET
from pathlib import Path
d=Path(os.environ['D']); root=d/'src'; root.mkdir(); res=Path(os.environ['RESOURCE']); xml=ET.Element('gresources');g=ET.SubElement(xml,'gresource',prefix='/'); files=subprocess.check_output(['gresource','list',str(res)],text=True).splitlines()
for name in files:
    rel=name.lstrip('/');p=root/rel;p.parent.mkdir(parents=True,exist_ok=True);p.write_bytes(subprocess.check_output(['gresource','extract',str(res),name]));ET.SubElement(g,'file',compressed='true').text=rel
p=root/'com/github/johnfactotum/Foliate/book-viewer.js';s=p.read_text();mark='        else await this._view.next()\n    }\n    #onRelocate';assert s.count(mark)==1;p.write_text(s.replace(mark,'        else await this._view.next()\n'+(Path(os.environ['HERE'])/'probe.js').read_text()+'    }\n    #onRelocate'))
ET.ElementTree(xml).write(d/'resource.xml',encoding='utf-8',xml_declaration=True);subprocess.run(['glib-compile-resources','--sourcedir='+str(root),'--target='+str(res),str(d/'resource.xml')],check=True)
PY
python3 "$repo/tests/noble-pagination/fixture.py" "$d/first.epub"
mkdir -p "$d"/{data,config,cache,runtime}; chmod 700 "$d/runtime"
cat > "$d/bus.conf" <<BUS
<!DOCTYPE busconfig PUBLIC "-//freedesktop//DTD D-Bus Bus Configuration 1.0//EN" "http://www.freedesktop.org/standards/dbus/1.0/busconfig.dtd">
<busconfig><type>session</type><listen>unix:tmpdir=$d/runtime</listen><auth>EXTERNAL</auth><policy context="default"><allow send_destination="*" eavesdrop="true"/><allow eavesdrop="true"/><allow own="*"/></policy></busconfig>
BUS
export XDG_DATA_HOME="$d/data" XDG_CONFIG_HOME="$d/config" XDG_CACHE_HOME="$d/cache" XDG_RUNTIME_DIR="$d/runtime" GSETTINGS_SCHEMA_DIR="$d/root/usr/share/glib-2.0/schemas" GSETTINGS_BACKEND=keyfile GIO_USE_VFS=local GTK_USE_PORTAL=0 GTK_A11Y=none NO_AT_BRIDGE=1 ADW_DISABLE_PORTAL=1 GDK_DEBUG=no-portals LANG=C.UTF-8 SPEECHD_ADDRESS="unix_socket:$d/no-speech.sock" SPEECHD_CMD=/bin/true
unset GTK_THEME GTK_MODULES
export NO_AT_BRIDGE=1 SPACE_TEST_MODE="${SPACE_TEST_MODE:-candidate}" SPEECHD_ADDRESS="unix_socket:$d/speech.sock"
python3 "$repo/tests/noble-marker/ssip.py" "$d/speech.sock" > "$d/mock.log" 2>&1 & mock=$!
trap 'rc=$?; kill "$mock" 2>/dev/null || true; if (( rc == 0 )); then rm -rf -- "$d"; else echo "Evidence: $d"; fi' EXIT
for i in {1..20}; do [[ -S "$d/speech.sock" ]] && break; sleep .1; done
xvfb-run -a -s '-screen 0 1920x1080x24' dbus-run-session --config-file="$d/bus.conf" -- timeout 45s gjs-console -m "$d/launch.js" "$d/first.epub" > "$d/app.log" 2>&1 || { cat "$d/app.log" "$d/mock.log"; exit 1; }
grep NARRATION_SPACE "$d/app.log"
if [[ "$SPACE_TEST_MODE" == baseline ]]; then
    grep -q 'NARRATION_SPACE_BASELINE {"exited":true' "$d/app.log"
else
    grep -q 'NARRATION_SPACE_COMPLETE' "$d/app.log"
    grep -q '^BEGIN 1' "$d/mock.log"
    [[ $(gsettings get com.github.johnfactotum.Foliate.narration space-playback) == true ]]
    echo 'NARRATION_SPACE_PASS persisted in separate process'
fi
