#!/usr/bin/env bash
set -euo pipefail
here=$(cd -- "$(dirname -- "$0")" && pwd)
root=$(cd "$here/../.." && pwd)
d=$(mktemp -d); trap 'rm -rf -- "$d"' EXIT
export GTK_A11Y=none NO_AT_BRIDGE=1 GSETTINGS_BACKEND=keyfile
app=com.github.johnfactotum.Foliate
run(){
    runtime=$(mktemp -d "$d/runtime.XXXXXX"); chmod 700 "$runtime"
    XDG_RUNTIME_DIR="$runtime" XDG_CONFIG_HOME="$1" xvfb-run -a dbus-run-session -- gjs-console -m "$here/probe.js" "$root/src/themes.js" "$2"
}
run "$d/fresh" fresh
python3 - "$d/fresh/$app/themes/oled.json" <<'PY'
import json,sys
from pathlib import Path
p=Path(sys.argv[1]); data=json.loads(p.read_text()); data['label']='My OLED';data['dark']['fg']='#aabbcc';p.write_text(json.dumps(data))
PY
run "$d/fresh" edited
rm "$d/fresh/$app/themes/oled.json"
run "$d/fresh" deleted
mkdir -p "$d/existing/$app/themes"
python3 - "$d/existing/$app/themes" <<'PY'
import json,sys
from pathlib import Path
p=Path(sys.argv[1]); palette={'fg':'#dddddd','bg':'#101010','link':'#88ccff'}; t={'label':'My existing OLED','light':palette,'dark':palette};(p/'oled.json').write_text(json.dumps(t));(p/'valid.json').write_text(json.dumps(dict(t,label='Another')));(p/'broken.json').write_text('{');(p/'bad-color.json').write_text(json.dumps(dict(t,dark=dict(palette,bg='not a color'))));(p/'missing-role.json').write_text(json.dumps(dict(t,dark={'bg':'#000000'})))
PY
run "$d/existing" existing
mkdir -p "$d/blocked/$app"; touch "$d/blocked/$app/themes"
run "$d/blocked" blocked
