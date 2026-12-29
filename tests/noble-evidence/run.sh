#!/usr/bin/env bash
# Portable public CI evidence: original synthetic fixtures and isolated profiles only.
set -euo pipefail
[[ $# == 2 && -f $1 ]] || { echo "Usage: $0 package.deb output-directory" >&2; exit 2; }
pkg=$(realpath "$1"); mkdir -p "$2"; out=$(realpath "$2")
repo=$(cd -- "$(dirname -- "$0")/../.." && pwd); cd "$repo"
d=$(mktemp -d); pid=''
trap '[[ -z $pid ]] || kill "$pid" 2>/dev/null || true' EXIT
mkdir -p "$d"/{home,data,config,cache,runtime}; chmod 700 "$d/runtime"
cp -a src/foliate-js "$d/renderer"
cat > "$d/renderer/review-full.html" <<'HTML'
<!doctype html><meta charset="utf-8"><script type="module">
let pass=0,fail=0; const orig=console.assert;console.assert=(v,...a)=>{if(v)pass++;else {fail++;orig(v,...a)}};
try {await import('./tests/noble-reliability-tests.js');await import('./tests/tests.js');console.log('SRCSET_FULL_COMPLETE',pass,fail)}
catch(e){console.error(e.message,e.stack);console.log('SRCSET_FULL_COMPLETE',pass,fail+1)}
</script>
HTML
# Observe completion rather than treating a silent timeout as a passing suite.
python3 - "$d/renderer" <<'PY'
from pathlib import Path
import sys
root=Path(sys.argv[1])
hook='<script>const log=console.log;console.log=(...args)=>{log(...args);if(typeof args[0]==="string"&&/^(SRCSET_FULL_COMPLETE|SERIES_METADATA_COMPLETE|FIXED_FIT_ZOOM_COMPLETE|PINCH_COMPLETE|OPDS_PUBLICATIONS_COMPLETE)(?:\\s|$)/.test(args[0]))document.title="foliate-gate-complete"}</script>'
for name in ['review-full.html','tests/noble-opds-publications.html','tests/noble-series-metadata.html','tests/noble-fixed-fitzoom.html','tests/noble-pdf-pinch.html']:
 p=root/name;s=p.read_text();i=s.index('<script');p.write_text(s[:i]+hook+s[i:])
PY
port=$(python3 -c 'import socket;s=socket.socket();s.bind(("127.0.0.1",0));print(s.getsockname()[1]);s.close()')
(cd "$d/renderer";exec python3 -m http.server "$port" --bind 127.0.0.1) >"$out/renderer-http.log" 2>&1 & pid=$!
sleep .3
for pair in 'full:review-full.html' 'opds:tests/noble-opds-publications.html' 'series:tests/noble-series-metadata.html' 'fitzoom:tests/noble-fixed-fitzoom.html' 'pdfcap:tests/noble-pdf-pinch.html';do
 tag=${pair%%:*};file=${pair#*:}
 HOME="$d/home" XDG_DATA_HOME="$d/data" XDG_CONFIG_HOME="$d/config" XDG_CACHE_HOME="$d/cache" XDG_RUNTIME_DIR="$d/runtime" GTK_A11Y=none GSETTINGS_BACKEND=memory xvfb-run -a dbus-run-session -- gjs -m tests/noble-media-overlay/runner.js "http://127.0.0.1:$port/$file" >"$out/renderer-$tag.log" 2>&1
 grep -E '_COMPLETE |RELIABILITY_(PASS|FAIL)' "$out/renderer-$tag.log" | tail -20
done
# Same established renderer gate as the native review; any failure fails CI.
python3 - "$out" <<'PY'
from pathlib import Path
import re,sys
out=Path(sys.argv[1])
checks={'full': [('SRCSET_FULL_COMPLETE',300),('NAMESPACE_IMAGE_COMPLETE',8),('RESOURCE_URL_COMPLETE',13),('TYPO_SEARCH_COMPLETE',44),('BOOK_BOUNDARY_COMPLETE',5),('ADAPTIVE_COLUMN_COMPLETE',15)],
'opds':[('OPDS_PUBLICATIONS_COMPLETE',14)],'series':[('SERIES_METADATA_COMPLETE',12)],'fitzoom':[('FIXED_FIT_ZOOM_COMPLETE',12)],'pdfcap':[('PINCH_COMPLETE',17)]}
for label,markers in checks.items():
 s=(out/f'renderer-{label}.log').read_text()
 for name,n in markers:
  result=re.search(rf'\b{name} (\d+) (\d+)',s)
  assert result and int(result[1])>=n and int(result[2])==0,(name,result)
s=(out/'renderer-full.log').read_text()
for name,n in [('SCROLLED_IMAGE_COMPLETE',8),('SCROLLED_DIRECTION_COMPLETE',24)]:
 r=re.search(rf'\b{name} (\d+)/(\d+)',s);assert r and int(r[1])==int(r[2]) and int(r[1])>=n,name
assert s.count('RELIABILITY_PASS')>=7 and 'RELIABILITY_FAIL' not in s
print('PASS: established renderer assertions and reliability cases')
PY
kill "$pid";pid=''
# Only copy logs and the synthetic rendered screenshots, never the temporary profiles.
KEEP_WORK=1 bash tests/noble-pagination/run.sh "$pkg" | tee "$out/pagination.log"
pagination_dir=$(sed -n 's/^Temporary test evidence: //p' "$out/pagination.log")
for zoom in 0.8 1.0 1.3;do
 cp "$pagination_dir/z$zoom/settled.png" "$out/pagination-$zoom.png"
 grep 'PAGINATION_METRIC ' "$pagination_dir/z$zoom/app.log" >"$out/pagination-$zoom-metrics.log"
done
bash tests/noble-media-overlay/run.sh "$pkg" candidate | tee "$out/media-lifecycle.log"
bash tests/noble-media-terminal/run.sh "$pkg" candidate | tee "$out/media-terminal.log"
bash tests/noble-media-gaps/run.sh "$pkg" candidate | tee "$out/media-gaps.log"
gaps_dir=$(sed -n 's/^Evidence: //p' "$out/media-gaps.log")
cp "$gaps_dir/selection.png" "$out/media-gaps.png"
bash tests/noble-media-gaps/run.sh "$pkg" candidate first-cue | tee "$out/media-first-cue.log"
first_dir=$(sed -n 's/^Evidence: //p' "$out/media-first-cue.log")
cp "$first_dir/selection.png" "$out/media-first-cue.png"
for variant in missing ghost;do
 bash tests/noble-overlay-detection/run.sh "$pkg" candidate "$variant" | tee "$out/media-detection-$variant.log"
done
terminal_dir=$(sed -n 's/^Evidence: //p' "$out/media-terminal.log")
cp "$terminal_dir/selection.png" "$out/media-terminal.png"
bash tests/noble-media-selection/run.sh "$pkg" candidate | tee "$out/media-selection.log"
selection_dir=$(sed -n 's/^Evidence: //p' "$out/media-selection.log")
cp "$selection_dir/selection.png" "$out/media-selection.png"
bash tests/noble-tts/run.sh "$pkg" | tee "$out/ssip.log"
bash tests/noble-narration-space/run.sh "$pkg" | tee "$out/narration-space.log"
for mode in mixed basic-only saved-basic; do
  bash tests/noble-voice-picker/run.sh "$pkg" "$mode" | tee "$out/voice-picker-$mode.log"
done
bash tests/noble-fixed-speech/run.sh "$pkg" "$repo" | tee "$out/fixed-reflowed-speech.log"
bash tests/noble-hyphenation/run.sh "$pkg" candidate | tee "$out/hyphenation.log"
python3 tests/noble-localization/run.py "$pkg" | tee "$out/localization.log"
bash tests/noble-custom-themes/run.sh | tee "$out/custom-theme-loader.log"
bash tests/noble-custom-themes/run-native.sh "$pkg" | tee "$out/custom-theme-native.log"
bash tests/noble-palette-contrast/run.sh "$pkg" | tee "$out/palette-contrast.log"
python3 tests/noble-palette-contrast/verify-promotion.py "$pkg" "$out/palette-contrast.log" | tee "$out/palette-token-match.log"
bash tests/noble-webkit-auditing/run.sh | tee "$out/webkit-auditing.log"
bash tests/noble-system-appearance/run.sh "$pkg" | tee "$out/system-appearance.log"
bash tests/noble-adaptive-columns/run.sh "$pkg" | tee "$out/adaptive-columns-native.log"
bash tests/noble-reading-feedback/run.sh "$pkg" | tee "$out/reading-feedback.log"
bash tests/noble-sidebar-palette/run.sh "$pkg" | tee "$out/sidebar-palette.log"
bash tests/noble-reader-wheel/run.sh "$pkg" | tee "$out/reader-wheel.log"
bash tests/noble-opds-description/run.sh "$pkg" | tee "$out/opds-description.log"
description_dir=$(sed -n 's/^Evidence: //p' "$out/opds-description.log")
for picture in atom atom-summary opds-json; do cp "$description_dir/$picture.png" "$out/opds-description-$picture.png"; done
echo 'PASS: Noble public synthetic regression suite' | tee "$out/RESULT.txt"
