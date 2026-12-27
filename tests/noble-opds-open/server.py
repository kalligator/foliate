import http.server,json,sys
from pathlib import Path
root=Path(sys.argv[1]);epub=(root/'fixture.epub').read_bytes()
class Handler(http.server.BaseHTTPRequestHandler):
 def do_GET(self):
  if self.path=='/opds':
   typ='application/opds+json'; feed={'metadata':{'title':'Open Synthetic Catalog'},'links':[{'rel':'self','href':'/opds','type':typ}],'publications':[{'metadata':{'title':'Original fixture book'},'links':[{'rel':'http://opds-spec.org/acquisition/open-access','href':'/fixture.epub','type':'application/epub+zip'}]}]};data=json.dumps(feed).encode();self.send_response(200);self.send_header('Content-Type',typ);self.send_header('Content-Length',str(len(data)));self.end_headers();self.wfile.write(data);return
  if self.path=='/fixture.epub':
   self.send_response(200);self.send_header('Content-Type','application/epub+zip');self.send_header('Content-Disposition','attachment; filename="fixture.epub"');self.send_header('Content-Length',str(len(epub)));self.end_headers();self.wfile.write(epub);return
  self.send_error(404)
 def log_message(self,*a):pass
s=http.server.ThreadingHTTPServer(('127.0.0.1',0),Handler);print(s.server_port,flush=True);s.serve_forever()
