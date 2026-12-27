#!/usr/bin/env bash
set -euo pipefail
[[ $# == 1 && -f $1 ]] || { echo "Usage: $0 package.deb" >&2; exit 2; }
pkg=$(realpath "$1"); here=$(cd -- "$(dirname -- "$0")" && pwd); repo=$(cd "$here/../.." && pwd)
d=$(mktemp -d); trap 'echo "Evidence: $d"' EXIT
cp -a "$repo/src" "$d/src"; dpkg-deb -x "$pkg" "$d/root"
app=com.github.johnfactotum.Foliate
glib-compile-schemas "$d/root/usr/share/glib-2.0/schemas"
sed "s@'/usr/share'@'$d/root/usr/share'@g" "$d/root/usr/bin/foliate" > "$d/launch.js"
python3 "$here/../noble-pagination/fixture.py" "$d/long.epub"
python3 "$here/fixture.py" "$d/long.epub" "$d/rtl.epub"
python3 - "$d/src/reader/reader.js" "$here/probe.js" <<'PY'
from pathlib import Path
import sys
p=Path(sys.argv[1]);s=p.read_text();n="        emit({ type: 'book-ready', book, reader })";assert s.count(n)==1
p.write_text(s.replace(n,n+'\n'+Path(sys.argv[2]).read_text()))
PY
glib-compile-resources --sourcedir="$d/src" --target="$d/root/usr/share/$app/$app.gresource" "$d/src/gresource.xml"
for book in rtl long; do
 profile="$d/$book-profile"; mkdir -p "$profile"/{home,data,config,cache,runtime}; chmod 700 "$profile/runtime"
 cat > "$profile/bus.conf" <<EOF
<!DOCTYPE busconfig PUBLIC "-//freedesktop//DTD D-Bus Bus Configuration 1.0//EN" "http://www.freedesktop.org/standards/dbus/1.0/busconfig.dtd">
<busconfig><type>session</type><listen>unix:tmpdir=$profile/runtime</listen><auth>EXTERNAL</auth><policy context="default"><allow send_destination="*" eavesdrop="true"/><allow eavesdrop="true"/><allow own="*"/></policy></busconfig>
EOF
 export d profile book app
 xvfb-run -a -s '-screen 0 1920x1080x24 -dpi 120' dbus-run-session --config-file="$profile/bus.conf" -- bash -c '
 set -eu
 export HOME="$profile/home" XDG_DATA_HOME="$profile/data" XDG_CONFIG_HOME="$profile/config" XDG_CACHE_HOME="$profile/cache" XDG_RUNTIME_DIR="$profile/runtime" GSETTINGS_SCHEMA_DIR="$d/root/usr/share/glib-2.0/schemas" GSETTINGS_BACKEND=keyfile GIO_USE_VFS=local GTK_USE_PORTAL=0 GTK_A11Y=none ADW_DISABLE_PORTAL=1 GDK_DEBUG=no-portals LANG=C.UTF-8 SPEECHD_ADDRESS="unix_socket:$profile/no-speech.sock" SPEECHD_CMD=/bin/true
 gsettings set "$app.window" default-width 1900
 gsettings set "$app.window" default-height 1040
 gsettings set "$app.viewer.view" max-column-count 2
 gsettings set "$app.viewer.view" max-inline-size 600
 gsettings set "$app.viewer.view" animated false
 gjs-console -m "$d/launch.js" "$d/$book.epub" > "$profile/app.log" 2>&1 &
 pid=$!; trap "kill $pid 2>/dev/null || true" EXIT
 for i in $(seq 1 80); do
  grep -q MARGINAL_COMPLETE "$profile/app.log" && break
  grep -q MARGINAL_FAILED "$profile/app.log" && { cat "$profile/app.log"; exit 1; }
  sleep .5
 done
 grep -q MARGINAL_COMPLETE "$profile/app.log" || { cat "$profile/app.log"; exit 1; }
 '
done
python3 - "$d" <<'PY'
import json,re,sys
from pathlib import Path
d=Path(sys.argv[1])
for book,dir_ in [('rtl','rtl'),('long','ltr')]:
    rows=[json.loads(line.split('MARGINAL_METRIC ',1)[1]) for line in (d/f'{book}-profile/app.log').read_text().splitlines() if 'MARGINAL_METRIC ' in line]
    assert len(rows)==8
    for m in rows:
        assert m['dir']==dir_
        expected=1 if m['label']=='one' else 2
        for items in (m['head'],m['foot']):
            assert len(items)==expected and all(x['direction']==dir_ and x['w']>0 for x in items)
            if expected==2:
                assert (items[0]['x']>items[1]['x'])==(dir_=='rtl')
        if expected==2:
            numbers=[int(re.search(r'\d+',x['text']).group()) for x in m['foot']]
            assert numbers[0]<numbers[1],numbers
        if expected==2 and m['page']>1:
            assert m['head'][0]['text']=='Foliate Pagination Regression' and m['head'][1]['text']=='ALPHA CHAPTER',m
    print('PASS:',dir_,len(rows),'marginal geometry checkpoints')
PY
