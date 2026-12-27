from PIL import Image
from pathlib import Path
from collections import Counter
import sys,json,math
p=Path(sys.argv[1]);s=(p/'app.log').read_text();m=json.loads(next(l.split('NIGHT_HIGHLIGHT_COMPLETE ',1)[1] for l in s.splitlines() if 'NIGHT_HIGHLIGHT_COMPLETE ' in l));im=Image.open(p/'highlights.png').convert('RGB');bg=(255,255,255)
def simulate(c):return tuple(round(a*b) for a,b in zip(c,(1,.72,.10)))
def distance(a,b):return round(math.sqrt(sum((x-y)**2 for x,y in zip(a,b))),1)
results={}
for a in m['records']:
 x=m['offset']['x']+a['x'];y=m['offset']['y']+a['y'];crop=im.crop((math.floor(x),math.floor(y),math.ceil(x+a['w']),math.ceil(y+a['h'])));hist=Counter(crop.getdata());c=next((k for k,n in hist.most_common() if k[0]>=245 and k[1]>=180 and k[2]<245),None);assert c,(a,hist.most_common(5));results[a['color']]=dict(actual=c,normal_distance=distance(c,bg),warm_distance=distance(simulate(c),simulate(bg)))
print('Actual native light highlight pixel colors; approximate severe warm-filter simulation (not actual GNOME Night Light):',results);assert results['yellow']['warm_distance']<results['orange']['warm_distance'] and results['yellow']['warm_distance']<.2*results['yellow']['normal_distance'],results
print('OBSERVATION: yellow distinction collapses under model warm filter; orange remains more distinguishable. Original compositor settings not reproduced; no palette change.')
