#!/usr/bin/env bash
# Real packaged app/import WebKit. All books and records are synthetic.
set -euo pipefail
[[ $# -ge 1 && -f $1 ]] || { echo "Usage: $0 package.deb [baseline|candidate]" >&2; exit 2; }
pkg=$(realpath "$1"); mode=${2:-candidate}; here=$(cd -- "$(dirname -- "$0")" && pwd); repo=$(cd "$here/../.." && pwd)
d=$(mktemp -d); trap 'rc=$?; echo "Evidence: $d"; exit "$rc"' EXIT
cp -a "$repo/src" "$d/src"; dpkg-deb -x "$pkg" "$d/root"; app=com.github.johnfactotum.Foliate; glib-compile-schemas "$d/root/usr/share/glib-2.0/schemas"
sed "s@'/usr/share'@'$d/root/usr/share'@g" "$d/root/usr/bin/foliate" > "$d/launch.js"
mkdir -p "$d"/{home,data,config,cache,runtime}; chmod 700 "$d/runtime"
mkdir -p "$d/data/$app/library"
/usr/bin/python3 "$here/fixture.py" "$d" "$app"
/usr/bin/python3 - "$d/src/app.js" "$here/probe.js" <<'PY'
from pathlib import Path
import sys
p=Path(sys.argv[1]);s=p.read_text();n='    connectActivate(application) {';assert s.count(n)==1
s=s.replace(n,n+'\n'+Path(sys.argv[2]).read_text()+'\n');p.write_text(s)
PY
glib-compile-resources --sourcedir="$d/src" --target="$d/root/usr/share/$app/$app.gresource" "$d/src/gresource.xml"
cat > "$d/bus.conf" <<EOF
<!DOCTYPE busconfig PUBLIC "-//freedesktop//DTD D-Bus Bus Configuration 1.0//EN" "http://www.freedesktop.org/standards/dbus/1.0/busconfig.dtd">
<busconfig><type>session</type><listen>unix:tmpdir=$d/runtime</listen><auth>EXTERNAL</auth><policy context="default"><allow send_destination="*" eavesdrop="true"/><allow eavesdrop="true"/><allow own="*"/></policy></busconfig>
EOF
export HOME="$d/home" XDG_DATA_HOME="$d/data" XDG_CONFIG_HOME="$d/config" XDG_CACHE_HOME="$d/cache" XDG_RUNTIME_DIR="$d/runtime" GSETTINGS_SCHEMA_DIR="$d/root/usr/share/glib-2.0/schemas" GSETTINGS_BACKEND=keyfile GIO_USE_VFS=local GTK_USE_PORTAL=0 GTK_A11Y=none ADW_DISABLE_PORTAL=1 GDK_DEBUG=no-portals LANG=C.UTF-8 SPEECHD_ADDRESS="unix_socket:$d/no-speech.sock" SPEECHD_CMD=/bin/true IDENTITY_FIXTURE="$d" IDENTITY_MODE="$mode"
xvfb-run -a dbus-run-session --config-file="$d/bus.conf" -- timeout 60s gjs-console -m "$d/launch.js" > "$d/app.log" 2>&1 || { tail -30 "$d/app.log"; exit 1; }
grep 'IDENTITY_' "$d/app.log"
/usr/bin/python3 "$here/check.py" "$d" "$app" "$mode"
if [[ $mode == candidate ]]; then
 /usr/bin/python3 - "$d/src/library.js" "$d/src/book-viewer.js" "$d/src/app.js" "$here" <<'PY'
from pathlib import Path
import sys
h=Path(sys.argv[4])
l=Path(sys.argv[1]);s=l.read_text();n='export const getBookList = () => gotBooks ? getBooks() : null';assert s.count(n)==1;l.write_text(s.replace(n,n+'\nexport const identityTestBooks = getBooks'))
b=Path(sys.argv[2]);s=b.read_text();n='            this.#data.storage.saveNow()';assert s.count(n)==1;b.write_text(s.replace(n,n+'\n'+(h/'reader-probe.js').read_text()))
a=Path(sys.argv[3]);s=a.read_text();n="        if (GLib.getenv('IDENTITY_FIXTURE')) {";assert s.count(n)==1;a.write_text(s.replace(n,(h/'reopen-probe.js').read_text()+n))
PY
 glib-compile-resources --sourcedir="$d/src" --target="$d/root/usr/share/$app/$app.gresource" "$d/src/gresource.xml"
 IDENTITY_REOPEN=1 xvfb-run -a dbus-run-session --config-file="$d/bus.conf" -- timeout 60s gjs-console -m "$d/launch.js" > "$d/reopen.log" 2>&1 || { tail -30 "$d/reopen.log"; exit 1; }
 grep 'IDENTITY_LIBRARY_PASS' "$d/reopen.log"
 grep 'IDENTITY_REAL_READER' "$d/reopen.log"
 /usr/bin/python3 - "$d" "$app" <<'PY'
from pathlib import Path
import json,sys
p=Path(sys.argv[1]);rec=json.loads(next(l.split('IDENTITY_REAL_READER ',1)[1] for l in (p/'reopen.log').read_text().splitlines() if 'IDENTITY_REAL_READER ' in l)); assert rec['title']=='Bravo' and rec['source']=='test-shared' and rec['key'].startswith('foliate:sha256:')
assert len(list((p/'data'/sys.argv[2]).glob('*.json')))==7
assert 'IDENTITY_SWITCH_PASS' in (p/'reopen.log').read_text()
print('PASS: restart, distinct library mapping, wrong-file refusal, genuine reader selects collision key')
PY
fi
