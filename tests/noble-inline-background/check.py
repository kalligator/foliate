from pathlib import Path
from PIL import Image
import re,json,sys,math,os
p=Path(sys.argv[1]);metrics=[json.loads(l.split('INLINE ',1)[1]) for l in (p/'app.log').read_text().splitlines() if 'INLINE ' in l]; assert len(metrics)==18
for m in metrics:
 im=Image.open(p/(m['index']+'.png')).convert('RGB');stats={}
 for l in m['arr']:
  x=m['offset']['x']+l['x'];y=m['offset']['y']+l['y'];crop=im.crop((math.floor(x),math.floor(y),math.ceil(x+l['w']),math.ceil(y+l['h'])));fg=tuple(map(int,re.findall(r'\d+',l['color'])[:3]));bg=tuple(map(int,re.findall(r'\d+',l['bg'])[:3]));assert fg!=bg and l['rects']==1,(m,l)
  ink=[]
  for yy in range(crop.height):
   n=sum(sum((a-b)**2 for a,b in zip(crop.getpixel((xx,yy)),fg))<sum((a-b)**2 for a,b in zip(crop.getpixel((xx,yy)),bg)) for xx in range(crop.width))
   if n:ink.append((yy,n))
  assert ink,(m['index'],l);stats[l['id']]={'count':sum(n for _,n in ink),'bottom':ink[-1][0]-ink[0][0],'height':crop.height,'inlineBg':l['inlineBg'],'font':l['font']}
 print(m['theme'],m['dark'],m['lineHeight'],round(stats['first']['count']/stats['single']['count'],3),round(stats['next']['count']/stats['single']['count'],3),stats['first']['bottom'],stats['single']['bottom'],stats['first']['inlineBg'],m['heading'])
 forced=m['dark'] or m['actualTheme'].lower()!='#ffffff'; conservative=bool(os.getenv('INLINE_CONDITIONAL') or os.getenv('INLINE_USER_CSS'))
 assert all(not x['marked'] for x in m['controls']),(m['controls'],m)
 assert all(x['bg']==m['arr'][0]['bg'] for x in m['controls']) if forced else m['controls'][0]['bg']!='rgba(0, 0, 0, 0)',m['controls']
 assert [x['style'] for x in m['heading']]==['normal','italic','normal'],m['heading']
 if forced:assert len({x['color'] for x in m['heading']})==1,m['heading']
 if forced and conservative:
  assert stats['first']['inlineBg']==m['arr'][0]['bg'],m
  if m['lineHeight']==1:assert stats['first']['count']/stats['single']['count']<.9,m
 else:
  assert stats['first']['inlineBg']=='rgba(0, 0, 0, 0)',m
  assert stats['first']['count']>=stats['single']['count']*.99 and stats['first']['bottom']>=stats['single']['bottom']-1,(m,stats)

print('PASS: 18 native CJK ink states, opaque and forged marker controls, semantic italic, conservative fallback where applicable.')
