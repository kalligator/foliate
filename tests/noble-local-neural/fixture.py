import sys,zipfile
from pathlib import Path
lang=sys.argv[2];out=Path(sys.argv[1]);
text=('The quiet room has an open window. A patient reader follows each sentence and pauses when the page settles. This passage is original synthetic text for narration testing. The voice should pronounce every word clearly without any distraction from other sounds.' if lang=='en' else 'Το ήσυχο δωμάτιο έχει ένα ανοιχτό παράθυρο. Ο αναγνώστης ακολουθεί κάθε πρόταση και σταματά όταν φτάνει στην τελευταία λέξη. Αυτό είναι πρωτότυπο κείμενο μόνο για τη δοκιμή αφήγησης. Μπορεί η φωνή να διαβάσει καθαρά κάθε πρόταση;')
lookahead=len(sys.argv)>3 and sys.argv[3]=='lookahead'
paragraphs=['The morning light drifted across the quiet room.', 'When the weather finally cleared, we walked along the old stone bridge and stopped to watch the small boats pass beneath the trees.', 'A different sentence begins with an entirely new idea.']*12 if lookahead else [text]*35
if lookahead: paragraphs=[f'{sentence} Paragraph {i+1}.' for i,sentence in enumerate(paragraphs)]
with zipfile.ZipFile(out,'w') as z:
 z.writestr('mimetype','application/epub+zip',compress_type=zipfile.ZIP_STORED)
 z.writestr('META-INF/container.xml','<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="package.opf" media-type="application/oebps-package+xml"/></rootfiles></container>')
 z.writestr('package.opf',f'<package version="3.0" xmlns="http://www.idpf.org/2007/opf" unique-identifier="id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">foliate-neural-{lang}</dc:identifier><dc:title>Native neural voice fixture</dc:title><dc:language>{lang}</dc:language><meta property="dcterms:modified">2026-01-01T00:00:00Z</meta></metadata><manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/><item id="c" href="c.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="c"/></spine></package>')
 z.writestr('nav.xhtml','<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><head><title>Contents</title></head><body><nav epub:type="toc"><ol><li><a href="c.xhtml">Start</a></li></ol></nav></body></html>')
 z.writestr('c.xhtml',f'<html xmlns="http://www.w3.org/1999/xhtml" xml:lang="{lang}" lang="{lang}"><head><title>Native neural voice fixture</title></head><body>'+''.join(f'<p>{paragraph}</p>' for paragraph in paragraphs)+'</body></html>')
