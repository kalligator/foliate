#!/usr/bin/env bash
set -euo pipefail
[[ $# -ge 1 && -f $1 ]] || { echo "Usage: $0 package.deb [baseline|candidate]" >&2; exit 2; }
pkg=$(realpath "$1"); mode=${2:-candidate}; h=$(cd "$(dirname "$0")" && pwd); repo=$(cd "$h/../.." && pwd); d=$(mktemp -d); sp=''
trap 'rc=$?; [[ -z $sp ]] || kill "$sp" 2>/dev/null || true; echo "Evidence: $d"; exit "$rc"' EXIT
cp -a "$repo/src" "$d/src"; dpkg-deb -x "$pkg" "$d/root"; app=com.github.johnfactotum.Foliate; glib-compile-schemas "$d/root/usr/share/glib-2.0/schemas"
sed "s@'/usr/share'@'$d/root/usr/share'@g" "$d/root/usr/bin/foliate" > "$d/launch.js"
/usr/bin/python3 - "$d/src/library.js" "$h/probe.js" <<'PY'
from pathlib import Path
import sys
p=Path(sys.argv[1]);s=p.read_text();n='''        this.insert_action_group('library', this._books_view.actionGroup)''';assert s.count(n)==1;s=s.replace(n,n+'\n'+Path(sys.argv[2]).read_text());start=s.index("                    new Gtk.FileDialog({ initial_name })")
end=s.index("                    return true\n                },",start)
s=s[:start]+"""                    file = Gio.File.new_for_path(GLib.getenv('OPDS_OPEN_DIR') + '/saved.epub')
                    download.set_destination(file.get_path())
"""+s[end:]
n="                if (file) new Gtk.FileLauncher({ file, always_ask: true })"
assert s.count(n)==1
s=s.replace(n,"                if (file) console.log('CATALOG_OPEN_LAUNCH '+file.get_path())\n"+n,1)
p.write_text(s)
PY
# Test-only visibility of component shadow DOM for actual box metrics.
sed -i "s/mode: 'closed'/mode: 'open'/g" "$d/src/opds/main.js"
glib-compile-resources --sourcedir="$d/src" --target="$d/root/usr/share/$app/$app.gresource" "$d/src/gresource.xml"
mkdir -p "$d"/{home,data,config,cache,runtime,private-data,private-data/glib-2.0,data/applications}; chmod 700 "$d/runtime"
ln -s /usr/share/mime "$d/private-data/mime"
ln -s /usr/share/glib-2.0/schemas "$d/private-data/glib-2.0/schemas"
ln -s /usr/share/icons "$d/private-data/icons"
cat > "$d/receiver" <<'EOF2'
#!/bin/sh
printf '%s\n' "$1" > "${OPDS_OPEN_DIR}/received.txt"
EOF2
chmod 700 "$d/receiver"
cat > "$d/data/applications/synthetic-epub-receiver.desktop" <<EOF2
[Desktop Entry]
Type=Application
Name=Private Synthetic EPUB Receiver
Exec=$d/receiver %f
MimeType=application/epub+zip;
Terminal=false
EOF2
cat > "$d/config/mimeapps.list" <<'EOF2'
[Default Applications]
application/epub+zip=synthetic-epub-receiver.desktop;
[Added Associations]
application/epub+zip=synthetic-epub-receiver.desktop;
EOF2
update-desktop-database "$d/data/applications"
cat > "$d/bus.conf" <<EOF
<!DOCTYPE busconfig PUBLIC "-//freedesktop//DTD D-Bus Bus Configuration 1.0//EN" "http://www.freedesktop.org/standards/dbus/1.0/busconfig.dtd">
<busconfig><type>session</type><listen>unix:tmpdir=$d/runtime</listen><auth>EXTERNAL</auth><policy context="default"><allow send_destination="*" eavesdrop="true"/><allow eavesdrop="true"/><allow own="*"/></policy></busconfig>
EOF
/usr/bin/python3 "$repo/tests/noble-pagination/fixture.py" "$d/fixture.epub"
/usr/bin/python3 "$h/server.py" "$d" > "$d/server.log" 2>&1 & sp=$!; for i in {1..30}; do test -s "$d/server.log" && break; sleep .1; done; port=$(head -1 "$d/server.log")
export OPDS_OPEN_DIR="$d" XDG_DATA_DIRS="$d/private-data" HOME="$d/home" XDG_DATA_HOME="$d/data" XDG_CONFIG_HOME="$d/config" XDG_CACHE_HOME="$d/cache" XDG_RUNTIME_DIR="$d/runtime" GSETTINGS_SCHEMA_DIR="$d/root/usr/share/glib-2.0/schemas" GSETTINGS_BACKEND=keyfile GIO_USE_VFS=local GTK_USE_PORTAL=0 GTK_A11Y=none ADW_DISABLE_PORTAL=1 GDK_DEBUG=no-portals LANG=C.UTF-8 SPEECHD_ADDRESS="unix_socket:$d/no-speech.sock" SPEECHD_CMD=/bin/true OPDS_FIXTURE_PORT="$port"
xvfb-run -a dbus-run-session --config-file="$d/bus.conf" -- timeout 60s gjs-console -m "$d/launch.js" > "$d/app.log" 2>&1 || { tail -40 "$d/app.log"; exit 1; }
grep 'CATALOG_OPEN' "$d/app.log"
/usr/bin/python3 "$h/check.py" "$d"
