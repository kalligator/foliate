"""Original diagnostic image with selectable transparent overlay, not a real book."""
from pathlib import Path
import sys,subprocess,zipfile
p=Path(sys.argv[1])
base=p.with_name('source.epub')
subprocess.run([sys.executable,str(Path(__file__).parent.parent/'noble-scroll-history/fixture.py'),str(base)],check=True)
with zipfile.ZipFile(base) as a,zipfile.ZipFile(p,'w') as b:
    for z in a.infolist():
        s=a.read(z.filename)
        if z.filename=='package.opf': s=s.replace(b'foliate-scroll-history',b'foliate-overlay-colors')
        if z.filename=='c0.xhtml':
            s=s.replace(b'</h1>',b'</h1><div id="canvas-page" style="position:relative;width:100%;height:0;padding-top:100%;background-image:url(wide.png);background-size:100% 100%;background-repeat:no-repeat;"><div id="text-layer" style="position:absolute;background-color:transparent;left:0;top:0;width:100%;height:100%;"><span id="invisible-ocr" style="position:absolute;color:transparent;left:20%;top:20%;font-size:2vw">SEARCHABLE INVISIBLE TEXT</span><span id="visible-overlay" style="position:absolute;color:red;left:30%;top:50%">Visible label</span></div></div><p data-foliate-image-composite="" id="normal-text" style="color:red">Normal contrasting body text</p><div id="plain"><span id="plain-absolute" style="position:absolute;color:transparent">Unrelated invisible text</span></div>',1)
            s=s.replace(b'<p><img src="wide.png" alt="wide fixture"/></p>',b'').replace(b'<p><img src="tall.png" alt="tall fixture"/></p>',b'')
        b.writestr(z,s)
base.unlink()
