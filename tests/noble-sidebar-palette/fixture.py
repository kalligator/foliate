"""Short original EPUB with a four-row table of contents."""
import sys
import zipfile

with zipfile.ZipFile(sys.argv[1], 'w') as z:
    z.writestr('mimetype', 'application/epub+zip', compress_type=zipfile.ZIP_STORED)
    z.writestr('META-INF/container.xml', '<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="package.opf" media-type="application/oebps-package+xml"/></rootfiles></container>')
    items = ''.join(f'<item id="c{i}" href="c{i}.xhtml" media-type="application/xhtml+xml"/>' for i in range(1, 5))
    spine = ''.join(f'<itemref idref="c{i}"/>' for i in range(1, 5))
    z.writestr('package.opf', f'<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>Sidebar Palette Fixture</dc:title><dc:identifier id="id">sidebar-color-regression-fixture</dc:identifier><dc:language>en</dc:language><meta property="dcterms:modified">2026-12-29T00:00:00Z</meta></metadata><manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>{items}</manifest><spine>{spine}</spine></package>')
    links = ''.join(f'<li><a href="c{i}.xhtml">Chapter {i}: palette check</a></li>' for i in range(1, 5))
    z.writestr('nav.xhtml', f'<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><body><nav epub:type="toc"><ol>{links}</ol></nav></body></html>')
    for i in range(1, 5):
        z.writestr(f'c{i}.xhtml', f'<html xmlns="http://www.w3.org/1999/xhtml"><head><title>Chapter {i}</title></head><body><h1>Chapter {i}</h1><p>Native palette regression fixture. Only synthetic content.</p></body></html>')
