"""Generate an original, deterministic long EPUB for pagination tests."""
from pathlib import Path
import sys
import os
import zipfile
from PIL import Image,ImageDraw
from io import BytesIO

output = Path(sys.argv[1])
mixed = os.environ.get("NOBLE_PAGINATION_SCENARIO") == "mixed"
chapters = ["ALPHA CHAPTER", "BRAVO CHAPTER", "CHARLIE CHAPTER", "DELTA CHAPTER"]
with zipfile.ZipFile(output, "w") as archive:
    archive.writestr("mimetype", "application/epub+zip", compress_type=zipfile.ZIP_STORED)
    archive.writestr("META-INF/container.xml", '<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="package.opf" media-type="application/oebps-package+xml"/></rootfiles></container>')
    items = "".join(f'<item id="c{i}" href="c{i}.xhtml" media-type="application/xhtml+xml"/>' for i in range(len(chapters)))
    spine = "".join(f'<itemref idref="c{i}"/>' for i in range(len(chapters)))
    archive.writestr("package.opf", f'<package version="3.0" xmlns="http://www.idpf.org/2007/opf" unique-identifier="id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">synthetic-cover-firstpaint</dc:identifier><dc:title>Native Cover First Paint Fixture</dc:title><dc:language>en</dc:language><meta property="dcterms:modified">2026-01-01T00:00:00Z</meta></metadata><manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/><item id="cover" href="cover.xhtml" media-type="application/xhtml+xml"/><item id="art" href="cover.png" media-type="image/png" properties="cover-image"/>{items}</manifest><spine><itemref idref="cover"/>{spine}</spine></package>')
    links = '<li><a href="cover.xhtml">Cover</a></li>' + "".join(f'<li><a href="c{i}.xhtml">{name}</a></li>' for i, name in enumerate(chapters))
    archive.writestr("nav.xhtml", f'<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><head><title>Contents</title></head><body><nav epub:type="toc"><ol>{links}</ol></nav></body></html>')
    for i, name in enumerate(chapters):
        paragraphs = "".join(f'<p>Chapter {i+1}, paragraph {j+1}. A steady reading surface should show complete columns. The observer notes the size of the viewport, the spread count, and the alignment of the rendered frame. Each paragraph is long enough to wrap across several lines. Moving to a new page or chapter must not change its typography or crop the visible text.</p>' for j in range(220 if mixed and i == 0 else 1 if mixed else 72))
        # Long prose plus short sections reproduces the structure described in #1744.
        style = '<style>p {font-size:small;text-align:justify}</style>' if mixed else ''
        archive.writestr(f"c{i}.xhtml", f'<html xmlns="http://www.w3.org/1999/xhtml"><head><title>{name}</title>{style}</head><body><h1>{name}</h1>{paragraphs}</body></html>')

    im=Image.new('RGB',(480,700),(24,38,53));d=ImageDraw.Draw(im);d.rectangle((20,20,460,680),outline=(155,176,187),width=4);d.text((80,330),'ORIGINAL SYNTHETIC COVER',fill=(180,200,210));b=BytesIO();im.save(b,format='PNG');archive.writestr('cover.png',b.getvalue())
    archive.writestr('cover.xhtml','<html xmlns="http://www.w3.org/1999/xhtml"><head><title>COVER</title><style>body{margin:0;text-align:center} img{max-width:100%;max-height:92vh}</style></head><body><img src="cover.png" alt="Original cover"/></body></html>')
