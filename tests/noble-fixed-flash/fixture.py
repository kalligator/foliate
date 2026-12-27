from pathlib import Path
from PIL import Image,ImageDraw
import sys,zipfile,io
p=Path(sys.argv[1]);colors=[(18,30,45),(35,18,40),(20,42,30),(38,30,15),(35,42,48),(17,22,55)]
objects=['<< /Type /Catalog /Pages 2 0 R >>','', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];ids=[]
for i,(r,g,b) in enumerate(colors):
 idx=len(objects)+1;ids.append(idx);stream=f'{r/255:.5f} {g/255:.5f} {b/255:.5f} rg 0 0 640 400 re f\n1 1 1 rg BT /F1 20 Tf 40 310 Td (Original dark page {i+1}) Tj ET\n';objects.append(f'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 640 400] /Resources << /Font << /F1 3 0 R >> >> /Contents {idx+1} 0 R >>');objects.append(f'<< /Length {len(stream)} >>\nstream\n{stream}endstream')
objects[1]='<< /Type /Pages /Kids ['+' '.join(f'{x} 0 R' for x in ids)+f'] /Count {len(ids)} >>';data='%PDF-1.4\n';offsets=[]
for i,obj in enumerate(objects,1):offsets.append(len(data));data+=f'{i} 0 obj\n{obj}\nendobj\n'
xref=len(data);data+=f'xref\n0 {len(objects)+1}\n0000000000 65535 f \n'+''.join(f'{x:010d} 00000 n \n' for x in offsets)+f'trailer\n<< /Size {len(objects)+1} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF\n';(p/'dark-flash.pdf').write_bytes(data.encode('ascii'))
with zipfile.ZipFile(p/'dark-flash.cbz','w') as z:
 for i,color in enumerate(colors):
  im=Image.new('RGB',(640,400),color);ImageDraw.Draw(im).text((40,60),f'Original dark comic {i+1}',fill='white');b=io.BytesIO();im.save(b,'PNG');z.writestr(f'{i+1:02d}.png',b.getvalue())
