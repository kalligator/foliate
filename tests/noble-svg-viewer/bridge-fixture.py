from pathlib import Path
from PIL import Image,ImageDraw
from io import BytesIO
import sys,zipfile
out=Path(sys.argv[1]);stripes=''.join(f'<rect x="{i}" y="0" width="0.5" height="32" fill="black"/>' for i in range(64));svg=f'<svg xmlns="http://www.w3.org/2000/svg" width="64" height="48" viewBox="0 0 64 48"><rect width="64" height="48" fill="white"/>{stripes}<rect x="0" y="32" width="32" height="16" fill="black"/></svg>'
raster=Image.new('RGB',(64,48),'white');d=ImageDraw.Draw(raster);d.rectangle((0,0,31,47),fill='black');buf=BytesIO();raster.save(buf,format='PNG')
with zipfile.ZipFile(out,'w') as z:
 z.writestr('mimetype','application/epub+zip',compress_type=zipfile.ZIP_STORED)
 z.writestr('META-INF/container.xml','<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="package.opf" media-type="application/oebps-package+xml"/></rootfiles></container>')
 z.writestr('package.opf','<package version="3.0" xmlns="http://www.idpf.org/2007/opf" unique-identifier="id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">synthetic-svg-bridge</dc:identifier><dc:title>Native SVG Bridge Fixture</dc:title><dc:language>en</dc:language><meta property="dcterms:modified">2026-01-01T00:00:00Z</meta></metadata><manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/><item id="c" href="c.xhtml" media-type="application/xhtml+xml"/><item id="vector" href="vector.svg" media-type="image/svg+xml"/><item id="raster" href="raster.png" media-type="image/png"/></manifest><spine><itemref idref="c"/></spine></package>')
 z.writestr('nav.xhtml','<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><head><title>Contents</title></head><body><nav epub:type="toc"><ol><li><a href="c.xhtml">Images</a></li></ol></nav></body></html>')
 z.writestr('c.xhtml','<html xmlns="http://www.w3.org/1999/xhtml"><head><title>Original synthetic images</title></head><body><p><img id="vector" src="vector.svg" alt="Vector"/> <img id="raster" src="raster.png" alt="Raster"/></p></body></html>')
 z.writestr('vector.svg',svg);z.writestr('raster.png',buf.getvalue())
