from pathlib import Path
import io,sys,wave,zipfile
out=Path(sys.argv[1])
buf=io.BytesIO()
with wave.open(buf,'wb') as w:
    w.setnchannels(1); w.setsampwidth(2); w.setframerate(8000); w.writeframes(b'\0'*(8000*12*2))
with zipfile.ZipFile(out,'w') as z:
    z.writestr('mimetype','application/epub+zip',compress_type=zipfile.ZIP_STORED)
    z.writestr('META-INF/container.xml','<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="package.opf" media-type="application/oebps-package+xml"/></rootfiles></container>')
    z.writestr('package.opf','''<package version="3.0" xmlns="http://www.idpf.org/2007/opf" unique-identifier="id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">synthetic-overlay-selection</dc:identifier><dc:title>Original test narration</dc:title><dc:language>en</dc:language><meta property="dcterms:modified">2026-01-01T00:00:00Z</meta><meta property="media:duration">00:00:12</meta><meta property="media:duration" refines="#smil">00:00:12</meta><meta property="media:active-class">active-cue</meta></metadata><manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/><item id="ch" href="ch.xhtml" media-type="application/xhtml+xml" media-overlay="smil"/><item id="smil" href="ch.smil" media-type="application/smil+xml"/><item id="audio" href="silence.wav" media-type="audio/wav"/></manifest><spine><itemref idref="ch"/></spine></package>''')
    z.writestr('nav.xhtml','<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><head><title>Contents</title></head><body><nav epub:type="toc"><ol><li><a href="ch.xhtml">Chapter</a></li></ol></nav></body></html>')
    z.writestr('ch.xhtml','<html xmlns="http://www.w3.org/1999/xhtml" lang="en"><head><title>Chapter</title><style>.active-cue { background: #ffe3a0; color: #202020; }</style></head><body><p id="a">ALPHA first timed sentence.</p><p id="b">Second cue <em>BRAVO</em> selected inside inline markup.</p><p id="unmatched">UNMATCHED has no recorded cue.</p></body></html>')
    z.writestr('ch.smil','<smil xmlns="http://www.w3.org/ns/SMIL" version="3.0"><body><seq><par><text src="ch.xhtml#a"/><audio src="silence.wav" clipBegin="0s" clipEnd="5s"/></par><par><text src="ch.xhtml#b"/><audio src="silence.wav" clipBegin="5s" clipEnd="12s"/></par></seq></body></smil>')
    z.writestr('silence.wav',buf.getvalue())
