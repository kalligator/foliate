from pathlib import Path
import sys, json, zipfile, shutil, struct, zlib
p=Path(sys.argv[1]); profile=p/'data'/sys.argv[2]
def png(color):
    def chunk(t,v):
        return struct.pack('>I',len(v))+t+v+struct.pack('>I',zlib.crc32(t+v)&0xffffffff)
    return b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('>IIBBBBB',32,48,8,2,0,0,0))+chunk(b'IDAT',zlib.compress((b'\x00'+bytes(color)*32)*48))+chunk(b'IEND',b'')
def book(name, ident, title):
    with zipfile.ZipFile(p/name,'w') as archive:
        archive.writestr('mimetype','application/epub+zip',compress_type=zipfile.ZIP_STORED)
        archive.writestr('META-INF/container.xml','<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="package.opf" media-type="application/oebps-package+xml"/></rootfiles></container>')
        archive.writestr('package.opf',f'<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">{ident}</dc:identifier><dc:title>{title}</dc:title><dc:language>en</dc:language><meta property="dcterms:modified">2020-01-01T00:00:00Z</meta></metadata><manifest><item id="cover" href="cover.png" media-type="image/png" properties="cover-image"/><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/><item id="p" href="p.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="p"/></spine></package>')
        archive.writestr('cover.png',png((ord(title[0]),80,190)))
        archive.writestr('nav.xhtml','<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><head><title>Contents</title></head><body><nav epub:type="toc"><ol><li><a href="p.xhtml">Chapter</a></li></ol></nav></body></html>')
        archive.writestr('p.xhtml',f'<html xmlns="http://www.w3.org/1999/xhtml"><head><title>{title}</title></head><body><h1>{title}</h1><p>{title}: a synthetic passage for identity regression.</p></body></html>')
book('a.epub','test-shared','Alpha')
book('b.epub','test-shared','Bravo')
shutil.copyfile(p/'b.epub',p/'b-moved.epub')
book('c.epub','test-stale','Charlie')
book('d.epub','test-shared','Delta')
book('e.epub','test-concurrent','Echo')
book('f.epub','test-concurrent','Foxtrot')
(profile/'test-shared.json').write_text(json.dumps({'metadata':{'identifier':'test-shared','title':'Alpha'},'readingMarker':{'column':1,'ratio':0.25,'section':0}}))
(profile/'test-stale.json').write_text(json.dumps({'metadata':{'identifier':'test-stale','title':'Legacy missing'},'readingMarker':{'column':2,'ratio':0.5,'section':0}}))
(profile/'library/uri-store.json').write_text(json.dumps({'uris':[['test-shared',(p/'a.epub').as_uri()],['test-stale',(p/'missing.epub').as_uri()]]}))
