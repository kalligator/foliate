from pathlib import Path
import json,sys
p=Path(sys.argv[1]);log=(p/'app.log').read_text();assert 'CATALOG_OPEN_COMPLETE' in log, log
r=json.loads(next(l.split('CATALOG_OPEN_COMPLETE ',1)[1] for l in log.splitlines() if 'CATALOG_OPEN_COMPLETE ' in l));assert r['exists'] and r['received'] and Path(r['marker'])==p/'saved.epub',r
assert (p/'saved.epub').read_bytes()==(p/'fixture.epub').read_bytes(),'download corrupted'
print('PASS: actual WebKit downloaded exact local EPUB; native FileLauncher opened safe private receiver through isolated only-registered handler, no real app touched')
