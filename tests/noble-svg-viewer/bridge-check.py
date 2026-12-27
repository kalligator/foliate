from pathlib import Path
from PIL import Image
import json,sys
p=Path(sys.argv[1]);log=(p/'app.log').read_text();assert 'SVG_NATIVE_COMPLETE' in log, log
m={x['label']:x for x in (json.loads(l.split('SVG_NATIVE ',1)[1]) for l in log.splitlines() if 'SVG_NATIVE ' in l)}
for which in ('vector','raster'):
 for stage,w,h in [('zoom',192,144),('rotated',144,192),('minimum',16,12),('restored',64,48)]:
  x=m[which+'-'+stage];assert (x['iw'],x['ih'])==(w,h),x
  if stage=='zoom':assert not x['zoomIn'],x
x=m['vector-zoom'];i=Image.open(p/'vector-zoom.png').convert('L');row=[i.getpixel((round(x['x'])+k,round(x['y'])+15)) for k in range(3,189)];black=sum(v<=25 for v in row);white=sum(v>=230 for v in row);print('Native SVG fine stripes at zoom 3x: black',black,'white',white,'total',len(row));assert black>=35 and white>=35,'Viewer has upscaled already rasterized SVG, not rerendered vector'
x=m['raster-zoom'];i=Image.open(p/'raster-zoom.png').convert('L');assert i.getpixel((round(x['x'])+20,round(x['y'])+20))<25 and i.getpixel((round(x['x'])+170,round(x['y'])+20))>230,'raster control altered'
print('PASS: actual embedded SVG and PNG double-click; vector fine detail, raster pixels, 0.25/3 bounds, rotation and restore correct')
