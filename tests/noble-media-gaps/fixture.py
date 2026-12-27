"""Original synthetic EPUB: untimed sections mixed with valid recorded cues."""
from pathlib import Path
import sys, zipfile, io, wave
out=Path(sys.argv[1])
buf=io.BytesIO()
with wave.open(buf,'wb') as w:
    w.setnchannels(1); w.setsampwidth(2); w.setframerate(8000); w.writeframes(b'\0'*(8000*12*2))
sections=[('lead', ''), ('a','a'), ('plain',None), ('empty',''), ('unrelated','a'), ('b','b'), ('tail','')]
with zipfile.ZipFile(out,'w') as z:
    z.writestr('mimetype','application/epub+zip',compress_type=zipfile.ZIP_STORED)
    z.writestr('META-INF/container.xml','<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="package.opf" media-type="application/oebps-package+xml"/></rootfiles></container>')
    manifest=['<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>','<item id="audio" href="silence.wav" media-type="audio/wav"/>']
    spine=[];nav=[]
    for name,cue in sections:
        overlay=f' media-overlay="smil-{name}"' if cue is not None else ''
        manifest.append(f'<item id="{name}" href="{name}.xhtml" media-type="application/xhtml+xml"{overlay}/>')
        if cue is not None:
            manifest.append(f'<item id="smil-{name}" href="{name}.smil" media-type="application/smil+xml"/>')
            par=f'<par><text src="{cue}.xhtml#{cue}"/><audio src="silence.wav" clipBegin="0s" clipEnd="5s"/></par>' if cue else ''
            z.writestr(f'{name}.smil',f'<smil xmlns="http://www.w3.org/ns/SMIL" version="3.0"><body><seq>{par}</seq></body></smil>')
        spine.append(f'<itemref idref="{name}"/>')
        nav.append(f'<li><a href="{name}.xhtml">{name}</a></li>')
        z.writestr(f'{name}.xhtml',f'<html xmlns="http://www.w3.org/1999/xhtml" lang="en"><head><title>{name}</title><style>.active-cue {{ background: #ffe3a0; color: #202020; }}</style></head><body><p id="{name}">{name.upper()} synthetic chapter.</p></body></html>')
    z.writestr('package.opf','<package version="3.0" xmlns="http://www.idpf.org/2007/opf" unique-identifier="id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">synthetic-overlay-gaps</dc:identifier><dc:title>Original test narration gaps</dc:title><dc:language>en</dc:language><meta property="dcterms:modified">2026-01-01T00:00:00Z</meta><meta property="media:active-class">active-cue</meta></metadata><manifest>'+''.join(manifest)+'</manifest><spine>'+''.join(spine)+'</spine></package>')
    z.writestr('nav.xhtml','<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><head><title>Contents</title></head><body><nav epub:type="toc"><ol>'+''.join(nav)+'</ol></nav></body></html>')
    z.writestr('silence.wav',buf.getvalue())
