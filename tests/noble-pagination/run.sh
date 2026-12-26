#!/usr/bin/env bash
# Run only against a local source-built package, using disposable profiles.
set -euo pipefail
if [[ $# != 1 || ! -f $1 ]]; then echo "Usage: $0 /absolute/path/to/foliate.deb" >&2; exit 2; fi
pkg=$(realpath "$1")
here=$(cd -- "$(dirname -- "$0")" && pwd)
repo=$(cd "$here/../.." && pwd)
for c in python3 dpkg-deb glib-compile-resources glib-compile-schemas xvfb-run dbus-run-session gjs-console gsettings xdotool import; do
    command -v "$c" >/dev/null || { echo "Missing test tool: $c" >&2; exit 2; }
done
d=$(mktemp -d)
echo "Temporary test evidence: $d"
trap 'rc=$?; if [[ $rc == 0 && ${KEEP_WORK:-0} != 1 ]]; then rm -rf -- "$d"; else echo "Evidence retained: $d"; fi' EXIT
cp -a "$repo/src" "$d/src"
dpkg-deb -x "$pkg" "$d/root"
glib-compile-schemas "$d/root/usr/share/glib-2.0/schemas"
sed "s@'/usr/share'@'$d/root/usr/share'@g" "$d/root/usr/bin/foliate" > "$d/launch.js"
scenario=${NOBLE_PAGINATION_SCENARIO:-long}
case "$scenario" in
  long) probe="$here/probe.js"; zooms=(1.0 0.8 1.3);;
  mixed) probe="$here/probe-mixed.js"; zooms=(1.0 1.25);;
  *) echo "Unknown pagination scenario: $scenario" >&2; exit 2;;
esac
python3 "$here/fixture.py" "$d/long.epub"
python3 - "$d/src/reader/reader.js" "$probe" <<'PY'
from pathlib import Path
import sys
p=Path(sys.argv[1]); s=p.read_text()
needle="        emit({ type: 'book-ready', book, reader })"
assert s.count(needle) == 1
p.write_text(s.replace(needle, needle+"\n"+Path(sys.argv[2]).read_text(), 1))
PY
glib-compile-resources --sourcedir="$d/src" --target="$d/root/usr/share/com.github.johnfactotum.Foliate/com.github.johnfactotum.Foliate.gresource" "$d/src/gresource.xml"
export d
for zoom in "${zooms[@]}"; do
  profile="$d/z$zoom"
  mkdir -p "$profile"/{data,config,cache,runtime}; chmod 700 "$profile/runtime"
  cat > "$profile/bus.conf" <<EOF
<!DOCTYPE busconfig PUBLIC "-//freedesktop//DTD D-Bus Bus Configuration 1.0//EN" "http://www.freedesktop.org/standards/dbus/1.0/busconfig.dtd">
<busconfig><type>session</type><listen>unix:tmpdir=$profile/runtime</listen><auth>EXTERNAL</auth><policy context="default"><allow send_destination="*" eavesdrop="true"/><allow eavesdrop="true"/><allow own="*"/></policy></busconfig>
EOF
  export profile zoom
  xvfb-run -a -s '-screen 0 1920x1080x24 -dpi 120' dbus-run-session --config-file="$profile/bus.conf" -- bash -c '
    set -eu
    export XDG_DATA_HOME="$profile/data" XDG_CONFIG_HOME="$profile/config" XDG_CACHE_HOME="$profile/cache" XDG_RUNTIME_DIR="$profile/runtime"
    export GSETTINGS_SCHEMA_DIR="$d/root/usr/share/glib-2.0/schemas" GSETTINGS_BACKEND=keyfile GIO_USE_VFS=local GTK_USE_PORTAL=0 GTK_A11Y=none ADW_DISABLE_PORTAL=1 GDK_DEBUG=no-portals LANG=C.UTF-8
    app=com.github.johnfactotum.Foliate
    gsettings set "$app" color-scheme 4
    gsettings set "$app.window" default-width 1900
    gsettings set "$app.window" default-height 1040
    gsettings set org.gnome.desktop.interface text-scaling-factor 1.25
    gsettings set "$app.viewer.font" default 1
    gsettings set "$app.viewer.font" default-size 19
    gsettings set "$app.viewer.view" override-font true
    gsettings set "$app.viewer.view" max-column-count 2
    gsettings set "$app.viewer.view" justify false
    gsettings set "$app.viewer.view" line-height 1.6
    gsettings set "$app.viewer.view" theme solarized
    gsettings set "$app.viewer.view" zoom-level "$zoom"
    gjs-console -m "$d/launch.js" "$d/long.epub" > "$profile/app.log" 2>&1 &
    pid=$!
    trap "kill $pid 2>/dev/null || true" EXIT
    for i in $(seq 1 90); do
      if grep -q "PAGINATION_COMPLETE" "$profile/app.log"; then break; fi
      if grep -q "PAGINATION_FAILED" "$profile/app.log"; then tail -30 "$profile/app.log"; exit 1; fi
      sleep .5
    done
    grep -q PAGINATION_COMPLETE "$profile/app.log" || { tail -30 "$profile/app.log"; exit 1; }
    w=$(xdotool search --onlyvisible --name "Foliate Pagination Regression" | tail -1)
    import -window "$w" -resize 800x500 "$profile/settled.png"
    kill "$pid"; wait "$pid" || true
  '
done
python3 - "$d" <<'PY'
import json
from pathlib import Path
import sys
d=Path(sys.argv[1])
fails=[]
for log in sorted(d.glob("z*/app.log")):
    points=[json.loads(line.split("PAGINATION_METRIC ",1)[1]) for line in log.read_text().splitlines() if "PAGINATION_METRIC " in line]
    assert len(points)==19, (log, len(points))
    for m in points:
        if m["visibleLines"] < 1:
            fails.append((log.parent.name,m["label"],"empty spread"))
        if m["clippedLines"]:
            fails.append((log.parent.name,m["label"],"clipped lines",m["clippedLines"]))
        if abs(m["rootWidth"]-m["size"]) > 2.5 or abs(m["rootHeight"]-m["frameHeight"]) > 2.5:
            fails.append((log.parent.name,m["label"],"frame mismatch"))
        if abs(m["start"]-round(m["start"]/m["size"])*m["size"])>2.5:
            fails.append((log.parent.name,m["label"],"unaligned scroll offset"))
    print(log.parent.name,len(points),"settled spreads; clips",sum(m["clippedLines"] for m in points))
if fails:
    for failure in fails: print("FAIL",failure,file=sys.stderr)
    raise SystemExit(1)
print("Noble pagination smoke checks passed")
PY
