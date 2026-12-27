import sys,json,pathlib
p=pathlib.Path(sys.argv[1]);forbidden=[]
for log in sorted(p.glob('z*/app.log')):
 lines=log.read_text().splitlines();samples=json.loads(next(l.split('FIRSTPAINT_COMPLETE ',1)[1] for l in lines if 'FIRSTPAINT_COMPLETE ' in l));first=[m for m in samples if m['first']];assert len(first)==6 and len(samples)>=30,(log,len(first),len(samples))
 bad=[m for m in samples if m['clips'] or abs(m['rootWidth']-m['size'])>2.5 or abs(m['rootHeight']-m['frameHeight'])>2.5];print(log.parent.name,len(samples),'visible RAF samples, first frames',len(first),'clipped/unsettled geometry',len(bad));forbidden.extend((log.parent.name,m) for m in bad)
assert not forbidden,forbidden[:8]
print('PASS: six repeated cover-to-text first visible frames per zoom, no observed clipped text or invalid layout; exact original book/platform not accessed')
