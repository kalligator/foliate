"""Original synthetic OPDS 1.2/2.0 catalog with harmless security sentinels."""
import html
import http.server
import json

ATOM = 'application/atom+xml;profile=opds-catalog'
OPDS = 'application/opds+json'
PUBLICATION = 'application/opds-publication+json'
LINK = {'rel': 'http://opds-spec.org/acquisition/open-access', 'href': '/book.epub', 'type': 'application/epub+zip'}
JSON_BOOK = {'metadata': {'title': 'Synthetic JSON Description', 'description': '<p>VISIBLE JSON DESCRIPTION.</p>'}, 'links': [{'rel': 'self', 'href': '/book-json', 'type': PUBLICATION}, LINK]}
CONTENT = '<h2>VISIBLE ATOM DESCRIPTION</h2><p>Actual synthetic annotation body with bold <strong>MARKER TEXT</strong> and a link <a href="/relative">relative link</a>.</p><script>window.parent.postMessage("UNSAFE-SCRIPT","*")</script><img src="/blocked-image" onerror="window.parent.postMessage(\'UNSAFE-IMAGE\',\'*\')">'


class Handler(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        path = self.path.split('?')[0]
        print('REQUEST ' + path, flush=True)
        if path == '/opds-json':
            typ = OPDS
            body = json.dumps({'metadata': {'title': 'Synthetic Description Catalog'}, 'links': [{'rel': 'self', 'href': path, 'type': typ}], 'publications': [JSON_BOOK]})
        elif path == '/book-json':
            typ = PUBLICATION
            body = json.dumps(JSON_BOOK)
        elif path in ('/atom', '/atom-summary'):
            typ = ATOM
            description = f'<content type="html">{html.escape(CONTENT)}</content><summary>Fallback summary.</summary>' if path == '/atom' else '<summary type="text">VISIBLE PLAIN SUMMARY</summary>'
            body = f'<feed xmlns="http://www.w3.org/2005/Atom"><id>urn:synthetic:description:{path}</id><title>Annotation Fixture Catalog {path}</title><updated>2026-01-01T00:00:00Z</updated><link rel="self" href="{path}" type="{typ}"/><entry><id>urn:synthetic:book</id><title>Fixture Annotation Book</title><updated>2020-01-01T00:00:00Z</updated><author><name>Fixture Author</name></author>{description}<link rel="http://opds-spec.org/acquisition/open-access" href="/book.epub" type="application/epub+zip"/></entry></feed>'
        else:
            self.send_response(404)
            self.end_headers()
            return
        self.send_response(200)
        self.send_header('Content-Type', typ)
        self.end_headers()
        self.wfile.write(body.encode())

    def log_message(self, *_):
        pass


server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), Handler)
print(server.server_port, flush=True)
server.serve_forever()
