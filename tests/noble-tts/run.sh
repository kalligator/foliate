#!/usr/bin/env bash
# Real GTK widgets and SSIP commands; no speaker output or user book data.
set -euo pipefail
[[ $# == 1 && -f $1 ]] || { echo "Usage: $0 /path/to/foliate.deb" >&2; exit 2; }
pkg=$(realpath "$1"); here=$(cd -- "$(dirname -- "$0")" && pwd); repo=$(cd "$here/../.." && pwd)
d=$(mktemp -d); mock=''
trap 'rc=$?; [[ -z $mock ]] || kill "$mock" 2>/dev/null || true; if (( rc == 0 )); then rm -rf -- "$d"; else echo "Evidence: $d"; fi' EXIT
cp -a "$repo/src" "$d/src"; dpkg-deb -x "$pkg" "$d/root"; glib-compile-schemas "$d/root/usr/share/glib-2.0/schemas"
sed "s@'/usr/share'@'$d/root/usr/share'@g" "$d/root/usr/bin/foliate" > "$d/launch.js"
python3 "$repo/tests/noble-pagination/fixture.py" "$d/long.epub"
python3 - "$d/src/book-viewer.js" "$here/probe.js" <<'PY'
from pathlib import Path
import sys
p=Path(sys.argv[1]); s=p.read_text(); n='        else await this._view.next()\n    }\n    #onRelocate'; assert s.count(n)==1
p.write_text(s.replace(n,'        else await this._view.next()\n'+Path(sys.argv[2]).read_text()+'    }\n    #onRelocate'))
PY
glib-compile-resources --sourcedir="$d/src" --target="$d/root/usr/share/com.github.johnfactotum.Foliate/com.github.johnfactotum.Foliate.gresource" "$d/src/gresource.xml"
mkdir -p "$d"/{data,config,cache,runtime}; chmod 700 "$d/runtime"
cat > "$d/bus.conf" <<EOF
<!DOCTYPE busconfig PUBLIC "-//freedesktop//DTD D-Bus Bus Configuration 1.0//EN" "http://www.freedesktop.org/standards/dbus/1.0/busconfig.dtd">
<busconfig><type>session</type><listen>unix:tmpdir=$d/runtime</listen><auth>EXTERNAL</auth><policy context="default"><allow send_destination="*" eavesdrop="true"/><allow eavesdrop="true"/><allow own="*"/></policy></busconfig>
EOF
python3 "$here/ssip.py" "$d/speech.sock" > "$d/mock.log" 2>&1 & mock=$!
for i in {1..20}; do [[ -S "$d/speech.sock" ]] && break; sleep .1; done
export XDG_DATA_HOME="$d/data" XDG_CONFIG_HOME="$d/config" XDG_CACHE_HOME="$d/cache" XDG_RUNTIME_DIR="$d/runtime" GSETTINGS_SCHEMA_DIR="$d/root/usr/share/glib-2.0/schemas" GSETTINGS_BACKEND=keyfile GIO_USE_VFS=local GTK_USE_PORTAL=0 GTK_A11Y=none ADW_DISABLE_PORTAL=1 GDK_DEBUG=no-portals LANG=C.UTF-8 SPEECHD_ADDRESS="unix_socket:$d/speech.sock" SPEECHD_CMD=/bin/true
xvfb-run -a dbus-run-session --config-file="$d/bus.conf" -- timeout 25s gjs-console -m "$d/launch.js" "$d/long.epub" > "$d/app.log" 2>&1 || { cat "$d/app.log" "$d/mock.log"; exit 1; }
for check in ENGINE_CURRENT_OK ENGINE_SWAP_OK SLIDER_RESET_OK STOP_OK INSTANT_END_OK EMPTY_OK SWITCH_PAUSES_OK MANUAL_NAV_OK QUIT_REQUEST; do grep -q "$check" "$d/app.log"; done
python3 - "$d/mock.log" <<'PY'
import sys
s=open(sys.argv[1]).read().splitlines(); a=[i for i,x in enumerate(s) if x=='SPEECH_ACCEPTED']; assert len(a)==5,a
for i in a:
 j=i+1
 if s[j]=='INSTANT_END': j+=1
 assert s[j:j+2]==['STOP self','CANCEL self'],s
assert 'SET SELF LANGUAGE en' in s; assert 'SET self RATE 0' in s; assert 'SET self PITCH 0' in s; assert s[-1]=='DISCONNECTED'; print('PASS: engine/voice switching, slider resets, immediate END, empty text, manual navigation, stop and quit')
PY
