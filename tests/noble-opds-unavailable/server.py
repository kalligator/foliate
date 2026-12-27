from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from io import BytesIO
from PIL import Image,ImageDraw
from urllib.parse import urlparse
img=Image.new('RGB',(120,180),'#236476'); ImageDraw.Draw(img).rectangle((15,15,104,164),outline='#ebdc9b',width=4); buf=BytesIO(); img.save(buf,format='PNG'); png=buf.getvalue()
kind='application/atom+xml;profile=opds-catalog;type=feed;kind=navigation'
group='<link rel="http://opds-spec.org/group" href="/mixed" type="application/atom+xml;profile=opds-catalog;type=feed" title="Mixed collection"/>'
nav='<entry><title>Browse collections</title><id>/sub</id><summary>Ordinary navigation category</summary><link rel="subsection" href="/sub" type="application/atom+xml;profile=opds-catalog"/></entry>'
def book(n,title,acq=False,cover=False):
 return f'<entry><title>{title}</title><id>urn:uuid:{n}</id><updated>2026-01-02T00:00:00Z</updated><author><name>Test Author</name></author><published>2026-01-01T00:00:00Z</published><summary>This is the full descriptive content of an original synthetic record, not a navigation category.</summary>'+ (f'<link href="/cover/{n}.png" type="image/png" rel="http://opds-spec.org/image/thumbnail"/>' if cover else '')+(f'<link href="/book/{n}.epub" type="application/epub+zip" rel="http://opds-spec.org/acquisition"/>' if acq else '')+'</entry>'
def feed(path,entries):
 return f'<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom" xmlns:dcterms="http://purl.org/dc/terms/"><title>Original synthetic Calibre-web catalog</title><id>urn:uuid:feed</id><updated>2026-01-02T00:00:00Z</updated><link href="{path}" type="{kind}" rel="self"/>'+''.join(entries)+'</feed>'
class Handler(BaseHTTPRequestHandler):
 def do_GET(self):
  p=urlparse(self.path).path
  if p.startswith('/cover/'): mime='image/png'; body=png
  elif p=='/sub': mime='application/atom+xml'; body=feed('/sub',[nav]).encode()
  else: mime='application/atom+xml'; body=feed('/opds',[book('1','Digital publication',True,True),book('2','Physical book with cover',False,True),book('3','Physical book without cover'),nav,book('4','Grouped physical publication',False,True).replace('</entry>',group+'</entry>'),nav.replace('Browse collections','Grouped navigation').replace('</entry>',group+'</entry>')]).encode()
  self.send_response(200); self.send_header('Content-Type',mime); self.end_headers(); self.wfile.write(body)
 def log_message(self,fmt,*args): print(fmt%args,flush=True)
s=ThreadingHTTPServer(('127.0.0.1',0),Handler); print(s.server_port,flush=True); s.serve_forever()
