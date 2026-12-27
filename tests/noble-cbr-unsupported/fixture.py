from pathlib import Path
from PIL import Image,ImageDraw
import zipfile,subprocess,sys
p=Path(sys.argv[1]); f=p/'001.png'; i=Image.new('RGB',(480,640),'navy');ImageDraw.Draw(i).rectangle((20,20,459,619), fill='orange');i.save(f)
subprocess.run(['rar','a','-idq','-ep',str(p/'sample.cbr'),str(f)],check=True);assert (p/'sample.cbr').read_bytes().startswith(b'Rar!')
with zipfile.ZipFile(p/'sample.cbz','w') as z:z.write(f,'001.png')
