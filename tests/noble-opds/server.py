import http.server, base64, json, time
class Handler(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        path=self.path.split('?')[0]
        if path=='/auth' and self.headers.get('Authorization')!='Basic '+base64.b64encode(b'fixture:fixture-only').decode():
            self.send_response(401);self.send_header('WWW-Authenticate','Basic realm="Local synthetic fixture"');self.end_headers();print('AUTH_CHALLENGE',flush=True);return
        if path=='/denied':
            self.send_response(401);self.end_headers();return
        if path=='/bad':
            self.send_response(200);self.send_header('Content-Type','application/atom+xml');self.end_headers();self.wfile.write(b'<broken');return
        if path=='/html':
            self.send_response(200);self.send_header('Content-Type','text/html');self.end_headers();self.wfile.write(b'<!doctype html><html><head><link rel="alternate" type="application/atom+xml;profile=opds-catalog" href="/opds"></head><body>Catalog discovery</body></html>');return
        if path=='/slow': time.sleep(1.0)
        if path not in ('/opds','/auth','/leading','/slow'):
            self.send_response(404);self.end_headers();return
        title={'/auth':'Private Synthetic Catalog','/leading':'Whitespace Synthetic Catalog','/slow':'Canceled Synthetic Catalog'}.get(path,'Public Synthetic Catalog')
        if path=='/auth': print('AUTH_SUCCESS',flush=True)
        feed=f'<feed xmlns="http://www.w3.org/2005/Atom" xmlns:opds="http://opds-spec.org/2010/catalog"><id>urn:synthetic:{path}</id><title>{title}</title><updated>2020-01-01T00:00:00Z</updated><link rel="self" href="{path}" type="application/atom+xml;profile=opds-catalog;kind=acquisition"/><entry><id>urn:synthetic:book</id><title>Fixture Book</title><updated>2020-01-01T00:00:00Z</updated><author><name>Fixture Author</name></author><link rel="http://opds-spec.org/acquisition/open-access" href="/book.epub" type="application/epub+zip"/></entry></feed>'
        self.send_response(200);self.send_header('Content-Type','application/atom+xml;profile=opds-catalog');self.end_headers();self.wfile.write((('\ufeff\n  ' if path=='/leading' else '')+feed).encode())
    def log_message(self,*args): pass
httpd=http.server.ThreadingHTTPServer(('127.0.0.1',0),Handler)
print(httpd.server_port,flush=True);httpd.serve_forever()
