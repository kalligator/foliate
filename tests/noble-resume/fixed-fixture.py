import sys,zipfile
out=sys.argv[1]
with zipfile.ZipFile(out,'w') as z:
 z.writestr('mimetype','application/epub+zip',compress_type=zipfile.ZIP_STORED)
 z.writestr('META-INF/container.xml','<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="package.opf" media-type="application/oebps-package+xml"/></rootfiles></container>')
 items=''.join(f'<item id="p{i}" href="p{i}.xhtml" media-type="application/xhtml+xml"/>' for i in range(4))
 spine=''.join(f'<itemref idref="p{i}" properties="page-spread-{"left" if i%2==0 else "right"}"/>' for i in range(4))
 z.writestr('package.opf',f'<package version="3.0" xmlns="http://www.idpf.org/2007/opf" unique-identifier="id" prefix="rendition: http://www.idpf.org/vocab/rendition/#"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">foliate-fixed-resume</dc:identifier><dc:title>Fixed layout resume probe</dc:title><dc:language>en</dc:language><meta property="dcterms:modified">2026-01-01T00:00:00Z</meta><meta property="rendition:layout">pre-paginated</meta><meta property="rendition:spread">both</meta></metadata><manifest>{items}</manifest><spine>{spine}</spine></package>')
 for i,name in enumerate(('ALPHA','BRAVO','CHARLIE','DELTA')):
  z.writestr(f'p{i}.xhtml',f'<html xmlns="http://www.w3.org/1999/xhtml"><head><title>{name}</title><meta name="viewport" content="width=600,height=800"/><style>html,body{{width:600px;height:800px;margin:0}}p{{font-size:30px}}</style></head><body><p>{name} PAGE SPOKEN TEST</p></body></html>')
