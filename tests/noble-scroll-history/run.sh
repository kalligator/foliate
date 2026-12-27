#!/usr/bin/env bash
# Native disposable profile; ordinary close, not kill, to test disk persistence.
set -euo pipefail
[[ $# == 1 && -f $1 ]] || { echo "Usage: $0 package.deb" >&2; exit 2; }
pkg=$(realpath "$1"); here=$(cd -- "$(dirname -- "$0")" && pwd); repo=$(cd "$here/../.." && pwd)
d=$(mktemp -d); trap 'echo "Evidence: $d"' EXIT
cp -a "$repo/src" "$d/src"; dpkg-deb -x "$pkg" "$d/root"
app=com.github.johnfactotum.Foliate
glib-compile-schemas "$d/root/usr/share/glib-2.0/schemas"
sed "s@'/usr/share'@'$d/root/usr/share'@g" "$d/root/usr/bin/foliate" > "$d/launch.js"
python3 "$here/fixture.py" "$d/mixed.epub"
python3 "$here/instrument.py" "$d/src/book-viewer.js" "$here/probe.js"
glib-compile-resources --sourcedir="$d/src" --target="$d/root/usr/share/$app/$app.gresource" "$d/src/gresource.xml"
mkdir -p "$d"/{home,data,config,cache,runtime}; chmod 700 "$d/runtime"
cat > "$d/bus.conf" <<EOF
<!DOCTYPE busconfig PUBLIC "-//freedesktop//DTD D-Bus Bus Configuration 1.0//EN" "http://www.freedesktop.org/standards/dbus/1.0/busconfig.dtd">
<busconfig><type>session</type><listen>unix:tmpdir=$d/runtime</listen><auth>EXTERNAL</auth><policy context="default"><allow send_destination="*" eavesdrop="true"/><allow eavesdrop="true"/><allow own="*"/></policy></busconfig>
EOF
export d app
for stage in initial reopen; do
 export stage
 xvfb-run -a -s '-screen 0 1280x980x24 -dpi 120' dbus-run-session --config-file="$d/bus.conf" -- bash -c '
 set -eu
 export HOME="$d/home" XDG_DATA_HOME="$d/data" XDG_CONFIG_HOME="$d/config" XDG_CACHE_HOME="$d/cache" XDG_RUNTIME_DIR="$d/runtime" GSETTINGS_SCHEMA_DIR="$d/root/usr/share/glib-2.0/schemas" GSETTINGS_BACKEND=keyfile GIO_USE_VFS=local GTK_USE_PORTAL=0 GTK_A11Y=none ADW_DISABLE_PORTAL=1 GDK_DEBUG=no-portals LANG=C.UTF-8 SPEECHD_ADDRESS="unix_socket:$d/no-speech.sock" SPEECHD_CMD=/bin/true SCROLL_TEST_STAGE="$stage"
 if [[ $stage == initial ]]; then
 gsettings set "$app.window" default-width 850
 gsettings set "$app.window" default-height 920
 gsettings set "$app.viewer.view" max-column-count 2
 gsettings set "$app.viewer.view" max-inline-size 720
 gsettings set "$app.viewer.view" animated false
 fi
 timeout 45s gjs-console -m "$d/launch.js" "$d/mixed.epub" > "$d/$stage.log" 2>&1
 '
 cp "$d/data/$app/foliate-scroll-history.json" "$d/$stage.saved.json"
 grep -E 'SCROLL_(METRIC|COMPLETE|FAILED)' "$d/$stage.log"
 grep -q SCROLL_COMPLETE "$d/$stage.log"
done
python3 - "$d" <<'PY'
import sys,json,pathlib
p=pathlib.Path(sys.argv[1])
def metrics(stage):
    return {line.split('SCROLL_METRIC ',1)[1].split(' ',1)[0]:json.loads(line.split('SCROLL_METRIC ',1)[1].split(' ',1)[1]) for line in (p/f'{stage}.log').read_text().splitlines() if 'SCROLL_METRIC ' in line}
a=metrics('initial'); b=metrics('reopen')
assert len(a)==11 and len(b)==4,(len(a),len(b))
assert [a[k]['index'] for k in ('page-go-1','page-go-2','page-history-back','page-history-forward','scroll-go-0','scroll-go-1','scroll-history-back','scroll-history-forward')]==[1,2,1,2,0,1,0,1]
assert [b[k]['index'] for k in ('scroll-restored','scroll-next-reopened','scroll-next-chapter','scroll-back-reopened')]==[1,1,2,1]
before=a['scroll-before-close']
assert json.loads((p/'initial.saved.json').read_text())['lastLocation']==before['cfi']
assert b['scroll-restored']['cfi']==before['cfi']
assert abs(b['scroll-restored']['scroll']-before['scroll'])<=20
assert abs(b['scroll-restored']['width']-before['width'])<=2.5
print('PASS: 15 image/history geometry checkpoints; exact CFI persisted and restored')
PY
