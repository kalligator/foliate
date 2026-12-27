#!/usr/bin/env bash
set -euo pipefail
[[ $# == 1 && -f $1 ]] || { echo "Usage: $0 package.deb" >&2; exit 2; }
pkg=$(realpath "$1"); here=$(cd -- "$(dirname -- "$0")" && pwd); repo=$(cd "$here/../.." && pwd); d=$(mktemp -d); trap 'echo "Evidence: $d"' EXIT
cp -a "$repo/src" "$d/src"; dpkg-deb -x "$pkg" "$d/root"; app=com.github.johnfactotum.Foliate; glib-compile-schemas "$d/root/usr/share/glib-2.0/schemas"; sed "s@'/usr/share'@'$d/root/usr/share'@g" "$d/root/usr/bin/foliate" > "$d/launch.js"
/usr/bin/python3 "$repo/tests/noble-pagination/fixture.py" "$d/epub-disguised.pdf"; /usr/bin/python3 "$repo/tests/noble-fixed-speech/fixture.py" "$d/pdf-disguised.epub"; printf '%%PDF-1.4\n%%invalid synthetic structure\n' > "$d/invalid-structure.pdf"
/usr/bin/python3 "$repo/tests/noble-scroll-history/instrument.py" "$d/src/book-viewer.js" "$here/probe.js"
/usr/bin/python3 - "$d/src/book-viewer.js" <<'PY'
from pathlib import Path
import sys
p=Path(sys.argv[1]);s=p.read_text();n="        this._top_overlay_stack.visible_child_name = 'error'";assert s.count(n)==1;s=s.replace(n,n+'''\n        if(GLib.getenv('FILE_SNIFF_FIXTURE')) {\n            if(this.root.file?.get_basename()!=='invalid-structure.pdf') {console.error('FILE_SNIFF_FAILED unexpected error '+String(message));this.root.close();return}\n            this.sniffErrorObserved=true;console.log('FILE_SNIFF_EXPECTED_ERROR '+JSON.stringify({id,message,overlay:this._top_overlay_stack.visible_child_name}));\n            GLib.timeout_add(GLib.PRIORITY_DEFAULT,300,()=>{this.root.openFile(Gio.File.new_for_path(GLib.getenv('FILE_SNIFF_FIXTURE')+'/pdf-disguised.epub'));return GLib.SOURCE_REMOVE})\n        }''');p.write_text(s)
PY
glib-compile-resources --sourcedir="$d/src" --target="$d/root/usr/share/$app/$app.gresource" "$d/src/gresource.xml"; mkdir -p "$d"/{home,data,config,cache,runtime}; chmod 700 "$d/runtime"
cat > "$d/bus.conf" <<EOF
<!DOCTYPE busconfig PUBLIC "-//freedesktop//DTD D-Bus Bus Configuration 1.0//EN" "http://www.freedesktop.org/standards/dbus/1.0/busconfig.dtd">
<busconfig><type>session</type><listen>unix:tmpdir=$d/runtime</listen><auth>EXTERNAL</auth><policy context="default"><allow send_destination="*" eavesdrop="true"/><allow eavesdrop="true"/><allow own="*"/></policy></busconfig>
EOF
export HOME="$d/home" XDG_DATA_HOME="$d/data" XDG_CONFIG_HOME="$d/config" XDG_CACHE_HOME="$d/cache" XDG_RUNTIME_DIR="$d/runtime" GSETTINGS_SCHEMA_DIR="$d/root/usr/share/glib-2.0/schemas" GSETTINGS_BACKEND=keyfile GIO_USE_VFS=local GTK_USE_PORTAL=0 GTK_A11Y=none ADW_DISABLE_PORTAL=1 GDK_DEBUG=no-portals LANG=C.UTF-8 SPEECHD_ADDRESS="unix_socket:$d/no-speech.sock" SPEECHD_CMD=/bin/true FILE_SNIFF_FIXTURE="$d"
xvfb-run -a dbus-run-session --config-file="$d/bus.conf" -- timeout 60s gjs-console -m "$d/launch.js" "$d/epub-disguised.pdf" > "$d/app.log" 2>&1 || { tail -30 "$d/app.log"; exit 1; }; grep 'FILE_SNIFF_' "$d/app.log"; grep -q FILE_SNIFF_COMPLETE "$d/app.log"; ! grep -q FILE_SNIFF_FAILED "$d/app.log"; echo 'PASS: magic bytes recognized both formats; invalid PDF produced recoverable in-app error; valid PDF then rendered in same reader.'
