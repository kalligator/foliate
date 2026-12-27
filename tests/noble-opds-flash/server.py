import http.server,json,time,io,urllib.parse
from PIL import Image,ImageDraw
class Handler(http.server.BaseHTTPRequestHandler):
 def do_GET(self):
  u=urllib.parse.urlsplit(self.path);q=urllib.parse.parse_qs(u.query);batch=q.get('batch',['0'])[0]
  if u.path.startswith('/cover'):
   time.sleep(.25);im=Image.new('RGB',(140,200),(26,45,58));d=ImageDraw.Draw(im);d.rectangle((12,12,128,188),outline=(87,108,124),width=3);d.text((20,90),'ORIGINAL',fill=(160,185,196));b=io.BytesIO();im.save(b,format='PNG');data=b.getvalue();typ='image/png'
  else:
   typ='application/opds+json';feed={'metadata':{'title':'Synthetic Cover Catalog '+batch},'links':[{'rel':'self','href':'/opds?batch='+batch,'type':typ}],'navigation':[{'title':'Next catalog page','href':'/opds?batch='+str(int(batch)+1),'type':typ}],'publications':[{'metadata':{'title':'Original publication '+str(i),'author':[{'name':'Synthetic Author'}]},'links':[{'rel':'http://opds-spec.org/acquisition/open-access','href':'/no-download','type':'application/epub+zip'}],'images':[{'rel':'http://opds-spec.org/image/thumbnail','href':f'/cover{i}.png?batch={batch}','type':'image/png'}]} for i in range(4)]};time.sleep(.12);data=json.dumps(feed).encode()
  self.send_response(200);self.send_header('Content-Type',typ);self.send_header('Cache-Control','no-store');self.send_header('Content-Length',str(len(data)));self.end_headers();self.wfile.write(data)
 def log_message(self,*a):pass
s=http.server.ThreadingHTTPServer(('127.0.0.1',0),Handler);print(s.server_port,flush=True);s.serve_forever()
