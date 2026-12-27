"""Original synthetic EPUB: punctuation in actual native search result ranges."""
from pathlib import Path
import sys,zipfile
out=Path(sys.argv[1]);chapters=[('Start','<p>A quiet opening with ordinary words.</p>'),('Punctuation','<p>The original Alpha—<em>Beta</em>&#160;Gamma is visible.</p><p>Don’t hurry; “Amber–Blue” remains distinctive.</p><p>İxylophone stands alone. 3−2 is arithmetic.</p><p>One candle and several candles.</p>')]
with zipfile.ZipFile(out,'w') as z:
 z.writestr('mimetype','application/epub+zip',compress_type=zipfile.ZIP_STORED)
 z.writestr('META-INF/container.xml','<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="package.opf" media-type="application/oebps-package+xml"/></rootfiles></container>')
 z.writestr('package.opf','<package version="3.0" xmlns="http://www.idpf.org/2007/opf" unique-identifier="id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">synthetic-typographic-search</dc:identifier><dc:title>Original Typography Fixture</dc:title><dc:language>en</dc:language><meta property="dcterms:modified">2026-01-01T00:00:00Z</meta></metadata><manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/><item id="a" href="a.xhtml" media-type="application/xhtml+xml"/><item id="b" href="b.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="a"/><itemref idref="b"/></spine></package>')
 z.writestr('nav.xhtml','<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><head><title>Contents</title></head><body><nav epub:type="toc"><ol><li><a href="a.xhtml">Start</a></li><li><a href="b.xhtml">Punctuation</a></li></ol></nav></body></html>')
 for name,(title,body) in zip(['a','b'],chapters):z.writestr(name+'.xhtml',f'<html xmlns="http://www.w3.org/1999/xhtml" xml:lang="en"><head><title>{title}</title></head><body><h1>{title}</h1>{body}</body></html>')
