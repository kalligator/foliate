"""Original synthetic image-containing EPUB. No real book or user profile."""
from pathlib import Path
import subprocess
import sys
import zipfile
import struct
import zlib

output = Path(sys.argv[1])
base = output.with_name('base.epub')
subprocess.run([sys.executable, str(Path(__file__).parent.parent/'noble-pagination/fixture.py'), str(base)], check=True)
def png(w, h):
    def chunk(k, data):
        return struct.pack('!I', len(data)) + k + data + struct.pack('!I', zlib.crc32(k+data)&0xffffffff)
    return (b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('!2I5B', w,h,8,2,0,0,0))
            + chunk(b'IDAT', zlib.compress((b'\0'+b'\x50\x9a\xba'*w)*h)) + chunk(b'IEND', b''))
with zipfile.ZipFile(base) as a, zipfile.ZipFile(output, 'w') as b:
    for z in a.infolist():
        s=a.read(z.filename)
        if z.filename=='package.opf':
            s=s.replace(b'</manifest>', b'<item id="wide" href="wide.png" media-type="image/png"/><item id="tall" href="tall.png" media-type="image/png"/></manifest>').replace(b'foliate-pagination', b'foliate-scroll-history')
        if z.filename.startswith('c') and z.filename.endswith('.xhtml'):
            s=s.replace(b'</h1>', b'</h1><p><img src="wide.png" alt="wide fixture"/></p>',1)
            s=s.replace(b'</body>', b'<p><img src="tall.png" alt="tall fixture"/></p><p>END OF CHAPTER</p></body>')
        b.writestr(z,s)
    b.writestr('wide.png', png(1800,640))
    b.writestr('tall.png', png(420,1800))
base.unlink()
