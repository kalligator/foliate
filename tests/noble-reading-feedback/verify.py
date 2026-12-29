"""Measure the actual unfocused narration selection and margin marker."""
from collections import Counter
import json
from pathlib import Path
import subprocess
import sys

p = Path(sys.argv[1])
expected_shift = float(sys.argv[2]) if len(sys.argv)>2 else 32

def rgb(h):
    return tuple(int(h[i:i+2],16) for i in (1,3,5))

def luminance(c):
    return sum(w*(x/255/12.92 if x/255<=.04045 else ((x/255+.055)/1.055)**2.4)
               for x,w in zip(c,[.2126,.7152,.0722]))

def contrast(a,b):
    lo,hi=sorted([luminance(a),luminance(b)])
    return (hi+.05)/(lo+.05)

count=0
below=0
for line in (p/'app.log').read_text().splitlines():
    if 'READING_FEEDBACK_CASE ' not in line:continue
    d=json.loads(line.split('READING_FEEDBACK_CASE ',1)[1])
    path=str(p/(d['key']+'.png'))
    w,h=map(int,subprocess.check_output(['identify','-format','%w %h',path],text=True).split())
    pixels=subprocess.check_output(['convert',path,'-depth','8','rgb:-'])
    assert len(pixels)==w*h*3
    def pixel(x,y):
        assert 0<=x<w and 0<=y<h,(x,y,w,h)
        i=(y*w+x)*3
        return tuple(pixels[i:i+3])
    x=d['x']+d['offset']['x'];y=d['y']+d['offset']['y']
    colors=Counter(pixel(px,py) for py in range(int(y+2),int(y+d['h']-2))
                   for px in range(int(x+4),int(x+d['w']-4)))
    paper=rgb(d['palette']['bg'])
    bg=colors.most_common(1)[0][0]
    assert colors[paper]>500 and bg!=paper, d
    ratio=contrast(paper,bg)
    if ratio<4.5:below+=1
    distance=d['x']-d['markerRight']
    expected=d['gap']/2+3-expected_shift
    assert abs(distance-expected)<2,(d['key'],distance,expected)
    assert 20<distance<50 if expected_shift>0 else 60<distance<80
    assert d['markerDisplay']=='block' and d['markerWidth']==12 and d['markerHeight']==18
    mx=d['markerRight']+d['offset']['x']
    my=d['markerTop']+d['offset']['y']
    marker=rgb(d['palette']['marker'])
    n=sum(all(abs(a-b)<=2 for a,b in zip(pixel(px,py),marker))
          for py in range(int(my),int(my+d['markerHeight']))
          for px in range(int(mx-d['markerWidth']),int(mx)))
    assert n>30,(d['key'],n)
    print(f'READING_FEEDBACK_PASS {d["key"]} marker gap {distance:.1f}px; existing inactive selection {ratio:.2f}:1 (advisory)')
    count+=1
assert count==24,count
print(f'READING_FEEDBACK_COMPLETE {count} marker cases; {below}/24 existing inactive selections below 4.5:1 (advisory, unchanged)')
