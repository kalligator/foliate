"""Generate original Persian-direction test prose from the synthetic EPUB skeleton."""
from pathlib import Path
import sys, zipfile, re
source, output=map(Path,sys.argv[1:])
with zipfile.ZipFile(source) as a, zipfile.ZipFile(output,'w') as b:
    for z in a.infolist():
        s=a.read(z.filename)
        if z.filename=='package.opf':
            s=s.replace(b'<package version',b'<package dir="rtl" version').replace(b'<spine>',b'<spine page-progression-direction="rtl">').replace(b'>en</dc:language>',b'>fa</dc:language>').replace(b'foliate-pagination',b'foliate-rtl-marginals')
        if z.filename.endswith('.xhtml'):
            s=s.decode().replace('<html xmlns=', '<html dir="rtl" xml:lang="fa" xmlns=',1)
            if z.filename.startswith('c'):
                s=re.sub(r'<p>.*?</p>', lambda m:'<p>این یک متن آزمایشی برای بررسی ترتیب ستون‌ها و شماره صفحات در یک کتاب راست به چپ است. هنگام خواندن هر صفحه باید متن به طور کامل و به ترتیب صحیح دیده شود. این جمله صرفاً برای آزمون محلی نوشته شده است.</p>',s)
            s=s.encode()
        b.writestr(z,s)
