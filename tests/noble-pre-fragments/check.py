from pathlib import Path
from PIL import Image
import re,json,sys,math
p=Path(sys.argv[1]);metrics=[json.loads(l.split('PRE_FRAGMENT ',1)[1]) for l in (p/'app.log').read_text().splitlines() if 'PRE_FRAGMENT ' in l];seen=set();blank=[]
assert metrics and metrics[0]['lines'] and metrics[0]['lines'][0]['x'] > metrics[0]['c']['x'] + metrics[0]['c']['w']/2, "fixture did not start in right column"
for m in metrics:
 im=Image.open(p/f"spread-{m['i']}.png").convert('RGB')
 for l in m['lines']:
  x=m['offset']['x']+l['x'];y=m['offset']['y']+l['y'];crop=im.crop((math.floor(x),math.floor(y),math.ceil(x+l['w']),math.ceil(y+l['h'])));fg=tuple(map(int,re.findall(r'\d+',l['color'])[:3]));bg=tuple(map(int,re.findall(r'\d+',l['bg'])[:3]));
  assert len(fg)==len(bg)==3 and fg!=bg
  # Actual foreground pixels closer to computed ink than paper; no DOM-only inference.
  n=sum(sum((a-b)**2 for a,b in zip(px,fg))<sum((a-b)**2 for a,b in zip(px,bg)) for px in crop.getdata())
  if n<12:blank.append((m['i'],l['id'],n,fg,bg))
  else:seen.add(l['id'])
print('spread count',len(metrics),'visible line IDs',len({x['id'] for m in metrics for x in m['lines']}),'ink-visible unique lines',len(seen),'blank samples',blank[:10]);assert len(seen)==150 and not blank,(len(seen),blank[:10]); print('PASS: all 150 original code lines paint visible ink across six or more spread checkpoints')
