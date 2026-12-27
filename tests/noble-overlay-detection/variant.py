import re,sys,zipfile
from pathlib import Path
p=Path(sys.argv[1]);mode=sys.argv[2]
with zipfile.ZipFile(p) as z: files=[(i,z.read(i)) for i in z.infolist()]
with zipfile.ZipFile(p,'w') as z:
 for info,data in files:
  if info.filename=='package.opf':
   s=data.decode()
   if mode=='missing':
    s,n=re.subn(r'<meta property="media:duration"[^>]*>[^<]+</meta>','',s);assert n==2
   elif mode=='ghost':
    assert ' media-overlay="smil"' in s;s=s.replace(' media-overlay="smil"','')
   else:raise ValueError(mode)
   data=s.encode()
  z.writestr(info,data)
