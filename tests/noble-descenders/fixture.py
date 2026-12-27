from pathlib import Path
import sys,zipfile,html
p=Path(sys.argv[1]);phrase='gypqj gypqj gypqj gypqj gypqj gypqj';
with zipfile.ZipFile(p,'w') as z:
 z.writestr('mimetype','application/epub+zip',compress_type=zipfile.ZIP_STORED)
 z.writestr('META-INF/container.xml','<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="package.opf" media-type="application/oebps-package+xml"/></rootfiles></container>')
 z.writestr('package.opf','<package version="3.0" xmlns="http://www.idpf.org/2007/opf" unique-identifier="id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">synthetic-descenders</dc:identifier><dc:title>Native Descender Fixture</dc:title><dc:language>en</dc:language><meta property="dcterms:modified">2026-01-01T00:00:00Z</meta></metadata><manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/><item id="c" href="c.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="c"/></spine></package>')
 z.writestr('nav.xhtml','<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><head><title>Contents</title></head><body><nav epub:type="toc"><ol><li><a href="c.xhtml">Glyphs</a></li></ol></nav></body></html>')
 z.writestr('c.xhtml',f'<html xmlns="http://www.w3.org/1999/xhtml"><head><title>Glyphs</title><style>body{{font-family:serif}} p{{line-height:1.1;font-size:26px;margin:0 0 30px}} p span{{font-family:serif;line-height:1.1;background:#ddd}}</style></head><body><p><span id="first">{phrase}</span><br/><span id="next">{phrase}</span></p><p><span id="single">{phrase}</span></p><p>Normal prose control.</p></body></html>')
