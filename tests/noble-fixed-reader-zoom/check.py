from pathlib import Path
import json,sys
p=Path(sys.argv[1]);fmt=sys.argv[2];s='\n'.join((p/(x+'.app.log')).read_text() for x in ('initial','reopen'));assert 'FIXED_ZOOM_COMPLETE initial' in s and 'FIXED_ZOOM_COMPLETE reopen' in s,s
m={x['label']:x for x in (json.loads(l.split('FIXED_ZOOM ',1)[1]) for l in s.splitlines() if 'FIXED_ZOOM ' in l)};assert all(r['fixed'] for r in m.values()),m
size=lambda r:max(r['height']/r['hostH'],r['width']/r['hostW']);print('Native fixed page maximum viewport ratios:',{k:round(size(v),3) for k,v in m.items()})
for k in ('zoom','next','reopened'):assert abs(m[k]['z']-1.5)<.01 and size(m[k])/size(m['fit'])>=1.4 and abs(float(m[k]['fitZoom'])-1.5)<.01,m[k]
assert abs(size(m['reset'])-size(m['fit']))<.03 and abs(m['reset']['z']-1)<.01,m
assert max(abs(m['scroll']['scrollTop']),abs(m['scroll']['scrollLeft']))>0,m['scroll']
assert m['next']['index']!=m['fit']['index'],m
assert abs(m['numeric']['width']-m['numeric-independent']['width'])<.1 and abs(m['numeric']['height']-m['numeric-independent']['height'])<.1,m
assert abs(size(m['numeric-restore'])-size(m['fit']))<.03,m
if fmt=='pdf':assert m['zoom']['canvasW']>=1.35*m['fit']['canvasW'] and m['zoom']['canvasH']>=1.35*m['fit']['canvasH'],m
print('PASS: actual fixed '+fmt+' page exceeds fit size, scrolls, retains zoom on next/reopen, resets fit, numeric zoom independent'+('; PDF canvas resolution increases' if fmt=='pdf' else ''))
