from pathlib import Path
from PIL import Image
import numpy as np,sys,json
p=Path(sys.argv[1]);points=[json.loads(l.split('COVER_ASPECT ',1)[1]) for l in (p/'app.log').read_text().splitlines() if 'COVER_ASPECT ' in l];assert len(points)==10,len(points)
for m in points:
 im=np.array(Image.open(p/f"cover-{m['id']}.png").convert('RGB')).astype(int);cl=np.array((222,37,48) if m['index']==0 else (31,116,218));mask=(np.abs(im-cl).max(axis=2)<=3);yy,xx=np.where(mask);assert len(xx)>100,(m,len(xx));w=xx.max()-xx.min()+1;h=yy.max()-yy.min()+1;ratio=w/h;print(m['width'],m['zoom'],m['index'],w,h,round(ratio,4),m['fit']);assert abs(ratio-2/3)<0.025,(m,w,h,ratio)
print('PASS: actual raster and SVG wrapper cover pixels retain 2:3 aspect ratio across 10 native viewport/zoom states')
