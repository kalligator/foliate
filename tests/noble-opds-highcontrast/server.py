import http.server, json
class Handler(http.server.BaseHTTPRequestHandler):
 def do_GET(self):
  title='Layout Synthetic Catalog'; typ='application/opds+json'
  rows=[{'title':'Browse science and public-domain mathematics', 'href':'/sub', 'type':typ, 'properties':{'numberOfItems':67}}, {'title':'A very long category name with many separate ordinary words used for responsive testing', 'href':'/sub', 'type':typ,'properties':{'numberOfItems':123456789}}, {'title':'UnbrokenLongCatalogTitleWithLettersThatShouldStillStayWithinTheContentCard', 'href':'/sub', 'type':typ}]
  feed={'metadata':{'title':title}, 'links':[{'rel':'self','href':'/opds','type':typ}, {'rel':'next','href':'/sub','type':typ}], 'navigation':rows, 'publications':[{'metadata':{'title':'Original fixture publication','author':[{'name':'Synthetic Author'}]},'links':[{'rel':'self','href':'/book','type':'application/opds-publication+json'},{'rel':'http://opds-spec.org/acquisition/open-access','href':'/fixture.epub','type':'application/epub+zip'}]}], 'facets':[{'metadata':{'title':'Filter by language'},'links':[{'title':'English', 'rel':'self','href':'/opds','type':typ}, {'title':'Ελληνικά', 'href':'/sub','type':typ}]}]}
  if self.path=='/book': feed=feed['publications'][0];typ='application/opds-publication+json'
  self.send_response(200);self.send_header('Content-Type',typ);self.end_headers();self.wfile.write(json.dumps(feed).encode())
 def log_message(self,*a):pass
s=http.server.ThreadingHTTPServer(('127.0.0.1',0),Handler);print(s.server_port,flush=True);s.serve_forever()
