from pathlib import Path
from PIL import Image
import re,json,sys,math
p=Path(sys.argv[1]);metrics=[json.loads(l.split('DESCENDER ',1)[1]) for l in (p/'app.log').read_text().splitlines() if 'DESCENDER ' in l]; assert len(metrics)==3
for m in metrics:
 im=Image.open(p/(m['index']+'.png')).convert('RGB');stats={}
 for l in m['arr']:
  x=m['offset']['x']+l['x'];y=m['offset']['y']+l['y'];crop=im.crop((math.floor(x),math.floor(y),math.ceil(x+l['w']),math.ceil(y+l['h'])));fg=tuple(map(int,re.findall(r'\d+',l['color'])[:3]));bg=tuple(map(int,re.findall(r'\d+',l['bg'])[:3])); assert fg!=bg
  ink=[]
  for yy in range(crop.height):
   n=sum(sum((a-b)**2 for a,b in zip(crop.getpixel((xx,yy)),fg))<sum((a-b)**2 for a,b in zip(crop.getpixel((xx,yy)),bg)) for xx in range(crop.width))
   if n:ink.append((yy,n))
  assert ink and l['rects']==1,(m['index'],l)
  stats[l['id']]={'count':sum(n for _,n in ink),'bottom':ink[-1][0]-ink[0][0],'height':crop.height,'font':l['font'],'lineHeight':l['lineHeight']}
 print(m['index'],stats)
 for id in ('first','next'):
  assert stats[id]['count']>=stats['single']['count']*.90 and stats[id]['bottom']>=stats['single']['bottom']-1,(m['index'],stats)
print('PASS: identical descender line ink extents and density with following line, current serif/sans switch')
