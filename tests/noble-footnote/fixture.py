from pathlib import Path
import sys, zipfile
p=Path(sys.argv[1])
with zipfile.ZipFile(p,'w') as z:
    z.writestr('mimetype','application/epub+zip',compress_type=zipfile.ZIP_STORED)
    z.writestr('META-INF/container.xml','<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="package.opf" media-type="application/oebps-package+xml"/></rootfiles></container>')
    z.writestr('package.opf','<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">test-footnote</dc:identifier><dc:title>Footnote Fixture</dc:title><dc:language>en</dc:language><meta property="dcterms:modified">2020-01-01T00:00:00Z</meta></metadata><manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/><item id="p" href="p.xhtml" media-type="application/xhtml+xml"/><item id="n" href="notes.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="p"/><itemref idref="n"/></spine></package>')
    header='<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><head><title>Fixture</title></head><body>'
    z.writestr('nav.xhtml',header+'<nav epub:type="toc"><ol><li><a href="p.xhtml">Chapter</a></li><li><a href="notes.xhtml">Notes</a></li></ol></nav></body></html>')
    z.writestr('p.xhtml',header+'<h1>Chapter</h1><p>Read the original sentence with <a id="ref" epub:type="noteref" href="notes.xhtml#note">note 2</a>.</p>'+''.join(f'<p>Chapter paragraph {i}. This is a deliberately long reading fixture with multiple pages and a stable location. We will not turn the underlying page when the note is open.</p>' for i in range(90))+'</body></html>')
    z.writestr('notes.xhtml',header+'<section id="note" epub:type="endnote"><h2>Long note</h2>'+''.join(f'<p>Note line {i}: This is a synthetic note, long enough to make scrolling necessary. The text is neutral and invented for this test.</p>' for i in range(55))+'<p><a id="back" href="p.xhtml#ref" epub:type="backlink">Back to chapter</a></p></section></body></html>')
