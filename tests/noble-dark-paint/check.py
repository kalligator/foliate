from pathlib import Path
from PIL import Image
from collections import Counter
import sys,json,math
p=Path(sys.argv[1]);metrics=[json.loads(l.split('DARK_PAINT ',1)[1]) for l in (p/'app.log').read_text().splitlines() if 'DARK_PAINT ' in l]; assert len(metrics)==42,len(metrics)
fail=[]
for m in metrics:
 im=Image.open(p/f"paint-{m['id']}.png").convert('RGB');o=m['offset'];r=m['rect'];v=m['viewport'];sx=o['w']/v['w'];sy=o['h']/v['h'];x0=round(o['x']+r['x']*sx);x1=round(o['x']+(r['x']+r['w'])*sx);y0=round(o['y']+r['y']*sy);y1=round(o['y']+(r['y']+r['h'])*sy)
 # Test exact final 12 native pixels of the rendered bottom/right edges;
 # report inner margin separately from the outer one-pixel compositor rim.
 crops=[im.crop((x0+2,y1-12,x1-2,y1)),im.crop((x1-12,y0+2,x1,y1-2))]
 counts=[sum(1 for px in c.getdata() if min(px)>=245) for c in crops]
 if any(counts):fail.append((m['theme'],m['zoom'],m['label'],counts,(x0,y0,x1,y1)))
print('Native screenshots',len(metrics),'white edge pixels',sum(sum(x[3]) for x in fail),'affected states',len(fail));print('DETAIL',fail[:8]);assert not fail,fail[:8];print('PASS: native dark viewport edge-pixel checks over 42 states')
