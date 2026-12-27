from pathlib import Path
import sys, zipfile
n=7
sizes=[100,8300,0,500,1300,2200,40]
with zipfile.ZipFile(Path(sys.argv[1]),'w') as z:
    z.writestr('mimetype','application/epub+zip',compress_type=zipfile.ZIP_STORED)
    z.writestr('META-INF/container.xml','<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="package.opf" media-type="application/oebps-package+xml"/></rootfiles></container>')
    items=''.join(f'<item id="c{i}" href="c{i}.xhtml" media-type="application/xhtml+xml"/>' for i in range(n))
    spine=''.join(f'<itemref idref="c{i}"/>' for i in range(n))
    z.writestr('package.opf',f'<package version="3.0" xmlns="http://www.idpf.org/2007/opf" unique-identifier="id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">fixed-progress-regression</dc:identifier><dc:title>Fixed progress regression</dc:title><dc:language>en</dc:language><meta property="dcterms:modified">2026-01-01T00:00:00Z</meta><meta property="rendition:layout">pre-paginated</meta><meta property="rendition:spread">none</meta></metadata><manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>{items}</manifest><spine>{spine}</spine></package>')
    links=''.join(f'<li><a href="c{i}.xhtml">Page {i+1}</a></li>' for i in range(n))
    z.writestr('nav.xhtml',f'<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><head><title>Contents</title></head><body><nav epub:type="toc"><ol>{links}</ol></nav></body></html>')
    for i, size in enumerate(sizes):
        z.writestr(f'c{i}.xhtml',f'<html xmlns="http://www.w3.org/1999/xhtml"><head><title>Page {i+1}</title><meta name="viewport" content="width=500,height=700"/></head><body><p>Page {i+1}</p><!--{"x"*size}--></body></html>')
