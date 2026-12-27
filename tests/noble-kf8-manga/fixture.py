"""Generate original KF8 colored panel fixture; no real books or media used."""
from io import BytesIO
from pathlib import Path
from PIL import Image, ImageDraw
import os, struct, subprocess, sys, zipfile

output = Path(sys.argv[1]).resolve()
epub, azw = output.with_suffix('.epub'), output.with_suffix('.azw3')
colors = [('red','teal'), ('orange','navy'), ('purple','yellow'), ('green','magenta')]
with zipfile.ZipFile(epub, 'w') as z:
    z.writestr('mimetype', 'application/epub+zip', compress_type=zipfile.ZIP_STORED)
    z.writestr('META-INF/container.xml', '<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="package.opf" media-type="application/oebps-package+xml"/></rootfiles></container>')
    items = ''.join(f'<item id="p{i}" href="p{i}.xhtml" media-type="application/xhtml+xml"/><item id="img{i}" href="img{i}.png" media-type="image/png"/>' for i in range(4))
    spine = ''.join(f'<itemref idref="p{i}"/>' for i in range(4))
    z.writestr('package.opf', f'<package version="3.0" xmlns="http://www.idpf.org/2007/opf" unique-identifier="id" prefix="rendition: http://www.idpf.org/vocab/rendition/#"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">synthetic-kf8-fixed-manga</dc:identifier><dc:title>Original Color Panel Fixture</dc:title><dc:language>en</dc:language><meta property="dcterms:modified">2026-01-01T00:00:00Z</meta><meta property="rendition:layout">pre-paginated</meta><meta property="rendition:spread">both</meta></metadata><manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>{items}</manifest><spine>{spine}</spine></package>')
    links = ''.join(f'<li><a href="p{i}.xhtml">Panel {i+1}</a></li>' for i in range(4))
    z.writestr('nav.xhtml', f'<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><head><title>Contents</title></head><body><nav epub:type="toc"><ol>{links}</ol></nav></body></html>')
    for i, (a, b) in enumerate(colors):
        im = Image.new('RGB', (600,800), a)
        draw = ImageDraw.Draw(im); draw.rectangle((300,0,599,799), fill=b)
        draw.rectangle((15,15,584,784),outline='white',width=4)
        draw.text((40,40),f'PANEL {i+1} A',fill='white'); draw.text((340,40),f'PANEL {i+1} B',fill='white')
        png=BytesIO(); im.save(png,format='PNG'); z.writestr(f'img{i}.png',png.getvalue())
        z.writestr(f'p{i}.xhtml', f'<html xmlns="http://www.w3.org/1999/xhtml"><head><title>Panel {i+1}</title><meta name="viewport" content="width=600,height=800"/><style>html,body {{margin:0;padding:0;width:600px;height:800px}} img {{display:block;width:600px;height:800px}}</style></head><body><img src="img{i}.png" alt="Original colored panel {i+1}"/></body></html>')
subprocess.run(['ebook-convert',str(epub),str(azw),'--margin-left','0','--margin-right','0','--margin-top','0','--margin-bottom','0'],env={**os.environ,'CALIBRE_CONFIG_DIRECTORY':str(output.parent/'calibre-config')},check=True,stdout=subprocess.DEVNULL)
# Calibre emits real KF8 text/images but drops the FXL flags. Insert EXTH 122
# and 126 in the existing record-zero padding, preserving all record offsets.
b=bytearray(azw.read_bytes())
u32=lambda off:struct.unpack_from('>I',b,off)[0]
r0,r1=u32(78),u32(86); m=r0+16; assert b[m:m+4]==b'MOBI' and u32(m+20)==8
exth=m+u32(m+4); assert b[exth:exth+4]==b'EXTH'
length,n=u32(exth+4),u32(exth+8); titleoff,titlelen=u32(m+68),u32(m+72); title=r0+titleoff
p=exth+12; types=[]
for _ in range(n):
    t,l=struct.unpack_from('>II',b,p); assert l>=8 and p+l<=exth+length; types.append(t); p+=l
assert 122 not in types and 126 not in types and p<=title and title+titlelen<r1
new=b''.join(struct.pack('>II',t,8+len(v))+v for t,v in [(122,b'true'),(126,b'600x800')])
new_end=p+len(new); new_title=(new_end+3)&~3; shift=new_title-title
assert shift>0 and title+titlelen+shift<r1 and not any(b[title+titlelen:r1])
name=bytes(b[title:title+titlelen]); b[p:new_title]=new+b'\0'*(new_title-new_end); b[new_title:new_title+titlelen]=name
struct.pack_into('>II',b,exth+4,new_end-exth,n+2); struct.pack_into('>I',b,m+68,new_title-r0)
assert len(b)==azw.stat().st_size
output.write_bytes(b)
