from pathlib import Path
import json,sys
p=Path(sys.argv[1]);log=(p/'app.log').read_text();assert 'CATALOG_DOWNLOAD_COMPLETE' in log,log
r=json.loads(next(l.split('CATALOG_DOWNLOAD_COMPLETE ',1)[1] for l in log.splitlines() if 'CATALOG_DOWNLOAD_COMPLETE ' in l));print('Actual native suggestions:',r);assert [x['name'] for x in r[:6]]==['Original reading fixture.epub','provided.epub','Generic PDF.pdf','error.php','Actual PDF.pdf','όνομα book.epub'],r
assert r[6]['name'].endswith('.epub') and len(r[6]['name'].encode())<=205 and set(r[6]['name'][:-5])=={'漢'},r[6]
assert r[7]['name']=='archive.zip',r[7]
print('PASS: sane derived ebook filename, original valid filename, generic MIME fallback, HTML error not mislabeled, actual PDF type used')
