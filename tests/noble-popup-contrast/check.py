from pathlib import Path
import sys,json,re
def parse(s):
    if s.startswith('color(srgb'):
        a=list(map(float,re.findall(r'[0-9.]+',s)));return a[:3]+[a[3] if len(a)>3 else 1]
    a=list(map(float,re.findall(r'[0-9.]+',s)));return [x/255 for x in a[:3]]+[a[3] if len(a)>3 else 1]
def blend(f,b,opacity=1):
    return [f[i]*f[3]*opacity+b[i]*(1-f[3]*opacity) for i in range(3)]+[1]
def lum(a):
    return sum(c*(x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4) for x,c in zip(a,(.2126,.7152,.0722)))
def ratio(a,b):
    x,y=sorted((lum(a),lum(b)));return (y+.05)/(x+.05)
rows=[];switches=[]
for line in Path(sys.argv[1]).read_text().splitlines():
    if 'POPUP_METRIC ' in line: rows.append(json.loads(line.split('POPUP_METRIC ',1)[1]))
    if 'POPUP_SWITCH ' in line: switches.append(json.loads(line.split('POPUP_SWITCH ',1)[1]))
assert len(rows)==6 and len(switches)==2
count=0
for m in rows:
    scheme='dark' if m['dark'] else 'light'
    assert m['appearance']==m['scheme']==scheme and m['output'].strip()
    if m['name']!='translate': assert m['state']=='loaded' and m['link'] and m['footerLink']
    bg=blend(parse(m['body']['bg']),m['gtkBg'])
    assert all(abs(bg[i]-m['gtkBg'][i])<.01 for i in range(3))
    ratios={}
    for k in ('body','link','footer','footerLink','header','example','dialog'):
        x=m.get(k)
        if x:
            b=blend(parse(x['bg']),bg)
            a=blend(parse(x['fg']),b,float(x['opacity']))
            v=ratio(a,b);ratios[k]=round(v,3)
            assert v>=4.5,(m['name'],scheme,k,v); count+=1
    print(m['name'],scheme,ratios)
for m in switches:
    assert m['mapped'] and m['appearance']==m['scheme']==m['want'],m
    bg=parse(m['bg']);fg=blend(parse(m['color']),bg)
    assert ratio(fg,bg)>=4.5
    count+=1
print(f'PASS: {count} contrast checks and two live native scheme changes')
