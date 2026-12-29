"""Check the frozen approved palette against the package and native rendering."""
from pathlib import Path
import hashlib
import importlib.util
import json
import re
import subprocess
import sys
import tempfile

root=Path(__file__).resolve().parents[2]
spec=importlib.util.spec_from_file_location('promote',root/'contrib/promote-reading-palettes.py')
promote=importlib.util.module_from_spec(spec)
spec.loader.exec_module(promote)
manifest=json.loads((root/'docs/reading-palettes.json').read_text())
assert hashlib.sha256((root/'docs/reading-palettes.elyx').read_bytes()).hexdigest()==manifest['hsl_sha256']
expected=manifest['palettes']
assert promote.source_colors((root/'src/themes.js').read_text())==expected
assert promote.preview((root/'docs/reading-palettes.html').read_text(),expected)==(root/'docs/reading-palettes.html').read_text()
with tempfile.TemporaryDirectory() as d:
    subprocess.run(['dpkg-deb','-x',sys.argv[1],d],check=True)
    r=Path(d)/'usr/share/com.github.johnfactotum.Foliate/com.github.johnfactotum.Foliate.gresource'
    compiled=subprocess.check_output(['gresource','extract',str(r),'/com/github/johnfactotum/Foliate/themes.js'],text=True)
    assert promote.source_colors(compiled)==expected
print('PALETTE_TOKEN_MATCH 66/66 frozen-approved source, documentation and compiled package')
if len(sys.argv)>2:
    count=0
    def rgb(s):return '#'+''.join(f'{int(x):02x}' for x in re.findall(r'\d+',s)[:3])
    for line in Path(sys.argv[2]).read_text().splitlines():
        if 'CONTRAST_RESULT ' not in line:continue
        row=json.loads(line.split('CONTRAST_RESULT ',1)[1])
        if row['invert'] or row['theme'] not in expected:continue
        p=expected[row['theme']]['dark' if row['dark'] else 'light']
        assert {'fg':rgb(row['fg']),'bg':rgb(row['bgOuter']),'link':rgb(row['link'])}==p,row
        count+=3
    assert count==66,count
    print('PALETTE_NATIVE_MATCH 66/66 exact WebKit computed colors')
