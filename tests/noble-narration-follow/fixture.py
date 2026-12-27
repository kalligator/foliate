"""Original long paragraphs for real cross-page spoken-range navigation."""
import zipfile,sys
from pathlib import Path
p=Path(sys.argv[1]);sentence='The quiet morning offers a place to pause before returning to the steady work of reading. Each small detail remains visible as a reader moves forward. '
with zipfile.ZipFile(p,'w') as z:
 z.writestr('mimetype','application/epub+zip',compress_type=zipfile.ZIP_STORED)
 z.writestr('META-INF/container.xml','<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="package.opf" media-type="application/oebps-package+xml"/></rootfiles></container>')
 z.writestr('package.opf','<package version="3.0" xmlns="http://www.idpf.org/2007/opf" unique-identifier="id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">foliate-narration-follow</dc:identifier><dc:title>Native narration follow fixture</dc:title><dc:language>en</dc:language><meta property="dcterms:modified">2026-01-01T00:00:00Z</meta></metadata><manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/><item id="ch" href="ch.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="ch"/></spine></package>')
 z.writestr('nav.xhtml','<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><head><title>Contents</title></head><body><nav epub:type="toc"><ol><li><a href="ch.xhtml">Start</a></li></ol></nav></body></html>')
 z.writestr('ch.xhtml','<html xmlns="http://www.w3.org/1999/xhtml" xml:lang="en"><head><title>Reading</title></head><body>'+''.join(f'<p>UNIT{i:02d}. {sentence*5}</p>' for i in range(1,9))+'</body></html>')
