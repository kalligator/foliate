from pathlib import Path
from PIL import Image
from collections import Counter
import sys,json
p=Path(sys.argv[1]);lines=(p/'app.log').read_text().splitlines();result=json.loads(next(l.split('COVER_REPAIR_COMPLETE ',1)[1] for l in lines if 'COVER_REPAIR_COMPLETE ' in l));assert all(result.values()),result
cache=p/'cache/com.github.johnfactotum.Foliate';assert (cache/'valid.png').read_bytes()==(p/'valid-original.png').read_bytes();assert (cache/'link.png').is_symlink() and (p/'outside-cover-target').read_bytes()==b'intentionally invalid fixture target'
c=Counter(Image.open(p/'grid.png').convert('RGB').getdata());colors=[(230,35,55),(20,110,220),(20,180,90)];assert all(c[x]>1000 for x in colors);print('PASS: grid pixel proof', [c[x] for x in colors], 'valid cache and symlink unchanged')
