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
p=Path(sys.argv[1]);s=p.read_text();n='''        this.insert_action_group('library', this._books_view.actionGroup)''';assert s.count(n)==1;s=s.replace(n,n+'\n'+Path(sys.argv[2]).read_text());n='''        const initFuncs = [''';assert s.count(n)==1;s=s.replace(n,'''        if (GLib.getenv('OPDS_FIXTURE_PORT')) webView.connect('authenticate', (_, request) => {
            if (request.get_host() !== '127.0.0.1' || request.is_retry()) {request.cancel();return true}
            request.authenticate(WebKit.Credential.new('fixture','fixture-only',WebKit.CredentialPersistence.NONE))
            return true
        })
'''+n);p.write_text(s)
PY
glib-compile-resources --sourcedir="$d/src" --target="$d/root/usr/share/$app/$app.gresource" "$d/src/gresource.xml"
mkdir -p "$d"/{data,config,cache,runtime}; chmod 700 "$d/runtime"
cat > "$d/bus.conf" <<EOF
<!DOCTYPE busconfig PUBLIC "-//freedesktop//DTD D-Bus Bus Configuration 1.0//EN" "http://www.freedesktop.org/standards/dbus/1.0/busconfig.dtd">
<busconfig><type>session</type><listen>unix:tmpdir=$d/runtime</listen><auth>EXTERNAL</auth><policy context="default"><allow send_destination="*" eavesdrop="true"/><allow eavesdrop="true"/><allow own="*"/></policy></busconfig>
EOF
/usr/bin/python3 "$h/server.py" > "$d/server.log" 2>&1 & sp=$!; for i in {1..30}; do test -s "$d/server.log" && break; sleep .1; done; port=$(head -1 "$d/server.log")
export XDG_DATA_HOME="$d/data" XDG_CONFIG_HOME="$d/config" XDG_CACHE_HOME="$d/cache" XDG_RUNTIME_DIR="$d/runtime" GSETTINGS_SCHEMA_DIR="$d/root/usr/share/glib-2.0/schemas" GSETTINGS_BACKEND=keyfile GIO_USE_VFS=local GTK_USE_PORTAL=0 GTK_A11Y=none ADW_DISABLE_PORTAL=1 GDK_DEBUG=no-portals LANG=C.UTF-8 SPEECHD_ADDRESS="unix_socket:$d/no-speech.sock" SPEECHD_CMD=/bin/true OPDS_FIXTURE_PORT="$port"
xvfb-run -a dbus-run-session --config-file="$d/bus.conf" -- timeout 60s gjs-console -m "$d/launch.js" > "$d/app.log" 2>&1 || { tail -40 "$d/app.log"; exit 1; }
grep 'OPDS_' "$d/app.log"; cat "$d/server.log"
/usr/bin/python3 - "$d/app.log" "$mode" <<'PY'
import sys,json
r=json.loads(next(l.split('OPDS_COMPLETE ',1)[1] for l in open(sys.argv[1]) if 'OPDS_COMPLETE ' in l));print(r)
if sys.argv[2]=='candidate':
 assert all(r.values()),r
 from pathlib import Path
 d=Path(sys.argv[1]).parent/'data'/'com.github.johnfactotum.Foliate'/'catalogs'/'catalogs.json'
 stored=json.loads(d.read_text())['catalogs']
 local=[x for x in stored if x['uri'].startswith('http://127.0.0.1:')]
 assert len(local)==3 and {x['title'] for x in local}=={'Public Synthetic Catalog','Private Synthetic Catalog','Whitespace Synthetic Catalog'},local
 print('PASS: three distinct local catalogs persisted; canceled request not saved')
PY
