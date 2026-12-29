#!/usr/bin/env bash
set -euo pipefail
here=$(cd -- "$(dirname -- "$0")" && pwd); root=$(cd "$here/../.." && pwd)
d=$(mktemp -d); trap 'rm -rf -- "$d"' EXIT; log="$d/probe.log"
mkdir -m 700 "$d/runtime"
XDG_RUNTIME_DIR="$d/runtime" GTK_A11Y=none NO_AT_BRIDGE=1 xvfb-run -a dbus-run-session -- gjs-console -m "$here/probe.js" "$root/src/webview.js" > "$log" 2>&1 || { cat "$log"; exit 1; }
grep WEBKIT_AUDITING_PASS "$log"
if grep -q 'webkit_settings_set_enable_hyperlink_auditing is deprecated' "$log"; then cat "$log"; exit 1; fi
