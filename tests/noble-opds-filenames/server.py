import http.server,json,sys
from pathlib import Path
root=Path(sys.argv[1]);epub=(root/'fixture.epub').read_bytes();pdf=(root/'fixture.pdf').read_bytes()
rel='http://opds-spec.org/acquisition/open-access'
rows=[('Original / reading fixture','/cors_get.php','application/epub+zip','application/epub+zip','cors_get.php',epub),('Keep provided name','/server-download','application/epub+zip','application/epub+zip','provided.epub',epub),('Generic PDF','/generic.php','application/pdf','application/octet-stream','generic.php',pdf),('Error page','/error.php','application/epub+zip','text/html','error.php',b'<!doctype html><title>Synthetic error</title>'),('Actual PDF','/actual.php','application/epub+zip','application/pdf','actual.php',pdf),('../όνομα / book','/sanitized.php','application/epub+zip','application/epub+zip','sanitized.php',epub),('漢'*300,'/long.php','application/epub+zip','application/epub+zip','long.php',epub),('Archive','/archive.zip','application/zip','application/zip','archive.zip',b'PK synthetic archive')]
class Handler(http.server.BaseHTTPRequestHandler):
 def do_GET(self):
  if self.path=='/opds':
   typ='application/opds+json'; feed={'metadata':{'title':'Naming Synthetic Catalog'},'links':[{'rel':'self','href':'/opds','type':typ}],'publications':[{'metadata':{'title':title},'links':[{'rel':rel,'href':href,'type':declared}]} for title,href,declared,actual,name,data in rows]};data=json.dumps(feed).encode();self.send_response(200);self.send_header('Content-Type',typ);self.send_header('Content-Length',str(len(data)));self.end_headers();self.wfile.write(data);return
  for title,href,declared,actual,name,data in rows:
   if self.path==href:
    self.send_response(200);self.send_header('Content-Type',actual);self.send_header('Content-Disposition',f'attachment; filename="{name}"');self.send_header('Content-Length',str(len(data)));self.end_headers();self.wfile.write(data);return
  self.send_error(404)
 def log_message(self,*a):pass
s=http.server.ThreadingHTTPServer(('127.0.0.1',0),Handler);print(s.server_port,flush=True);s.serve_forever()
