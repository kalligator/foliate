#!/usr/bin/env bash
# Real package and isolated library profiles. Do not fetch catalog content.
set -euo pipefail
[[ $# == 1 && -f $1 ]] || { echo "Usage: $0 /path/to/foliate.deb" >&2; exit 2; }
pkg=$(realpath "$1"); here=$(cd -- "$(dirname -- "$0")" && pwd); repo=$(cd "$here/../.." && pwd)
d=$(mktemp -d); trap 'rc=$?; if (( rc == 0 )); then rm -rf -- "$d"; else echo "Evidence: $d"; fi' EXIT
cp -a "$repo/src" "$d/src"; dpkg-deb -x "$pkg" "$d/root"; glib-compile-schemas "$d/root/usr/share/glib-2.0/schemas"
app=com.github.johnfactotum.Foliate; desktop="$d/root/usr/share/applications/$app.desktop"
desktop-file-validate "$desktop"
cat > "$d/keywords.js" <<'JS'
import Gio from 'gi://Gio'
import { programArgs } from 'system'
const entry = Gio.DesktopAppInfo.new_from_filename(programArgs[0])
for (const term of ['comics', 'mobi', 'pdf', 'opds', 'catalogs']) {
    if (!entry.get_keywords().includes(term)) throw Error('missing desktop keyword: '+term)
}
print('PASS: desktop discovery keywords')
JS
LANGUAGE= LC_ALL=C LANG=C gjs-console -m "$d/keywords.js" "$desktop"
sed "s@'/usr/share'@'$d/root/usr/share'@g" "$d/root/usr/bin/foliate" > "$d/launch.js"
python3 - "$d/src/library.js" <<'PY'
from pathlib import Path
import sys
p=Path(sys.argv[1]);s=p.read_text();n='        this._sidebar_list_box.select_row(this._sidebar_list_box.get_row_at_index(0))';assert s.count(n)==1
s=s.replace(n,n+'''\n        const catalogs = []
        for (let i = 0; ; i++) {
            const row = this._sidebar_list_box.get_row_at_index(i)
            if (!row) break
            if (row.child.item.type === 'catalog') catalogs.push([row.child.item.label, row.child.item.value])
        }
        console.log('CATALOG_ROWS '+JSON.stringify(catalogs))
''');p.write_text(s)
PY
glib-compile-resources --sourcedir="$d/src" --target="$d/root/usr/share/$app/$app.gresource" "$d/src/gresource.xml"
for profile in default custom; do
 p="$d/$profile"; mkdir -p "$p"/{data,config,cache,runtime}; chmod 700 "$p/runtime"
 if [[ $profile == custom ]]; then mkdir -p "$p/data/$app/catalogs"; printf '%s\n' '{"catalogs":[{"title":"Local fixture catalog","uri":"https://example.invalid/opds"}]}' > "$p/data/$app/catalogs/catalogs.json"; cp "$p/data/$app/catalogs/catalogs.json" "$p/reference.json"; fi
 cat > "$p/bus.conf" <<EOF
<!DOCTYPE busconfig PUBLIC "-//freedesktop//DTD D-Bus Bus Configuration 1.0//EN" "http://www.freedesktop.org/standards/dbus/1.0/busconfig.dtd">
<busconfig><type>session</type><listen>unix:tmpdir=$p/runtime</listen><auth>EXTERNAL</auth><policy context="default"><allow send_destination="*" eavesdrop="true"/><allow eavesdrop="true"/><allow own="*"/></policy></busconfig>
EOF
 export XDG_DATA_HOME="$p/data" XDG_CONFIG_HOME="$p/config" XDG_CACHE_HOME="$p/cache" XDG_RUNTIME_DIR="$p/runtime" GSETTINGS_SCHEMA_DIR="$d/root/usr/share/glib-2.0/schemas" GSETTINGS_BACKEND=keyfile GIO_USE_VFS=local GTK_USE_PORTAL=0 GTK_A11Y=none ADW_DISABLE_PORTAL=1 GDK_DEBUG=no-portals LANG=C.UTF-8
 export d p
 xvfb-run -a dbus-run-session --config-file="$p/bus.conf" -- bash -c 'gjs-console -m "$d/launch.js" > "$p/app.log" 2>&1 & pid=$!; trap "kill $pid 2>/dev/null || true" EXIT; for i in {1..50}; do grep -q CATALOG_ROWS "$p/app.log" && break; sleep .2; done; grep CATALOG_ROWS "$p/app.log"; kill "$pid"; wait "$pid" || true'
 if [[ $profile == custom ]]; then cmp "$p/reference.json" "$p/data/$app/catalogs/catalogs.json"; fi
done
python3 - "$d" <<'PY'
from pathlib import Path
import json,sys
p=Path(sys.argv[1]); rows=lambda name:json.loads(next(x.split('CATALOG_ROWS ',1)[1] for x in (p/name/'app.log').read_text().splitlines() if 'CATALOG_ROWS ' in x))
a=rows('default');b=rows('custom');assert ['Fireside Folio','https://firesidefolio.com/opds/catalog/v2'] in a,a;assert len(a)==7,a;assert b==[['Local fixture catalog','https://example.invalid/opds']],b;print('PASS: new default catalog appears; existing custom-only list preserved byte for byte')
PY
