from pathlib import Path
from PIL import Image
import sys,json
d=Path(sys.argv[1])
rows=[json.loads(line.split('OVERLAY_METRIC ',1)[1]) for line in (d/'app.log').read_text().splitlines() if 'OVERLAY_METRIC ' in line]
assert len(rows)==3
transparent='rgba(0, 0, 0, 0)'
counts=[]
for m in rows:
    assert m['marked'] and not m['spoofed']
    assert m['container']['image'].startswith('url("blob:')
    assert m['layer']['bg']==transparent and m['ocr']['color']==transparent and m['ocr']['bg']==transparent
    assert m['visible']['color']=='rgb(255, 0, 0)'
    assert m['range']==m['roundTrip']=='SEARCHABLE INVISIBLE TEXT'
    if m['theme']=='solarized':
        assert m['normal']['color']!='rgb(255, 0, 0)' and m['plain']['color']!=transparent
    image=Image.open(d/f"{m['theme']}-{str(m['dark']).lower()}.png").convert('RGB')
    pixels=sum(1 for r,g,b in image.getdata() if abs(r-80)<=2 and abs(g-154)<=2 and abs(b-186)<=2)
    counts.append(pixels)
    assert pixels>10000,(m['theme'],m['dark'],pixels)
    print(m['theme'],m['dark'],'blue image pixels',pixels,'CFI',m['cfi'])
assert max(counts)-min(counts)<100
assert len({m['cfi'] for m in rows})==1
print('PASS: image visibility and exact text CFI across three schemes, normal prose override retained')
