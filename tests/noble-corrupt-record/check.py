from pathlib import Path
import json,sys
n=Path(sys.argv[1]);p=n/'data'/sys.argv[2]
assert (p/'corrupt-record.json').read_bytes()==b'{not valid JSON'
assert (p/'nonobject-record.json').read_bytes()==b'[]'
assert (p/'bad-annotations.json').read_text()==json.dumps({'metadata':{'identifier':'bad-annotations','title':'Broken list'},'annotations':{'bad':'shape'}})
assert (p/'bad-bookmarks.json').read_text()==json.dumps({'metadata':{'identifier':'bad-bookmarks','title':'Broken list'},'bookmarks':{'bad':'shape'}})
records=[json.loads(f.read_text()) for f in p.glob('foliate%3Asha256%3A*.json')]
assert {x['metadata']['identifier'] for x in records}=={'corrupt-record','nonobject-record','bad-annotations','bad-bookmarks'} and len(records)==4
assert all(x.get('lastLocation') for x in records)
assert json.loads((p/'legacy-valid.json').read_text())['metadata']['identifier']=='legacy-valid'
def metric(name,tag):
    return next(line.split(tag+' ',1)[1] for line in (n/name).read_text().splitlines() if tag+' ' in line)
for id in ['corrupt-record','nonobject-record','bad-annotations','bad-bookmarks']:
    a=json.loads(metric(id+'.log','CORRUPT_OPEN'));b=json.loads(metric(id+'-reopen.log','CORRUPT_OPEN'))
    assert a['key']==b['key'] and b['cfi']==metric(id+'.log','CORRUPT_END'),(a,b)
    x=json.loads(metric(id+'-reopen.log','CORRUPT_LIBRARY'));assert id not in x and b['key'] in x,x
assert json.loads(metric('legacy-valid.log','CORRUPT_OPEN'))['key']=='legacy-valid'
print('PASS: all four invalid records byte-preserved, no ghost library rows, exact fingerprint key and CFI across restart, valid legacy kept.')
