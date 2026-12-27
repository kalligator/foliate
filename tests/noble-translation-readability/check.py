import sys,json
from pathlib import Path
rows=[json.loads(l.split('TRANSLATE_METRIC ',1)[1]) for l in Path(sys.argv[1]).read_text().splitlines() if 'TRANSLATE_METRIC ' in l]
assert len(rows)==4
for m in rows:
    assert abs(m['payloadFont']-m['sourceSize'])<.1
    assert abs(m['font']-max(16,m['sourceSize']*m['zoom']))<.1,m
    assert abs(m['line']-m['font']*1.45)<.2
    assert m['scroll']<=m['client']+1 and m['outputWidth']<=m['client']+1
    assert m['headerBottom']<m['mainTop'] and m['mainBottom']<m['footerTop']
    assert m['scrollHeight']>m['mainHeight'] and m['scrollTop']>0
    assert m['bodyBg'].startswith('rgb(') and not m['bodyBg'].startswith('rgba(')
    assert 'X'*100 in m['output']
    print({k:m[k] for k in ('size','zoom','dark','font','client','scroll','scrollTop','bodyBg')})
print('PASS: selected reading font size including zoom, vertical scroll, no horizontal overflow or overlapping panel rectangles')
