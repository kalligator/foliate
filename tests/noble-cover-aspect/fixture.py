from pathlib import Path
from PIL import Image
import sys,zipfile,io
p=Path(sys.argv[1]);
with zipfile.ZipFile(p,'w') as z:
 z.writestr('mimetype','application/epub+zip',compress_type=zipfile.ZIP_STORED)
 z.writestr('META-INF/container.xml','<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="package.opf" media-type="application/oebps-package+xml"/></rootfiles></container>')
 z.writestr('package.opf','<package version="3.0" xmlns="http://www.idpf.org/2007/opf" unique-identifier="id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">synthetic-cover-ratio</dc:identifier><dc:title>Native Aspect Fixture</dc:title><dc:language>en</dc:language><meta property="dcterms:modified">2026-01-01T00:00:00Z</meta></metadata><manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/><item id="a" href="a.xhtml" media-type="application/xhtml+xml"/><item id="b" href="b.xhtml" media-type="application/xhtml+xml"/><item id="ia" href="a.png" media-type="image/png"/><item id="ib" href="b.png" media-type="image/png"/></manifest><spine><itemref idref="a"/><itemref idref="b"/></spine></package>')
 z.writestr('nav.xhtml','<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><head><title>Contents</title></head><body><nav epub:type="toc"><ol><li><a href="a.xhtml">Raster</a></li><li><a href="b.xhtml">SVG</a></li></ol></nav></body></html>')
 for name,color in [('a',(222,37,48)),('b',(31,116,218))]:
  b=io.BytesIO();Image.new('RGB',(100,150),color).save(b,'PNG');z.writestr(name+'.png',b.getvalue())
 z.writestr('a.xhtml','<html xmlns="http://www.w3.org/1999/xhtml"><head><title>Raster</title><style>body{margin:0}img{width:100%;height:100%;display:block}</style></head><body><img src="a.png" alt="Original red cover"/></body></html>')
 z.writestr('b.xhtml','<html xmlns="http://www.w3.org/1999/xhtml"><head><title>SVG</title><style>body{margin:0}svg{display:block;width:100%;height:100%}</style></head><body><svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 100 150" preserveAspectRatio="xMidYMid meet"><image x="0" y="0" width="100" height="150" xlink:href="b.png"/></svg></body></html>')
