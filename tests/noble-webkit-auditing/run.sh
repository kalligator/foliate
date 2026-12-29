#!/usr/bin/env bash
set -euo pipefail
here=$(cd -- "$(dirname -- "$0")" && pwd); root=$(cd "$here/../.." && pwd)
log=$(mktemp); trap 'rm -f -- "$log"' EXIT
GTK_A11Y=none xvfb-run -a gjs-console -m "$here/probe.js" "$root/src/webview.js" > "$log" 2>&1 || { cat "$log"; exit 1; }
grep WEBKIT_AUDITING_PASS "$log"
if grep -q 'webkit_settings_set_enable_hyperlink_auditing is deprecated' "$log"; then cat "$log"; exit 1; fi
