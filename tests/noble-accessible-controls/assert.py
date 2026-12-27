from pathlib import Path
import sys,json,gettext
p=Path(sys.argv[1]);lang=sys.argv[2];locale_dir=p/'root/usr/share/locale';t=gettext.translation('com.github.johnfactotum.Foliate',localedir=locale_dir,languages=[lang],fallback=True);_=t.gettext

def nodes(name):
 return [json.loads(l.split('NODE ',1)[1]) for l in (p/name).read_text().splitlines() if l.startswith('NODE ')]
def has(rows,role,label):
 return any(x['role']==role and x['name']==_(label) and x['showing'] for x in rows)
main=nodes('tree.log');narration=nodes('narration-tree.log');search=nodes('search-tree.log');annotations=nodes('annotations-tree.log');library=nodes('library-tree.log')
assert has(main,'slider','Reading progress slider with chapter marks'),main
for label in ['Previous paragraph','Play/Pause Narration','Next paragraph','Stop Narration','Narration']:
 assert has(main,'push button',label),(label,main)
for label in ['Speech engine','Voice']:
 row=next(x for x in narration if x['role']=='combo box' and x['name']==_(label) and x['showing']); assert any('LABELLED_BY' in relation['role'] and _(label) in relation['targets'] for relation in row['relations']),row
for label in ['Speed','Pitch']:
 row=next(x for x in narration if x['role']=='slider' and x['name']==_(label) and x['showing']);assert row['description']==_('Right-click to reset'),row
assert has(narration,'push button','Narration')
assert has(search,'text','Find in book…') and has(search,'push button','Search Options'),search
assert has(annotations,'text','Filter annotations…') or has(annotations,'entry','Filter annotations…'),annotations
assert has(library,'text','Search library…') or has(library,'entry','Search library…'),library
print(f'PASS: {lang} actual reader, narration, search, annotation and library accessible names, label relations and descriptions')
