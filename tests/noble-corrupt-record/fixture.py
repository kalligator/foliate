"""Original synthetic books and deliberately invalid local records."""
from pathlib import Path
import sys,json,zipfile,subprocess
n=Path(sys.argv[1]);record=n/'data'/sys.argv[2];record.mkdir(parents=True,exist_ok=True)
(record/'library').mkdir(exist_ok=True)
base=n/'book.epub'
subprocess.run([sys.executable,str(Path(__file__).parent.parent/'noble-pagination/fixture.py'),str(base)],check=True)
ids=['corrupt-record','nonobject-record','bad-annotations','bad-bookmarks','legacy-valid']
for ident in ids:
    with zipfile.ZipFile(base) as a,zipfile.ZipFile(n/f'{ident}.epub','w') as b:
        for z in a.infolist():
            s=a.read(z.filename)
            if z.filename=='package.opf': s=s.replace(b'foliate-pagination',ident.encode()).replace(b'Foliate Pagination Regression',ident.encode())
            b.writestr(z,s)
(record/'corrupt-record.json').write_bytes(b'{not valid JSON')
(record/'nonobject-record.json').write_bytes(b'[]')
(record/'bad-annotations.json').write_text(json.dumps({'metadata':{'identifier':'bad-annotations','title':'Broken list'},'annotations':{'bad':'shape'}}))
(record/'bad-bookmarks.json').write_text(json.dumps({'metadata':{'identifier':'bad-bookmarks','title':'Broken list'},'bookmarks':{'bad':'shape'}}))
(record/'legacy-valid.json').write_text(json.dumps({'metadata':{'identifier':'legacy-valid','title':'Legacy valid'},'readingMarker':{'column':1,'ratio':.2,'section':0}}))
(record/'library/uri-store.json').write_text(json.dumps({'uris':[[x,(n/f'{x}.epub').as_uri()] for x in ids]}))
