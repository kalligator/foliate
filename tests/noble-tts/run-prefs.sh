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
python3 - "$d/src/book-viewer.js" "$here/probe-prefs.js" <<'PY'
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
schema=com.github.johnfactotum.Foliate.narration
if [[ ${NOBLE_TTS_MISSING_ENGINE:-0} == 1 ]]; then
  gsettings set "$schema" output-module absent-engine
  export NOBLE_TTS_EXPECT_FALLBACK=1
else
  gsettings set "$schema" output-module piper
  export NOBLE_TTS_EXPECT_FALLBACK=0
fi
gsettings set "$schema" voice-name 'Neural Voice'
gsettings set "$schema" voice-language en
gsettings set "$schema" rate 35
gsettings set "$schema" pitch -20
xvfb-run -a dbus-run-session --config-file="$d/bus.conf" -- timeout 25s gjs-console -m "$d/launch.js" "$d/long.epub" > "$d/app.log" 2>&1 || { cat "$d/app.log" "$d/mock.log"; exit 1; }
grep -q PREFS_RESTORED_OK "$d/app.log"
grep -q PREFS_WRITTEN_OK "$d/app.log"
! grep -q '^SPEECH_ACCEPTED$' "$d/mock.log"
[[ $(gsettings get "$schema" output-module) == "'espeak-ng-mbrola'" ]]
[[ $(gsettings get "$schema" voice-name) == "'Voice One'" ]]
[[ $(gsettings get "$schema" voice-language) == "'en'" ]]
[[ $(gsettings get "$schema" rate) == 10 ]]
[[ $(gsettings get "$schema" pitch) == 5 ]]
echo 'PASS: persisted engine, voice, language, rate and pitch; no automatic speech'
