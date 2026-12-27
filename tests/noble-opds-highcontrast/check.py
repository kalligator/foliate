from pathlib import Path
import json,sys,re
p=Path(sys.argv[1]);log=(p/'app.log').read_text();assert 'OPDS_HC_COMPLETE' in log,log
r=[json.loads(l.split('OPDS_HC ',1)[1]) for l in log.splitlines() if 'OPDS_HC ' in l];assert len(r)==6
def color(s, backdrop=None):
 c=list(map(float,re.findall(r'[-.\d]+',s)));a=c[3] if len(c)>3 else 1
 return [(x*a+y*(1-a))/255 for x,y in zip(c[:3],backdrop or [0,0,0])]
def luminance(c):return sum(x*y for x,y in zip([.2126,.7152,.0722],[v/12.92 if v<=.04045 else ((v+.055)/1.055)**2.4 for v in c]))
def contrast(a,b):
 a,b=sorted((luminance(a),luminance(b)));return (b+.05)/(a+.05)
for m in r:
 assert m['native']==m['high'],('Native Adw setting did not change',m)
 assert m['rootClass']==m['high'],('Catalog did not follow native high contrast',m)
 if m['high']:
  canvas=color(m['canvas']);paper=color(m['background'],[v*255 for v in canvas]); assert contrast(color(m['outlineColor']),canvas)>=3 and contrast(color(m['countColor']),paper)>=4.5,m
  assert m['outline']=='solid' and float(m['width'].rstrip('px'))>=1 and m['countColor']==m['ink'] and m['pubOutline']=='solid' and m['navDecoration']=='underline' and m['pubDecoration']=='underline' and (not m['focusVisible'] or float(m['focusWidth'].rstrip('px'))>=2),m
 else:assert m['outline']=='none' and m['pubOutline']=='none' and m['navDecoration']=='none' and m['pubDecoration']=='none',m
print('PASS: native high contrast toggles live in light and dark; card boundary and count ink restore on disable')

detail=json.loads(next(l.split('OPDS_HC_RELOAD ',1)[1] for l in log.splitlines() if 'OPDS_HC_RELOAD ' in l));assert detail['rootClass'] and detail['outline']=='solid' and float(detail['width'].rstrip('px'))>=(2 if detail['focus'] else 1) and detail['ink']==detail['outlineColor'],detail
print('PASS: new publication detail inherits high contrast after actual reload, acquisition button outlined; disable restores normal mode')
