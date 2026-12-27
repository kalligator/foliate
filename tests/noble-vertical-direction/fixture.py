"""Original section-direction fixture (horizontal, vertical-rl, vertical-lr)."""
from pathlib import Path
import sys, zipfile
source, output=map(Path,sys.argv[1:])
with zipfile.ZipFile(source) as a, zipfile.ZipFile(output,'w') as b:
    for z in a.infolist():
        s=a.read(z.filename)
        if z.filename=='package.opf':
            s=s.replace(b'foliate-pagination',b'foliate-vertical-direction')
        if z.filename in [f'c{i}.xhtml' for i in range(4)]:
            i=int(z.filename[1]); mode=['horizontal-tb','vertical-rl','vertical-lr','horizontal-tb'][i]
            paragraphs=''.join(f'<p id="p{j}">MARKER_{j:02d} '+ 'A lamp shines by the sea. '*15+'</p>' for j in range(35))
            s=f'<html xmlns="http://www.w3.org/1999/xhtml" style="writing-mode:{mode}"><head><title>Direction {i}</title></head><body>{paragraphs}</body></html>'.encode()
        b.writestr(z,s)
