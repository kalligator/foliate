from pathlib import Path
import json,sys
p=Path(sys.argv[1]); profile=p/'data'/sys.argv[2];mode=sys.argv[3]
assert 'IDENTITY_DONE' in (p/'app.log').read_text()
records={f.stem:json.loads(f.read_text()) for f in profile.glob('*.json')}
rows={r['metadata']['title']:r for r in records.values()}
print('Titles:',sorted(rows), 'records:',len(records))
if mode=='baseline':
    assert len(records)==2 and 'Alpha' not in rows and 'Legacy missing' not in rows
    print('BASELINE: actual imports overwrite distinct books and stale legacy metadata')
else:
    assert len(records)==7 and set(rows)=={'Alpha','Bravo','Charlie','Delta','Legacy missing','Echo','Foxtrot'},list(rows)
    assert rows['Alpha']['readingMarker']=={'column':1,'ratio':0.25,'section':0}
    assert rows['Legacy missing']['readingMarker']=={'column':2,'ratio':0.5,'section':0}
    assert all(rows[n]['metadata']['identifier']=='test-shared' for n in ('Alpha','Bravo','Delta'))
    assert all(rows[n]['sourceFingerprint'] for n in ('Alpha','Bravo','Charlie','Delta'))
    assert len({rows[n]['sourceFingerprint'] for n in ('Alpha','Bravo','Charlie','Delta')})==4
    assert 'IDENTITY_CONCURRENT_PASS' in (p/'app.log').read_text()
    assert rows['Echo']['sourceFingerprint']!=rows['Foxtrot']['sourceFingerprint']
    assert rows['Echo']['metadata']['identifier']==rows['Foxtrot']['metadata']['identifier']=='test-concurrent'
    from urllib.parse import unquote
    uris=dict(json.loads((profile/'library/uri-store.json').read_text())['uris'])
    key=lambda title:unquote(next(k for k,r in records.items() if r['metadata']['title']==title))
    assert uris[key('Bravo')].endswith('/b-moved.epub')
    assert uris[key('Legacy missing')].endswith('/missing.epub')
    print('PASS: collision isolation, moved content, stale legacy record, replaced file, original publisher identifiers and reading data')
