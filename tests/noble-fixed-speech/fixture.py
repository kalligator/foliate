from pathlib import Path
import sys
texts=['COVER INTRODUCTION','LEFT ALPHA BRAVO CHARLIE DELTA ECHO FOXTROT','RIGHT SIGMA UNIQUE DELTA ECHO FOXTROT GOLF','NEXT FINAL TEXT']
# Original four-page PDF with simple text objects and no embedded actions.
objects=['<< /Type /Catalog /Pages 2 0 R >>','', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>']
ids=[]
for i,text in enumerate(texts):
    idx=len(objects)+1;ids.append(idx)
    stream=f'BT /F1 20 Tf 40 310 Td ({text}) Tj ET\n'
    objects.append(f'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 640 400] /Resources << /Font << /F1 3 0 R >> >> /Contents {idx+1} 0 R >>')
    objects.append(f'<< /Length {len(stream)} >>\nstream\n{stream}endstream')
objects[1]='<< /Type /Pages /Kids ['+' '.join(f'{x} 0 R' for x in ids)+f'] /Count {len(ids)} >>'
data='%PDF-1.4\n';offsets=[]
for i,obj in enumerate(objects,1):
    offsets.append(len(data));data+=f'{i} 0 obj\n{obj}\nendobj\n'
xref=len(data)
data+=f'xref\n0 {len(objects)+1}\n0000000000 65535 f \n'+''.join(f'{x:010d} 00000 n \n' for x in offsets)+f'trailer\n<< /Size {len(objects)+1} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF\n'
Path(sys.argv[1]).write_bytes(data.encode('ascii'))
