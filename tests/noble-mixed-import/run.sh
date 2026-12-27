#!/usr/bin/env bash
# Real packaged app and physical GTK file-dialog multi-selection; synthetic assets only.
set -euo pipefail
[[ $# == 2 && -f $1 && $2 =~ ^(baseline|candidate)$ ]] || { echo "Usage: $0 package.deb baseline|candidate"; exit 2; }
pkg=$(realpath "$1"); mode=$2; here=$(cd "$(dirname "$0")" && pwd); repo=$(cd "$here/../.." && pwd); id=com.github.johnfactotum.Foliate; d=$(mktemp -d /tmp/foliate-native-mixed.XXXXXX); trap 'rc=$?; echo "Evidence: $d"; exit "$rc"' EXIT
mkdir -p "$d"/{home,data,config,cache,runtime,books,src}; chmod 700 "$d/runtime"; dpkg-deb -x "$pkg" "$d/root"; glib-compile-schemas "$d/root/usr/share/glib-2.0/schemas"; sed "s@'/usr/share'@'$d/root/usr/share'@g" "$d/root/usr/bin/foliate" > "$d/launch.js"
/usr/bin/python3 "$repo/tests/noble-typographic-search/fixture.py" "$d/books/Alpha.epub"
/usr/bin/python3 - "$d/books" <<'PY'
import zipfile,pathlib,sys
p=pathlib.Path(sys.argv[1])
with zipfile.ZipFile(p/'Alpha.epub') as a,zipfile.ZipFile(p/'Bravo.epub','w') as b:
 for i in a.infolist():
  x=a.read(i);x=x.replace(b'synthetic-typographic-search',b'synthetic-typographic-other').replace(b'Original Typography Fixture',b'Other Typography Fixture') if i.filename=='package.opf' else x;b.writestr(i,x)
PY
/usr/bin/python3 "$repo/tests/noble-fixed-speech/fixture.py" "$d/books/Gamma.pdf"
/usr/bin/python3 - "$d/books/Delta.pdf" <<'PY2'
import pathlib,sys
objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 640 400] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>']
stream='BT /F1 24 Tf 35 330 Td (Original titled cover) Tj ET\n';objects.extend([f'<< /Length {len(stream)} >>\nstream\n{stream}endstream','<< /Title (Publisher declared title) >>'])
data='%PDF-1.4\n';offsets=[]
for i,obj in enumerate(objects,1):offsets.append(len(data));data+=f'{i} 0 obj\n{obj}\nendobj\n'
xref=len(data);data+=f'xref\n0 {len(objects)+1}\n0000000000 65535 f \n'+''.join(f'{x:010d} 00000 n \n' for x in offsets)+f'trailer\n<< /Size {len(objects)+1} /Root 1 0 R /Info 6 0 R >>\nstartxref\n{xref}\n%%EOF\n'
pathlib.Path(sys.argv[1]).write_bytes(data.encode('ascii'))
PY2
# Extract exact packaged resources, then instrument ONLY the private chooser's
# initial folder and actual default Gtk.FileFilter results.
/usr/bin/python3 - "$d" "$id" <<'PY'
import pathlib,subprocess,sys,xml.etree.ElementTree as ET
p=pathlib.Path(sys.argv[1]);id=sys.argv[2];prefix='/'+id.replace('.','/');r=p/'root/usr/share'/id/(id+'.gresource');src=p/'src';tree=ET.Element('gresources');g=ET.SubElement(tree,'gresource',prefix=prefix)
for name in subprocess.check_output(['gresource','list',str(r)],text=True).splitlines():
 assert name.startswith(prefix+'/');rel=name[len(prefix)+1:];dest=src/rel;dest.parent.mkdir(parents=True,exist_ok=True);dest.write_bytes(subprocess.check_output(['gresource','extract',str(r),name]));ET.SubElement(g,'file').text=rel
xml=src/'gresource.xml';ET.ElementTree(tree).write(xml,encoding='utf-8',xml_declaration=True)
f=src/'app.js';s=f.read_text();n='    dialog.default_filter = ebooks';assert s.count(n)==1;f.write_text(s.replace(n,n+'''
    const testDir = GLib.getenv('MULTI_IMPORT_BOOKS')
    if (testDir) {
        dialog.initial_folder = Gio.File.new_for_path(testDir)
        for (const name of ['Alpha.epub','Bravo.epub','Gamma.pdf','Delta.pdf']) {
            const f=Gio.File.new_for_path(testDir+'/'+name)
            const info=f.query_info('standard::content-type,standard::name,standard::display-name',Gio.FileQueryInfoFlags.NONE,null)
            console.log('BOOK_FILTER '+JSON.stringify({name,type:info.get_content_type(),visible:ebooks.match(info)}))
        }
    }'''))
subprocess.run(['glib-compile-resources',f'--sourcedir={src}',f'--target={r}',str(xml)],check=True)
PY
cat > "$d/bus.conf" <<EOF
<!DOCTYPE busconfig PUBLIC "-//freedesktop//DTD D-Bus Bus Configuration 1.0//EN" "http://www.freedesktop.org/standards/dbus/1.0/busconfig.dtd">
<busconfig><type>session</type><listen>unix:tmpdir=$d/runtime</listen><auth>EXTERNAL</auth><policy context="default"><allow send_destination="*" eavesdrop="true"/><allow eavesdrop="true"/><allow own="*"/></policy></busconfig>
EOF
EXPECT=2; [[ $mode == baseline ]] || EXPECT=4
export HOME="$d/home" XDG_CONFIG_HOME="$d/config" XDG_DATA_HOME="$d/data" XDG_CACHE_HOME="$d/cache" XDG_RUNTIME_DIR="$d/runtime" GSETTINGS_SCHEMA_DIR="$d/root/usr/share/glib-2.0/schemas" GSETTINGS_BACKEND=keyfile GIO_USE_VFS=local GTK_USE_PORTAL=0 GTK_A11Y=none ADW_DISABLE_PORTAL=1 GDK_DEBUG=no-portals LANG=C.UTF-8 SPEECHD_ADDRESS="unix_socket:$d/no-speech.sock" SPEECHD_CMD=/bin/true MULTI_IMPORT_BOOKS="$d/books" d id EXPECT
xvfb-run -a -s '-screen 0 1200x900x24' dbus-run-session --config-file="$d/bus.conf" -- bash -c 'set -euo pipefail; gjs-console -m "$d/launch.js" > "$d/app.log" 2>&1 & app=$!; trap "kill $app 2>/dev/null || true" EXIT; for _ in {1..40}; do w=$(xdotool search --onlyvisible --name "^Foliate$" 2>/dev/null | tail -1 || true); [[ -n "$w" ]]&&break;sleep .15;done; test -n "$w"; xdotool windowfocus "$w" key ctrl+shift+o; for _ in {1..40}; do dlg=$(xdotool search --onlyvisible --name "^Pick Files$" 2>/dev/null | tail -1 || true); [[ -n "$dlg" ]]&&break;sleep .15;done; test -n "$dlg"; sleep .65; eval "$(xdotool getwindowgeometry --shell "$dlg")"; xdotool windowfocus "$dlg" mousemove --window "$dlg" 250 92 click 1 key ctrl+a; sleep .25; import -window root "$d/selected.png"; xdotool mousemove --window "$dlg" "$((WIDTH-44))" "$((HEIGHT-28))" click 1; for _ in {1..120};do n=$(find "$d/data/$id" -maxdepth 1 -name "*.json" 2>/dev/null | wc -l); [[ "$n" -ge "$EXPECT" ]]&&break;sleep .15;done; test "$n" -eq "$EXPECT"; sleep .8; import -window root "$d/imported.png"; xdotool search --onlyvisible --name ".*" getwindowname %@ > "$d/windows-after.txt"; test "$(grep -c "^Foliate$" "$d/windows-after.txt")" -eq 1; xdotool windowfocus "$w" key ctrl+q; for _ in {1..30}; do kill -0 "$app" 2>/dev/null||break;sleep .1;done; ! kill -0 "$app" 2>/dev/null; wait "$app"; trap - EXIT' || { tail -40 "$d/app.log"; exit 1; }
/usr/bin/python3 - "$d" "$EXPECT" <<'PY'
import json,pathlib,sys,urllib.parse
p=pathlib.Path(sys.argv[1]);n=int(sys.argv[2]); data=p/'data/com.github.johnfactotum.Foliate'; records=[json.loads(f.read_text()) for f in data.glob('*.json')];assert len(records)==n
filters={x['name']:x['visible'] for x in (json.loads(l.split('BOOK_FILTER ',1)[1]) for l in (p/'app.log').read_text().splitlines() if 'BOOK_FILTER ' in l)};assert filters=={'Alpha.epub':True,'Bravo.epub':True,'Gamma.pdf':n==4,'Delta.pdf':n==4},filters
assert {'Original Typography Fixture','Other Typography Fixture'}.issubset({x['metadata'].get('title') for x in records})
uris=dict(json.loads((data/'library/uri-store.json').read_text())['uris']); names={pathlib.Path(urllib.parse.unquote(urllib.parse.urlparse(x).path)).name for x in uris.values()};assert names==({'Alpha.epub','Bravo.epub','Gamma.pdf','Delta.pdf'} if n==4 else {'Alpha.epub','Bravo.epub'}),names
assert all(x.get('sourceFingerprint') for x in records)
if n==4:
 from PIL import Image,ImageChops
 titles={x['metadata'].get('title') for x in records};assert {'Gamma','Publisher declared title'}.issubset(titles),titles
 for key,uri in uris.items():
  if uri.lower().endswith('.pdf'):
   cover=p/'cache/com.github.johnfactotum.Foliate'/(urllib.parse.quote(key,safe='')+'.png');im=Image.open(cover).convert('RGB');assert im.width>0 and im.height>0;assert ImageChops.difference(im,Image.new('RGB',im.size,'white')).getbbox(),cover
 print('PASS: both PDF cover PNGs contain real ink; fallback filename and declared title retained')
print('PASS: native file chooser default filter',filters,'physical multi-selection,',n,'distinct stored library records, same single library window, graceful close')
PY
