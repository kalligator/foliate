from pathlib import Path
import sys,zipfile,html
p=Path(sys.argv[1]);lines='\n'.join(f'<span id="line-{i:03d}">{html.escape(f"const sample_{i:03d} = check_value({i}, 42); // rendered test")}</span>' for i in range(1,151))
with zipfile.ZipFile(p,'w') as z:
 z.writestr('mimetype','application/epub+zip',compress_type=zipfile.ZIP_STORED)
 z.writestr('META-INF/container.xml','<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="package.opf" media-type="application/oebps-package+xml"/></rootfiles></container>')
 z.writestr('package.opf','<package version="3.0" xmlns="http://www.idpf.org/2007/opf" unique-identifier="id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">synthetic-pre-fragments</dc:identifier><dc:title>Native Pre Fragment Fixture</dc:title><dc:language>en</dc:language><meta property="dcterms:modified">2026-01-01T00:00:00Z</meta></metadata><manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/><item id="c" href="c.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="c"/></spine></package>')
 z.writestr('nav.xhtml','<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><head><title>Contents</title></head><body><nav epub:type="toc"><ol><li><a href="c.xhtml">Code</a></li></ol></nav></body></html>')
 z.writestr('c.xhtml',f'<html xmlns="http://www.w3.org/1999/xhtml"><head><title>Code</title><style>pre{{break-before:column;white-space:pre;line-height:1.45;font-size:17px}}span{{color:#268bd2}}</style></head><body><h1>Original code demonstration</h1><p>First column introduction deliberately precedes multi-page code.</p><pre><code>{lines}</code></pre><p>End of code.</p></body></html>')
