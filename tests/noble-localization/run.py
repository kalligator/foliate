#!/usr/bin/env python3
"""Validate built message catalogs, including currently shipped menu labels."""
import gettext, pathlib, subprocess, sys, tempfile
pkg=pathlib.Path(sys.argv[1]).resolve(); repo=pathlib.Path(__file__).resolve().parents[2]
labels=['Show Selection Popup','Play/Pause Narration','Stop Narration','Previous paragraph','Next paragraph','Speech engine','Right-click to reset','Show Reading Marker','Keep Screen Awake When Maximized','Series']
with tempfile.TemporaryDirectory() as d:
 subprocess.run(['dpkg-deb','-x',str(pkg),d],check=True)
 for p in sorted((repo/'po').glob('*.po')):
  subprocess.run(['msgfmt','--check','-o','/dev/null',str(p)],check=True)
  mo=pathlib.Path(d)/'usr/share/locale'/p.stem/'LC_MESSAGES/com.github.johnfactotum.Foliate.mo'
  with mo.open('rb') as f: tr=gettext.GNUTranslations(f)
  for label in labels:
   assert tr.gettext(label)!=label,(p.stem,label)
  for label in ('Reading progress slider with chapter marks','Narration','Speech engine','Voice','Speed','Pitch','Find in book…','Filter annotations…','Search library…','Search Options'):
   assert label in tr._catalog and tr.gettext(label).strip(),(p.stem,label)
  for name in ['Linen','Copperplate','Jade','Blue Hour','Amethyst','Amber','Graphite']:
   assert name in tr._catalog and tr.gettext(name),(p.stem,name)
  stat=subprocess.run(['msgfmt','--statistics','-o','/dev/null',str(p)],check=True,capture_output=True,text=True,env={'LC_ALL':'C'})
  assert 'fuzzy' not in stat.stderr and 'untranslated' not in stat.stderr,(p.stem,stat.stderr)
  if p.stem=='el':
   assert tr.gettext('Pause/Resume Narration with Space')=='Παύση/συνέχιση αφήγησης με το πλήκτρο διαστήματος'
   assert tr.gettext('Use Space for active narration instead of turning pages')!='Use Space for active narration instead of turning pages'
   assert tr.gettext('Show Selection Popup')=='Εμφάνιση μενού επιλογής κειμένου'
   assert tr.ngettext('Imported %d book','Imported %d books',1)=='Εισήχθη %d βιβλίο'
   assert tr.ngettext('Imported %d book','Imported %d books',2)=='Εισήχθησαν %d βιβλία'
 print('PASS: all built locales contain localized selection, narration and reading labels; Greek plural and all locale catalog coverage verified')
