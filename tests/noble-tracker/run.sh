#!/usr/bin/env bash
set -euo pipefail
[[ $# -ge 2 && -f $1 ]] || { echo "Usage: $0 package.deb repo [library.js override] [baseline|candidate]"; exit 2; }
pkg=$(realpath "$1"); repo=$(realpath "$2"); src_override=${3:-}; mode=${4:-candidate}; here=$(cd -- "$(dirname -- "$0")" && pwd)
a=$(mktemp -d); trap 'rc=$?; echo "Evidence: $a"; exit "$rc"' EXIT
cp -a "$repo/src" "$a/src"; if [[ -n "$src_override" ]]; then cp "$src_override" "$a/src/library.js"; fi
mkdir -p "$a"/{home,data,config,cache,runtime}; chmod 700 "$a/runtime"
app=com.github.johnfactotum.Foliate; mkdir -p "$a/data/$app/library"
dpkg-deb -x "$pkg" "$a/root"; glib-compile-schemas "$a/root/usr/share/glib-2.0/schemas"
sed "s@'/usr/share'@'$a/root/usr/share'@g" "$a/root/usr/bin/foliate" > "$a/launch.js"
/usr/bin/python3 "$repo/tests/noble-pagination/fixture.py" "$a/local.epub"
cp "$a/local.epub" "$a/moved.epub"; cp "$a/local.epub" "$a/home/tilde.epub"
/usr/bin/python3 - "$a" "$app" <<'PY'
from pathlib import Path
import sys,json
p=Path(sys.argv[1]); profile=p/'data'/sys.argv[2]
(profile/'foliate-pagination.json').write_text(json.dumps({'metadata':{'identifier':'foliate-pagination','title':'Synthetic local book'}}))
(profile/'library/uri-store.json').write_text(json.dumps({'uris':[['foliate-pagination',(p/'local.epub').as_uri()],['tilde','~/tilde.epub'],['moved',(p/'original-missing.epub').as_uri()],['stale',(p/'stale.epub').as_uri()]]}))
PY
cp "$a/data/$app/library/uri-store.json" "$a/before.json"
/usr/bin/python3 "$here/instrument.py" "$a/src" "$mode"
glib-compile-resources --sourcedir="$a/src" --target="$a/root/usr/share/$app/$app.gresource" "$a/src/gresource.xml"
cat > "$a/bus.conf" <<EOF
<!DOCTYPE busconfig PUBLIC "-//freedesktop//DTD D-Bus Bus Configuration 1.0//EN" "http://www.freedesktop.org/standards/dbus/1.0/busconfig.dtd">
<busconfig><type>session</type><listen>unix:tmpdir=$a/runtime</listen><auth>EXTERNAL</auth><policy context="default"><allow send_destination="*" eavesdrop="true"/><allow eavesdrop="true"/><allow own="*"/></policy></busconfig>
EOF
export a app mode
xvfb-run -a dbus-run-session --config-file="$a/bus.conf" -- bash -c 'set -eu; export HOME="$a/home" XDG_DATA_HOME="$a/data" XDG_CONFIG_HOME="$a/config" XDG_CACHE_HOME="$a/cache" XDG_RUNTIME_DIR="$a/runtime" GSETTINGS_SCHEMA_DIR="$a/root/usr/share/glib-2.0/schemas" GSETTINGS_BACKEND=keyfile GIO_USE_VFS=local GTK_USE_PORTAL=0 GTK_A11Y=none ADW_DISABLE_PORTAL=1 GDK_DEBUG=no-portals LANG=C.UTF-8 TRACKER_TEST_MODE="$mode" TRACKER_LOCAL="$a/local.epub" TRACKER_TILDE="$a/home/tilde.epub" TRACKER_MOVED="$a/moved.epub" TRACKER_STALE="$a/stale.epub"; timeout 20s gjs-console -m "$a/launch.js" > "$a/app.log" 2>&1' || { cat "$a/app.log"; exit 1; }
grep -E 'TRACKER_(LOCAL_MS|MISSING_MS|ALL_LOOKUPS|REAL_READER_RELOCATE)' "$a/app.log"
grep -q 'TRACKER_REAL_READER_RELOCATE' "$a/app.log"
