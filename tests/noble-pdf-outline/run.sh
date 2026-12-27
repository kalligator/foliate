#!/usr/bin/env bash
set -euo pipefail
[[ $# -ge 1 && -f $1 ]] || { echo "Usage: $0 package.deb [baseline|candidate]" >&2; exit 2; }
pkg=$(realpath "$1"); mode=${2:-candidate}; here=$(cd -- "$(dirname -- "$0")" && pwd); repo=$(cd "$here/../.." && pwd)
d=$(mktemp -d); trap 'echo "Evidence: $d"' EXIT
cp -a "$repo/src" "$d/src"; dpkg-deb -x "$pkg" "$d/root"; app=com.github.johnfactotum.Foliate; glib-compile-schemas "$d/root/usr/share/glib-2.0/schemas"
sed "s@'/usr/share'@'$d/root/usr/share'@g" "$d/root/usr/bin/foliate" > "$d/launch.js"
/usr/bin/python3 "$here/fixture.py" "$d/fixture.pdf"; /usr/bin/python3 "$repo/tests/noble-scroll-history/instrument.py" "$d/src/book-viewer.js" "$here/probe.js"
/usr/bin/python3 - "$d/src/book-viewer.js" <<'PYERR'
from pathlib import Path
import sys
p=Path(sys.argv[1]);s=p.read_text();n='    #onError({ id, message, stack }) {';assert s.count(n)==1;s=s.replace(n,n+'\n        if (GLib.getenv("PDF_OUTLINE_MODE")) { console.error("PDF_OUTLINE_OPEN_ERROR "+JSON.stringify({id,message,stack})); this.root.close(); return }');p.write_text(s)
PYERR
glib-compile-resources --sourcedir="$d/src" --target="$d/root/usr/share/$app/$app.gresource" "$d/src/gresource.xml"; mkdir -p "$d"/{home,data,config,cache,runtime}; chmod 700 "$d/runtime"
cat > "$d/bus.conf" <<EOF
<!DOCTYPE busconfig PUBLIC "-//freedesktop//DTD D-Bus Bus Configuration 1.0//EN" "http://www.freedesktop.org/standards/dbus/1.0/busconfig.dtd">
<busconfig><type>session</type><listen>unix:tmpdir=$d/runtime</listen><auth>EXTERNAL</auth><policy context="default"><allow send_destination="*" eavesdrop="true"/><allow eavesdrop="true"/><allow own="*"/></policy></busconfig>
EOF
export HOME="$d/home" XDG_DATA_HOME="$d/data" XDG_CONFIG_HOME="$d/config" XDG_CACHE_HOME="$d/cache" XDG_RUNTIME_DIR="$d/runtime" GSETTINGS_SCHEMA_DIR="$d/root/usr/share/glib-2.0/schemas" GSETTINGS_BACKEND=keyfile GIO_USE_VFS=local GTK_USE_PORTAL=0 GTK_A11Y=none ADW_DISABLE_PORTAL=1 GDK_DEBUG=no-portals LANG=C.UTF-8 SPEECHD_ADDRESS="unix_socket:$d/no-speech.sock" SPEECHD_CMD=/bin/true PDF_OUTLINE_MODE="$mode"
xvfb-run -a dbus-run-session --config-file="$d/bus.conf" -- timeout 45s gjs-console -m "$d/launch.js" "$d/fixture.pdf" > "$d/app.log" 2>&1 || { tail -30 "$d/app.log"; exit 1; }; grep PDF_OUTLINE_ "$d/app.log"; grep -q PDF_OUTLINE_COMPLETE "$d/app.log"
