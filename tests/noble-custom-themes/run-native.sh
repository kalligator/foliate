#!/usr/bin/env bash
set -euo pipefail
[[ $# -ge 1 && $# -le 2 && -f $1 ]] || { echo "Usage: $0 PACKAGE.deb [review.gresource]" >&2; exit 2; }
package=$(realpath "$1"); review=${2:-}; here=$(cd -- "$(dirname -- "$0")" && pwd); repo=$(cd "$here/../.." && pwd); d=$(mktemp -d)
trap 'rc=$?; if (( rc == 0 )); then rm -rf -- "$d"; else echo "Evidence: $d"; fi' EXIT
export D="$d" HERE="$here"
dpkg-deb -x "$package" "$d/root"; glib-compile-schemas "$d/root/usr/share/glib-2.0/schemas"
app=com.github.johnfactotum.Foliate; resource="$d/root/usr/share/$app/$app.gresource"
if [[ -n "$review" ]]; then
    cp "$review" "$resource"
    # The independent review resource uses the same package API but enables
    # its review-only token bridge based on the process name.
    sed -e "s@'/usr/share'@'$d/root/usr/share'@g" -e 's/GLib.set_prgname(pkg.name)/GLib.set_prgname(pkg.name + ".ThemeReview")/' "$d/root/usr/bin/foliate" > "$d/launch.js"
else
    sed "s@'/usr/share'@'$d/root/usr/share'@g" "$d/root/usr/bin/foliate" > "$d/launch.js"
fi
export RESOURCE="$resource"
python3 - <<'PY'
import os,subprocess,xml.etree.ElementTree as ET
from pathlib import Path
d=Path(os.environ['D']); root=d/'src'; root.mkdir(); res=Path(os.environ['RESOURCE']); xml=ET.Element('gresources');g=ET.SubElement(xml,'gresource',prefix='/'); files=subprocess.check_output(['gresource','list',str(res)],text=True).splitlines()
for name in files:
    rel=name.lstrip('/');p=root/rel;p.parent.mkdir(parents=True,exist_ok=True);p.write_bytes(subprocess.check_output(['gresource','extract',str(res),name]));ET.SubElement(g,'file',compressed='true').text=rel
p=root/'com/github/johnfactotum/Foliate/book-viewer.js';s=p.read_text();mark='        else await this._view.next()\n    }\n    #onRelocate';assert s.count(mark)==1;p.write_text(s.replace(mark,'        else await this._view.next()\n'+(Path(os.environ['HERE'])/'native-probe.js').read_text()+'    }\n    #onRelocate'))
ET.ElementTree(xml).write(d/'resource.xml',encoding='utf-8',xml_declaration=True);subprocess.run(['glib-compile-resources','--sourcedir='+str(root),'--target='+str(res),str(d/'resource.xml')],check=True)
PY
python3 "$repo/tests/noble-pagination/fixture.py" "$d/first.epub"
python3 - "$d/first.epub" "$d/second.epub" <<'PY'
import sys,zipfile
with zipfile.ZipFile(sys.argv[1]) as a, zipfile.ZipFile(sys.argv[2],'w') as b:
    for i in a.infolist():
        data=a.read(i); b.writestr(i,data.replace(b'foliate-pagination',b'foliate-custom-theme-second') if i.filename=='package.opf' else data)
PY
mkdir -p "$d"/{data,config,cache,runtime}; chmod 700 "$d/runtime"
cat > "$d/bus.conf" <<BUS
<!DOCTYPE busconfig PUBLIC "-//freedesktop//DTD D-Bus Bus Configuration 1.0//EN" "http://www.freedesktop.org/standards/dbus/1.0/busconfig.dtd">
<busconfig><type>session</type><listen>unix:tmpdir=$d/runtime</listen><auth>EXTERNAL</auth><policy context="default"><allow send_destination="*" eavesdrop="true"/><allow eavesdrop="true"/><allow own="*"/></policy></busconfig>
BUS
export XDG_DATA_HOME="$d/data" XDG_CONFIG_HOME="$d/config" XDG_CACHE_HOME="$d/cache" XDG_RUNTIME_DIR="$d/runtime" GSETTINGS_SCHEMA_DIR="$d/root/usr/share/glib-2.0/schemas" GSETTINGS_BACKEND=keyfile GIO_USE_VFS=local GTK_USE_PORTAL=0 GTK_A11Y=none NO_AT_BRIDGE=1 ADW_DISABLE_PORTAL=1 GDK_DEBUG=no-portals LANG=C.UTF-8 SPEECHD_ADDRESS="unix_socket:$d/no-speech.sock" SPEECHD_CMD=/bin/true
for mode in select reopen; do
   book="$d/first.epub"; [[ $mode == select ]] || book="$d/second.epub"
   FOLIATE_CUSTOM_THEME_TEST="$mode" xvfb-run -a dbus-run-session --config-file="$d/bus.conf" -- timeout 40s gjs-console -m "$d/launch.js" "$book" > "$d/$mode.log" 2>&1 || { cat "$d/$mode.log"; exit 1; }
   grep "OLED_NATIVE_PASS $mode" "$d/$mode.log"
   if grep -F "webkit_settings_set_enable_hyperlink_auditing is deprecated" "$d/$mode.log"; then exit 1; fi
done
if [[ -n "$review" && -n ${FOLIATE_ELYX_TOKENS:-} ]]; then
    grep -q 'ELYX_PALETTE_REFRESH' "$d/select.log"
    ! grep -q 'ELYX_PALETTE_RETAINED' "$d/select.log"
fi
