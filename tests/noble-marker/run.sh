#!/usr/bin/env bash
# Real GTK reader and silent SSIP mock; no private data or audible output.
set -euo pipefail
[[ $# -ge 1 && -f $1 ]] || { echo "Usage: $0 /path/to/foliate.deb [repo]" >&2; exit 2; }
pkg=$(realpath "$1"); here=$(cd -- "$(dirname -- "$0")" && pwd); repo=${2:-$(cd "$here/../.." && pwd)}
a=$(mktemp -d); mock=''
trap 'rc=$?; [[ -z $mock ]] || kill "$mock" 2>/dev/null || true; if (( rc == 0 )); then rm -rf -- "$a"; else echo "Evidence: $a"; fi' EXIT
cp -a "$repo/src" "$a/src"; dpkg-deb -x "$pkg" "$a/root"; glib-compile-schemas "$a/root/usr/share/glib-2.0/schemas"
sed "s@'/usr/share'@'$a/root/usr/share'@g" "$a/root/usr/bin/foliate" > "$a/launch.js"
python3 "$repo/tests/noble-pagination/fixture.py" "$a/long.epub"
python3 "$here/instrument.py" "$a/src" "$here/probe.js"
glib-compile-resources --sourcedir="$a/src" --target="$a/root/usr/share/com.github.johnfactotum.Foliate/com.github.johnfactotum.Foliate.gresource" "$a/src/gresource.xml"
mkdir -p "$a"/{data,config,cache,runtime}; chmod 700 "$a/runtime"
cat > "$a/bus.conf" <<EOF
<!DOCTYPE busconfig PUBLIC "-//freedesktop//DTD D-Bus Bus Configuration 1.0//EN" "http://www.freedesktop.org/standards/dbus/1.0/busconfig.dtd">
<busconfig><type>session</type><listen>unix:tmpdir=$a/runtime</listen><auth>EXTERNAL</auth><policy context="default"><allow send_destination="*" eavesdrop="true"/><allow eavesdrop="true"/><allow own="*"/></policy></busconfig>
EOF
python3 "$here/ssip.py" "$a/speech.sock" > "$a/mock.log" 2>&1 & mock=$!
for i in {1..20}; do [[ -S "$a/speech.sock" ]] && break; sleep .1; done
export a
xvfb-run -a -s '-screen 0 1920x1080x24 -dpi 120' dbus-run-session --config-file="$a/bus.conf" -- bash -c 'set -eu; export XDG_DATA_HOME="$a/data" XDG_CONFIG_HOME="$a/config" XDG_CACHE_HOME="$a/cache" XDG_RUNTIME_DIR="$a/runtime" GSETTINGS_SCHEMA_DIR="$a/root/usr/share/glib-2.0/schemas" GSETTINGS_BACKEND=keyfile GIO_USE_VFS=local GTK_USE_PORTAL=0 GTK_A11Y=none ADW_DISABLE_PORTAL=1 GDK_DEBUG=no-portals LANG=C.UTF-8 SPEECHD_ADDRESS="unix_socket:$a/speech.sock" SPEECHD_CMD=/bin/true; app=com.github.johnfactotum.Foliate; gsettings set "$app.viewer.view" show-reading-marker true; gsettings set "$app.window" default-width 1900; gsettings set "$app.window" default-height 1040; gsettings set "$app.viewer.view" max-column-count 2; timeout 25s gjs-console -m "$a/launch.js" "$a/long.epub" > "$a/app.log" 2>&1' || { tail -50 "$a/app.log"; cat "$a/mock.log"; exit 1; }
python3 - "$a/app.log" "$a/mock.log" <<'PY'
from pathlib import Path
import sys,re
s=Path(sys.argv[1]).read_text();m=Path(sys.argv[2]).read_text()
assert s.count('MOCK_BEGIN_MARKER block')==2,s
word=re.search(r'MOCK_WORD_MARKER block ([\d.]+)',s);assert word and float(word[1])<10,s
assert 'MOCK_STOP_MARKER block' in s,s;assert 'MOCK_MANUAL_CLEAR none' in s,s;assert 'MOCK_DISABLED_BEGIN none' in s,s;assert 'MOCK_MARKER_NATIVE_DONE' in s,s
assert 'BEGIN 1' in m and 'BEGIN 2' in m and 'BEGIN 3' in m and 'WORD_MARK' in m and 'DISCONNECTED' in m,m
print('PASS: native SSIP BEGIN without marks, actual word mark error '+word[1]+'px, Stop, manual clear, disabled preference, quit')
PY
