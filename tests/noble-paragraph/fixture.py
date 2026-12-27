"""Original tiny synthetic EPUB with distinguishable spoken paragraphs."""
import sys,zipfile
from pathlib import Path
p=Path(sys.argv[1])
chapters=[
 ['ALPHA first paragraph. One original sentence.','BRAVO second paragraph. Another original sentence.','CHARLIE third paragraph. A third sentence.'],
 [],
 ['DELTA fourth paragraph. A chapter begins.','ECHO fifth paragraph. More original words.','FOXTROT sixth paragraph. The story ends.'],
]
with zipfile.ZipFile(p,'w') as z:
 z.writestr('mimetype','application/epub+zip',compress_type=zipfile.ZIP_STORED)
 z.writestr('META-INF/container.xml','<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="package.opf" media-type="application/oebps-package+xml"/></rootfiles></container>')
 z.writestr('package.opf','<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">foliate-paragraph</dc:identifier><dc:title>Paragraph test</dc:title><dc:language>en</dc:language></metadata><manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/><item id="c0" href="c0.xhtml" media-type="application/xhtml+xml"/><item id="c1" href="c1.xhtml" media-type="application/xhtml+xml"/><item id="c2" href="c2.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="c0"/><itemref idref="c1"/><itemref idref="c2"/></spine></package>')
 z.writestr('nav.xhtml','<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><head><title>Contents</title></head><body><nav epub:type="toc"><ol><li><a href="c0.xhtml">One</a></li><li><a href="c2.xhtml">Two</a></li></ol></nav></body></html>')
 for i,words in enumerate(chapters):
  z.writestr(f'c{i}.xhtml','<html xmlns="http://www.w3.org/1999/xhtml"><head><title>Chapter</title></head><body>'+''.join('<p>'+x+'</p>' for x in words)+'</body></html>')
