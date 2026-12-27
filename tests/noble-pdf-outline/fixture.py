import sys
from pathlib import Path
# Original two-page PDF, one container-style null destination and one valid destination.
t1='BT /F1 20 Tf 40 310 Td (ORIGINAL OUTLINE FIRST PAGE) Tj ET\n';t2='BT /F1 20 Tf 40 310 Td (ORIGINAL OUTLINE SECOND PAGE) Tj ET\n'
o=['<< /Type /Catalog /Pages 2 0 R /Outlines 8 0 R >>','<< /Type /Pages /Kids [3 0 R 5 0 R] /Count 2 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 640 400] /Resources << /Font << /F1 7 0 R >> >> /Contents 4 0 R >>',f'<< /Length {len(t1)} >>\nstream\n{t1}endstream','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 640 400] /Resources << /Font << /F1 7 0 R >> >> /Contents 6 0 R >>',f'<< /Length {len(t2)} >>\nstream\n{t2}endstream','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>','<< /Type /Outlines /First 9 0 R /Last 13 0 R /Count 5 >>','<< /Title (Container without destination) /Parent 8 0 R /Next 10 0 R >>','<< /Title (Missing named destination) /Parent 8 0 R /Prev 9 0 R /Next 11 0 R /Dest (NotPresent) >>','<< /Title (Invalid page reference) /Parent 8 0 R /Prev 10 0 R /Next 12 0 R /Dest [99 0 R /Fit] >>','<< /Title (Numeric destination) /Parent 8 0 R /Prev 11 0 R /Next 13 0 R /Dest [0 /Fit] >>','<< /Title (Valid destination) /Parent 8 0 R /Prev 12 0 R /Dest [5 0 R /Fit] >>']
s='%PDF-1.4\n';offsets=[]
for i,obj in enumerate(o,1):offsets.append(len(s));s+=f'{i} 0 obj\n{obj}\nendobj\n'
x=len(s);s+=f'xref\n0 {len(o)+1}\n0000000000 65535 f \n'+''.join(f'{a:010d} 00000 n \n' for a in offsets)+f'trailer\n<< /Size {len(o)+1} /Root 1 0 R >>\nstartxref\n{x}\n%%EOF\n';Path(sys.argv[1]).write_bytes(s.encode('ascii'))
