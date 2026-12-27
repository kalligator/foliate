from pathlib import Path
from PIL import Image
import sys,zipfile,json,io
p=Path(sys.argv[1]); app=sys.argv[2]; profile=p/'data'/app;cache=p/'cache'/app
rows=[('missing','Missing cover',(230,35,55)),('corrupt','Corrupt cover',(20,110,220)),('valid','Valid cover',(20,180,90)),('link','Linked invalid cover',(220,180,20))]
uris=[]
for ident,title,color in rows:
 f=p/(ident+'.epub');b=io.BytesIO();Image.new('RGB',(100,150),color).save(b,'PNG');png=b.getvalue()
 with zipfile.ZipFile(f,'w') as z:
  z.writestr('mimetype','application/epub+zip',compress_type=zipfile.ZIP_STORED)
  z.writestr('META-INF/container.xml','<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="package.opf" media-type="application/oebps-package+xml"/></rootfiles></container>')
  z.writestr('package.opf',f'<package version="3.0" xmlns="http://www.idpf.org/2007/opf" unique-identifier="id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">{ident}</dc:identifier><dc:title>{title}</dc:title><dc:language>en</dc:language><meta property="dcterms:modified">2026-01-01T00:00:00Z</meta></metadata><manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/><item id="c" href="c.xhtml" media-type="application/xhtml+xml"/><item id="cover" href="cover.png" media-type="image/png" properties="cover-image"/></manifest><spine><itemref idref="c"/></spine></package>')
  z.writestr('nav.xhtml','<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><head><title>Contents</title></head><body><nav epub:type="toc"><ol><li><a href="c.xhtml">Chapter</a></li></ol></nav></body></html>')
  z.writestr('c.xhtml',f'<html xmlns="http://www.w3.org/1999/xhtml"><head><title>{title}</title></head><body><p>Original synthetic cover fixture {ident}.</p></body></html>');z.writestr('cover.png',png)
 (profile/(ident+'.json')).write_text(json.dumps({'metadata':{'identifier':ident,'title':title}}));uris.append([ident,f.as_uri()])
 if ident=='corrupt':(cache/(ident+'.png')).write_bytes(b'not a PNG')
 if ident=='valid':
  (cache/(ident+'.png')).write_bytes(png)
  (p/'valid-original.png').write_bytes(png)
 if ident=='link':
  (p/'outside-cover-target').write_bytes(b'intentionally invalid fixture target')
  (cache/(ident+'.png')).symlink_to(p/'outside-cover-target')
(profile/'library/uri-store.json').write_text(json.dumps({'uris':uris}))
