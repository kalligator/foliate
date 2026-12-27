#!/usr/bin/env bash
# Exact package comparison, deliberately no forced render or live install.
set -euo pipefail
[[ $# -ge 2 && -f $1 ]] || { echo "Usage: $0 reporter-fixture.epub package.deb [package.deb ...]" >&2; exit 2; }
here=$(cd -- "$(dirname -- "$0")" && pwd); fixture=$(realpath "$1"); shift; d=$(mktemp -d); trap 'echo "Evidence: $d"' EXIT
cp "$fixture" "$d/fixture.epub"; app=com.github.johnfactotum.Foliate
i=0
for file in "$@"; do
  i=$((i+1))
  pkg=$(realpath "$file"); version=$(dpkg-deb -f "$pkg" Version); root="$d/run-$i/root"; p="$d/run-$i/profile"; mkdir -p "$root" "$p"/{home,cache,config,data,runtime}; chmod 700 "$p/runtime"
  dpkg-deb -x "$pkg" "$root"; /usr/bin/python3 "$here/prepare.py" "$root" "$here/probe.js"; glib-compile-schemas "$root/usr/share/glib-2.0/schemas"
  sed "s@'/usr/share'@'$root/usr/share'@g" "$root/usr/bin/foliate" > "$p/launch.js"
  cat > "$p/bus.conf" <<EOT
<!DOCTYPE busconfig PUBLIC "-//freedesktop//DTD D-Bus Bus Configuration 1.0//EN" "http://www.freedesktop.org/standards/dbus/1.0/busconfig.dtd"><busconfig><type>session</type><listen>unix:tmpdir=$p/runtime</listen><auth>EXTERNAL</auth><policy context="default"><allow send_destination="*" eavesdrop="true"/><allow eavesdrop="true"/><allow own="*"/></policy></busconfig>
EOT
  export HOME="$p/home" XDG_DATA_HOME="$p/data" XDG_CONFIG_HOME="$p/config" XDG_CACHE_HOME="$p/cache" XDG_RUNTIME_DIR="$p/runtime" GSETTINGS_SCHEMA_DIR="$root/usr/share/glib-2.0/schemas" GSETTINGS_BACKEND=keyfile GIO_USE_VFS=local GTK_USE_PORTAL=0 GTK_A11Y=none ADW_DISABLE_PORTAL=1 GDK_DEBUG=no-portals LANG=C.UTF-8 SPEECHD_ADDRESS="unix_socket:$p/no-speech.sock" SPEECHD_CMD=/bin/true COLUMN_TEST="$p" app p d
  xvfb-run -a -s '-screen 0 1920x1080x24 -dpi 120' dbus-run-session --config-file="$p/bus.conf" -- bash -c 'set -eu; gsettings set "$app.window" default-width 1250; gsettings set "$app.window" default-height 830; gsettings set org.gnome.desktop.interface text-scaling-factor 1.25; gsettings set "$app.viewer.view" max-column-count 2; timeout 130s gjs-console -m "$p/launch.js" "$d/fixture.epub"' > "$p/app.log" 2>&1 || { tail -12 "$p/app.log"; exit 1; }
  grep -q COLUMN_COMPLETE "$p/app.log"; ! grep -q COLUMN_FAILED "$p/app.log"
  /usr/bin/python3 - "$p/app.log" "$version" <<'PY'
import json,sys,pathlib
rows=[]
for line in pathlib.Path(sys.argv[1]).read_text().splitlines():
 if 'COLUMN_METRIC ' in line:
  label,value=line.split('COLUMN_METRIC ',1)[1].split(' ',1); rows.append((label,json.loads(value)))
assert len(rows)==80, len(rows)
bad=[]
for label,x in rows:
 if x.get('visible',0)<1 or x.get('clips',0) or not x.get('size') or abs(x['rootWidth']-x['size'])>2.5 or abs(x['rootHeight']-x['frameHeight'])>2.5 or abs(x['start']-round(x['start']/x['size'])*x['size'])>2.5:bad.append((label,x))
print(sys.argv[2],len(rows),'settled checkpoints,',len(bad),'failed')
for x in bad: print(x)
if bad: raise SystemExit(1)
PY
done
