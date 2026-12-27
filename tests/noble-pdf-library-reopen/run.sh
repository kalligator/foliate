#!/usr/bin/env bash
set -euo pipefail
[[ $# == 1 && -f $1 ]] || { echo "Usage: $0 package.deb" >&2; exit 2; }
pkg=$(realpath "$1"); here=$(cd "$(dirname "$0")" && pwd); repo=$(cd "$here/../.." && pwd); d=$(mktemp -d); trap 'echo "Evidence: $d"' EXIT
cp -a "$repo/src" "$d/src"; dpkg-deb -x "$pkg" "$d/root"; app=com.github.johnfactotum.Foliate; glib-compile-schemas "$d/root/usr/share/glib-2.0/schemas"
sed "s@'/usr/share'@'$d/root/usr/share'@g" "$d/root/usr/bin/foliate" > "$d/launch.js"
mkdir -p "$d"/{home,data,config,cache,runtime}; chmod 700 "$d/runtime"; mkdir -p "$d/home/Books/Separate folder Ελληνικά"
book="$d/home/Books/Separate folder Ελληνικά/Synthetic local PDF.pdf"; /usr/bin/python3 "$repo/tests/noble-fixed-speech/fixture.py" "$book"
/usr/bin/python3 - "$d/src/library.js" "$here/library-probe.js" <<'PY'
from pathlib import Path
import sys
p=Path(sys.argv[1]);s=p.read_text();n='        books.loadMore(10)';assert s.count(n)==1;p.write_text(s.replace(n,n+'\n'+Path(sys.argv[2]).read_text()))
PY
/usr/bin/python3 "$repo/tests/noble-scroll-history/instrument.py" "$d/src/book-viewer.js" "$here/reader-probe.js"
glib-compile-resources --sourcedir="$d/src" --target="$d/root/usr/share/$app/$app.gresource" "$d/src/gresource.xml"
cat > "$d/bus.conf" <<EOF
<!DOCTYPE busconfig PUBLIC "-//freedesktop//DTD D-Bus Bus Configuration 1.0//EN" "http://www.freedesktop.org/standards/dbus/1.0/busconfig.dtd">
<busconfig><type>session</type><listen>unix:tmpdir=$d/runtime</listen><auth>EXTERNAL</auth><policy context="default"><allow send_destination="*" eavesdrop="true"/><allow eavesdrop="true"/><allow own="*"/></policy></busconfig>
EOF
export HOME="$d/home" XDG_DATA_HOME="$d/data" XDG_CONFIG_HOME="$d/config" XDG_CACHE_HOME="$d/cache" XDG_RUNTIME_DIR="$d/runtime" GSETTINGS_SCHEMA_DIR="$d/root/usr/share/glib-2.0/schemas" GSETTINGS_BACKEND=keyfile GIO_USE_VFS=local GTK_USE_PORTAL=0 GTK_A11Y=none ADW_DISABLE_PORTAL=1 GDK_DEBUG=no-portals LANG=C.UTF-8 SPEECHD_ADDRESS="unix_socket:$d/no-speech.sock" SPEECHD_CMD=/bin/true PDF_REOPEN_EXPECTED="$book"
for stage in initial reopen; do
 export PDF_REOPEN_STAGE="$stage"
 args=(); [[ "$stage" != initial ]] || args=("$book")
 xvfb-run -a dbus-run-session --config-file="$d/bus.conf" -- timeout 60s gjs-console -m "$d/launch.js" "${args[@]}" > "$d/$stage.log" 2>&1 || { tail -35 "$d/$stage.log"; exit 1; }
 grep 'PDF_REOPEN_REAL_READER' "$d/$stage.log"; ! grep -q 'PDF_REOPEN_FAILED' "$d/$stage.log"
 cp "$d/data/$app/library/uri-store.json" "$d/$stage.uri.json"
done
grep PDF_REOPEN_LIBRARY "$d/reopen.log"
/usr/bin/python3 - "$d" <<'PY'
from pathlib import Path
import json,sys
p=Path(sys.argv[1]);a,b=[json.loads(next(x.split('PDF_REOPEN_REAL_READER ',1)[1] for x in (p/(s+'.log')).read_text().splitlines() if 'PDF_REOPEN_REAL_READER ' in x)) for s in ('initial','reopen')];assert a['key']==b['key'] and a['file']==b['file'] and a['page']==b['page']==2
print('PASS: actual native PDF opened through saved library activation after clean restart, same identifier, URI and page 3.')
PY
