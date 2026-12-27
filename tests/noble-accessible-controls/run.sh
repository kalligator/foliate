#!/usr/bin/env bash
# Isolated native two-page PDF; controlled visualViewport events (not hardware pinch).
set -euo pipefail
[[ $# -ge 1 && -f $1 ]] || { echo "Usage: $0 package.deb" >&2; exit 2; }
pkg=$(realpath "$1"); here=$(cd -- "$(dirname -- "$0")" && pwd); repo=$(cd "$here/../.." && pwd)
d=$(mktemp -d); trap 'echo "Evidence: $d"' EXIT
cp -a "$repo/src" "$d/src"; dpkg-deb -x "$pkg" "$d/root"
app=com.github.johnfactotum.Foliate
glib-compile-schemas "$d/root/usr/share/glib-2.0/schemas"
sed "s@'/usr/share'@'$d/root/usr/share'@g" "$d/root/usr/bin/foliate" > "$d/launch.js"
/usr/bin/python3 "$repo/tests/noble-pagination/fixture.py" "$d/fixture.epub"
/usr/bin/python3 "$repo/tests/noble-scroll-history/instrument.py" "$d/src/book-viewer.js" "$here/probe.js"
# Bind the extracted candidate's catalog rather than the live installed one.
sed -i "s@'/usr/share', 'locale'@'$d/root/usr/share', 'locale'@" "$d/src/main.js"
glib-compile-resources --sourcedir="$d/src" --target="$d/root/usr/share/$app/$app.gresource" "$d/src/gresource.xml"
mkdir -p "$d"/{home,data,config,cache,runtime}; chmod 700 "$d/runtime"
cat > "$d/bus.conf" <<EOF
<!DOCTYPE busconfig PUBLIC "-//freedesktop//DTD D-Bus Bus Configuration 1.0//EN" "http://www.freedesktop.org/standards/dbus/1.0/busconfig.dtd">
<busconfig><type>session</type><listen>unix:tmpdir=$d/runtime</listen><auth>EXTERNAL</auth><policy context="default"><allow send_destination="*" eavesdrop="true"/><allow eavesdrop="true"/><allow own="*"/></policy></busconfig>
EOF
export ATSPI_FIXTURE="$d" HOME="$d/home" XDG_DATA_HOME="$d/data" XDG_CONFIG_HOME="$d/config" XDG_CACHE_HOME="$d/cache" XDG_RUNTIME_DIR="$d/runtime" GSETTINGS_SCHEMA_DIR="$d/root/usr/share/glib-2.0/schemas" GSETTINGS_BACKEND=keyfile GIO_USE_VFS=local GTK_USE_PORTAL=0 GTK_A11Y=atspi ADW_DISABLE_PORTAL=1 GDK_DEBUG=no-portals LANG="${FOLIATE_ATSPI_LANG:-C.UTF-8}" LC_ALL="${FOLIATE_ATSPI_LANG:-C.UTF-8}" LANGUAGE="${FOLIATE_ATSPI_LANG:-C.UTF-8}" SPEECHD_ADDRESS="unix_socket:$d/speech.sock" SPEECHD_CMD=/bin/true
/usr/bin/python3 "$repo/tests/noble-tts/ssip.py" "$d/speech.sock" > "$d/mock.log" 2>&1 & mock=$!
trap 'kill "$mock" 2>/dev/null || true; echo "Evidence: $d"' EXIT
for i in {1..20}; do [[ -S "$d/speech.sock" ]] && break; sleep .1; done
xvfb-run -a -s '-screen 0 1920x1080x24 -dpi 120' dbus-run-session --config-file="$d/bus.conf" -- bash -c '
 set -eu
 gsettings set com.github.johnfactotum.Foliate.window default-width 1650
 gsettings set com.github.johnfactotum.Foliate.window default-height 920
 gsettings set com.github.johnfactotum.Foliate.viewer.view max-column-count 2
 /usr/libexec/at-spi-bus-launcher --launch-immediately --a11y=1 --screen-reader=1 > "$1/atspi-bus.log" 2>&1 & buspid=$!
 trap "kill $buspid 2>/dev/null || true" EXIT
 for i in {1..30}; do gdbus call --session --dest org.a11y.Bus --object-path /org/a11y/bus --method org.a11y.Bus.GetAddress >/dev/null 2>&1 && break; sleep .1; done
 gjs-console -m "$1/launch.js" "$1/fixture.epub" > "$1/app.log" 2>&1 & pid=$!
 trap "kill $pid $buspid 2>/dev/null || true" EXIT
 for i in {1..60}; do test -e "$1/ready" && break; sleep .25; done
 test -e "$1/ready" || { cat "$1/app.log"; exit 1; }
 /usr/bin/python3 "$2/check.py" > "$1/tree.log" 2>&1
 cat "$1/tree.log"
 touch "$1/open-narration"; for i in {1..60}; do test -e "$1/narration-ready" && break; sleep .2; done; test -e "$1/narration-ready"
 /usr/bin/python3 "$2/check.py" > "$1/narration-tree.log" 2>&1; echo NARRATION_TREE; cat "$1/narration-tree.log"
 touch "$1/open-search"; for i in {1..60}; do test -e "$1/search-ready" && break; sleep .2; done; test -e "$1/search-ready"
 /usr/bin/python3 "$2/check.py" > "$1/search-tree.log" 2>&1; echo SEARCH_TREE; cat "$1/search-tree.log"
 touch "$1/open-annotations"; for i in {1..60}; do test -e "$1/annotations-ready" && break; sleep .2; done; test -e "$1/annotations-ready"
 /usr/bin/python3 "$2/check.py" > "$1/annotations-tree.log" 2>&1
 touch "$1/open-library"; for i in {1..60}; do test -e "$1/library-ready" && break; sleep .2; done; test -e "$1/library-ready"
 /usr/bin/python3 "$2/check.py" > "$1/library-tree.log" 2>&1
 kill "$pid"; wait "$pid" || true
 ' _ "$d" "$here"

/usr/bin/python3 "$here/assert.py" "$d" "${FOLIATE_ATSPI_LANG:-C.UTF-8}"
! grep -q '^SPEECH_ACCEPTED$' "$d/mock.log"
