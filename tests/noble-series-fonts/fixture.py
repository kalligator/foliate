"""Original EPUB2 Calibre series example and plain text for font preferences."""
from pathlib import Path
import sys,zipfile
with zipfile.ZipFile(Path(sys.argv[1]),'w') as z:
    z.writestr('mimetype','application/epub+zip',compress_type=zipfile.ZIP_STORED)
    z.writestr('META-INF/container.xml','<container xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="package.opf" media-type="application/oebps-package+xml"/></rootfiles></container>')
    z.writestr('package.opf','<package xmlns="http://www.idpf.org/2007/opf" version="2.0" unique-identifier="id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">synthetic-series-ui</dc:identifier><dc:title>Native Series Fixture</dc:title><dc:language>en</dc:language><meta name="calibre:series" content="Original Series"/><meta name="calibre:series_index" content="2.5"/></metadata><manifest><item id="a" href="chapter.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="a"/></spine></package>')
    z.writestr('chapter.xhtml','<html xmlns="http://www.w3.org/1999/xhtml"><head><title>Fixture</title></head><body><p>Original reading text. The font family is intentionally unspecified.</p><p><span id="narrow">iiiiiiii</span> <span id="wide">WWWWWWWW</span></p><p id="author" style="font-family:serif">Publisher control.</p></body></html>')
