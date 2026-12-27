import http.server,json
class Handler(http.server.BaseHTTPRequestHandler):
 requests=0
 def do_GET(self):
  Handler.requests+=1
  if Handler.requests==1:
   self.send_response(403);self.send_header('Content-Type','text/plain');self.end_headers();self.wfile.write(b'Forbidden');return
  body={'metadata':{'title':'Recovered synthetic catalog'},'links':[{'href':'/retry','rel':'self','type':'application/opds+json'}],'navigation':[{'title':'Recovered navigation','href':'/retry','type':'application/opds+json'}]}
  self.send_response(200);self.send_header('Content-Type','application/opds+json');self.end_headers();self.wfile.write(json.dumps(body).encode())
 def log_message(self,fmt,*args):print(fmt%args,flush=True)
s=http.server.ThreadingHTTPServer(('127.0.0.1',0),Handler);print(s.server_port,flush=True);s.serve_forever()
