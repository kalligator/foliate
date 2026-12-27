from pathlib import Path
from PIL import Image
import sys, json, re, math

def rgb(s):
 return tuple(map(int,re.findall(r'\d+',s)[:3]))
def luminance(v):
 linear=[(x/255)/12.92 if x/255<=.04045 else ((x/255+.055)/1.055)**2.4 for x in v]
 return sum(a*b for a,b in zip(linear,(.2126,.7152,.0722)))
def contrast(a,b):
 x,y=luminance(a),luminance(b);return (max(x,y)+.05)/(min(x,y)+.05)
log=Path(sys.argv[1]);points=[json.loads(l.split('SYNTAX_COLORS ',1)[1]) for l in log.read_text().splitlines() if 'SYNTAX_COLORS ' in l]
assert len(points)==38,len(points)
colors=['keyword','literal','comment'];checks=[];mins=[];pixels=[]
for m in points:
 items=m['items'];assert all(items[x]['marked'] for x in colors),m
 assert not any(items[x]['marked'] for x in ['plain','prose','invisible']),m
 assert not items['unsafe']['adapted'],m
 assert m['cfi']==points[0]['cfi'] and m['text']=='const',m
 if not m['dark'] and rgb(m['body'])==(255,255,255):
  assert [items[x]['color'] for x in colors]==['rgb(255, 0, 0)','rgb(0, 136, 0)','rgb(224, 224, 224)'],m
  assert items['prose']['color']=='rgb(0, 0, 170)',m
  continue
 bg=rgb(m['body']);values=[rgb(items[x]['color']) for x in colors];ratios=[contrast(x,bg) for x in values]
 assert min(ratios)>=4.5,(m['theme'],m['dark'],ratios)
 assert len(set(values))==3,(m['theme'],m['dark'],values)
 assert items['plain']['color']==items['prose']['color']==items['unsafe']['color'],m
 mins.append(min(ratios));checks.append((m['theme'],m['dark']))
 if m['theme'] in ('solarized','gray'):
  im=Image.open(log.parent/f"{m['theme']}-{str(m['dark']).lower()}.png").convert('RGB')
  for name,color in zip(colors,values):
   t=items[name];x=m['offset']['x']+t['x'];y=m['offset']['y']+t['y'];crop=im.crop((math.floor(x),math.floor(y),math.ceil(x+t['w']),math.ceil(y+t['h'])))
   n=sum(sum((a-b)**2 for a,b in zip(px,color)) < 1000 for px in crop.getdata())
   assert n>=5,(m['theme'],m['dark'],name,n,color)
   pixels.append(n)
for name in colors+['plain','prose','invisible','unsafe']:
 assert points[0]['items'][name]['color']==points[-1]['items'][name]['color'],name
assert len(checks) in (35,38),len(checks)
assert len(pixels)==12,pixels
print(f'PASS: {len(checks)} forced theme states, unique syntax colors, minimum actual WebKit contrast {min(mins):.3f}:1, default round-trip; 12 actual screenshot token ink samples, minimum {min(pixels)} pixels, CFI preserved, explicit unsafe background and fake marker protected')
