#!/usr/bin/env bash
set -euo pipefail
[[ $# == 3 && -f $1 && $2 =~ ^(baseline|candidate)$ && $3 =~ ^(missing|ghost)$ ]] || { echo "Usage: $0 package.deb baseline|candidate missing|ghost" >&2; exit 2; }
pkg=$(realpath "$1");expect=$2;here=$(cd -- "$(dirname -- "$0")"&&pwd);repo=$(cd "$here/../.."&&pwd);variant=$3
d=$(mktemp -d /tmp/foliate-overlay-detection-package.XXXXXX);mock=''
trap '[[ -z $mock ]]||kill "$mock" 2>/dev/null||true; echo "Evidence: $d"' EXIT
mkdir -p "$d"/{src,data,config,cache,runtime};chmod 700 "$d/runtime"
dpkg-deb -x "$pkg" "$d/root";glib-compile-schemas "$d/root/usr/share/glib-2.0/schemas"
python3 - "$d" <<'PY2'
from pathlib import Path
import subprocess,sys,xml.etree.ElementTree as ET
p=Path(sys.argv[1]);app='com.github.johnfactotum.Foliate';prefix='/'+app.replace('.','/');r=p/'root/usr/share'/app/(app+'.gresource');tree=ET.Element('gresources');g=ET.SubElement(tree,'gresource',prefix=prefix)
for n in subprocess.check_output(['gresource','list',str(r)],text=True).splitlines():
 rel=n[len(prefix)+1:];dest=p/'src'/rel;dest.parent.mkdir(parents=True,exist_ok=True);dest.write_bytes(subprocess.check_output(['gresource','extract',str(r),n]));ET.SubElement(g,'file').text=rel
ET.ElementTree(tree).write(p/'src/gresource.xml',encoding='utf-8',xml_declaration=True)
PY2
sed "s@'/usr/share'@'$d/root/usr/share'@g" "$d/root/usr/bin/foliate" >"$d/launch.js"
python3 "$repo/tests/noble-media-selection/fixture.py" "$d/book.epub"
python3 "$here/variant.py" "$d/book.epub" "$variant"
python3 "$repo/tests/noble-media-selection/instrument.py" "$d/src" "$here/probe.js"
glib-compile-resources --sourcedir="$d/src" --target="$d/root/usr/share/com.github.johnfactotum.Foliate/com.github.johnfactotum.Foliate.gresource" "$d/src/gresource.xml"
cat >"$d/bus.conf" <<END
<!DOCTYPE busconfig PUBLIC "-//freedesktop//DTD D-Bus Bus Configuration 1.0//EN" "http://www.freedesktop.org/standards/dbus/1.0/busconfig.dtd">
<busconfig><type>session</type><listen>unix:tmpdir=$d/runtime</listen><auth>EXTERNAL</auth><policy context="default"><allow send_destination="*" eavesdrop="true"/><allow eavesdrop="true"/><allow own="*"/></policy></busconfig>
END
python3 "$repo/tests/noble-resume/ssip.py" "$d/speech.sock" initial >"$d/mock.log" 2>&1 & mock=$!
for i in {1..20};do [[ -S "$d/speech.sock" ]]&&break;sleep .1;done
export XDG_DATA_HOME="$d/data" XDG_CONFIG_HOME="$d/config" XDG_CACHE_HOME="$d/cache" XDG_RUNTIME_DIR="$d/runtime" GSETTINGS_SCHEMA_DIR="$d/root/usr/share/glib-2.0/schemas" GSETTINGS_BACKEND=keyfile GIO_USE_VFS=local GTK_USE_PORTAL=0 GTK_A11Y=none ADW_DISABLE_PORTAL=1 GDK_DEBUG=no-portals LANG=C.UTF-8 SPEECHD_ADDRESS="unix_socket:$d/speech.sock" SPEECHD_CMD=/bin/true OVERLAY_EXPECT="$expect" OVERLAY_VARIANT="$variant"
xvfb-run -a -s '-screen 0 1280x800x24' dbus-run-session --config-file="$d/bus.conf" -- timeout 25s gjs-console -m "$d/launch.js" "$d/book.epub" >"$d/app.log" 2>&1 || { tail -60 "$d/app.log";cat "$d/mock.log";exit 1; }
grep 'OVERLAY_' "$d/app.log"
grep -q OVERLAY_DETECTION_COMPLETE "$d/app.log"
if [[ $expect == candidate && $variant == missing ]];then
 ! grep -q '^UTTERANCE' "$d/mock.log"
else
 grep -q 'UTTERANCE.*BRAVO' "$d/mock.log"
fi
