#!/usr/bin/env bash
set -euo pipefail
[[ $# -ge 1 && -f $1 ]] || { echo "Usage: $0 package.deb [baseline|candidate]" >&2; exit 2; }
pkg=$(realpath "$1"); mode=${2:-candidate}; h=$(cd "$(dirname "$0")" && pwd); repo=$(cd "$h/../.." && pwd); d=$(mktemp -d); sp=''
trap 'rc=$?; [[ -z $sp ]] || kill "$sp" 2>/dev/null || true; echo "Evidence: $d"; exit "$rc"' EXIT
cp -a "$repo/src" "$d/src"; dpkg-deb -x "$pkg" "$d/root"; app=com.github.johnfactotum.Foliate; glib-compile-schemas "$d/root/usr/share/glib-2.0/schemas"
sed "s@'/usr/share'@'$d/root/usr/share'@g" "$d/root/usr/bin/foliate" > "$d/launch.js"
/usr/bin/python3 - "$d/src/library.js" "$h/probe.js" <<'PY'
from pathlib import Path
import sys
p=Path(sys.argv[1]);s=p.read_text();n='''        this.insert_action_group('library', this._books_view.actionGroup)''';assert s.count(n)==1;s=s.replace(n,n+'\n'+Path(sys.argv[2]).read_text());p.write_text(s)
PY
glib-compile-resources --sourcedir="$d/src" --target="$d/root/usr/share/$app/$app.gresource" "$d/src/gresource.xml"
mkdir -p "$d"/{home,data,config,cache,runtime}; chmod 700 "$d/runtime"
cat > "$d/bus.conf" <<EOF
<!DOCTYPE busconfig PUBLIC "-//freedesktop//DTD D-Bus Bus Configuration 1.0//EN" "http://www.freedesktop.org/standards/dbus/1.0/busconfig.dtd">
<busconfig><type>session</type><listen>unix:tmpdir=$d/runtime</listen><auth>EXTERNAL</auth><policy context="default"><allow send_destination="*" eavesdrop="true"/><allow eavesdrop="true"/><allow own="*"/></policy></busconfig>
EOF
mkdir -p "$d/data/$app/library"
/usr/bin/python3 - "$d/data/$app" <<'PYFIXTURE'
import pathlib,json,sys
p=pathlib.Path(sys.argv[1]);
for ident,title in [('synthetic-alpha','Alpha library test'),('synthetic-bravo','Bravo library test')]:
 (p/(ident+'.json')).write_text(json.dumps({'metadata':{'identifier':ident,'title':title}}))
PYFIXTURE
export HOME="$d/home" XDG_DATA_HOME="$d/data" XDG_CONFIG_HOME="$d/config" XDG_CACHE_HOME="$d/cache" XDG_RUNTIME_DIR="$d/runtime" GSETTINGS_SCHEMA_DIR="$d/root/usr/share/glib-2.0/schemas" GSETTINGS_BACKEND=keyfile GIO_USE_VFS=local GTK_USE_PORTAL=0 GTK_A11Y=none ADW_DISABLE_PORTAL=1 GDK_DEBUG=no-portals LANG=C.UTF-8 SPEECHD_ADDRESS="unix_socket:$d/no-speech.sock" SPEECHD_CMD=/bin/true LIBRARY_SEARCH_FIXTURE=1
xvfb-run -a dbus-run-session --config-file="$d/bus.conf" -- timeout 60s gjs-console -m "$d/launch.js" > "$d/app.log" 2>&1 || { tail -40 "$d/app.log"; exit 1; }
grep 'LIBRARY_SEARCH' "$d/app.log"
/usr/bin/python3 - "$d/app.log" <<'PYASSERT'
import json,sys
lines=open(sys.argv[1]).read().splitlines();checks=json.loads(next(l.split('LIBRARY_SEARCH_COMPLETE ',1)[1] for l in lines if 'LIBRARY_SEARCH_COMPLETE ' in l)); assert all(checks.values()),checks
print('PASS: native library Ctrl+F, direct typing, filter, refocus, Escape, sidebar and shortcut help; catalog unaffected')
PYASSERT
