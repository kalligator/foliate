from pathlib import Path
from html.parser import HTMLParser
import json,sys
p=Path(sys.argv[1]);log=(p/'app.log').read_text();assert 'ANNOT_EXPORT_COMPLETE' in log, log
r=json.loads(next(l.split('ANNOT_EXPORT_NOTE ',1)[1] for l in log.splitlines() if 'ANNOT_EXPORT_NOTE ' in l));print('Note checks:',{k:v for k,v in r.items() if k!='expected'});assert r['startLines']==1 and r['visualWrap'] and r['closed'] and r['exact'],r
class Parser(HTMLParser):
 def __init__(self):super().__init__();self.bad=[];self.text=[];self.styles=[];self.classes=[];self.csp=[];self.sections=0
 def handle_starttag(self,tag,attrs):
  if tag in ('script','iframe','img','object','embed'):self.bad.append(tag)
  a=dict(attrs)
  if tag=='section':self.sections+=1
  if tag=='blockquote' and 'style' in a:self.styles.append(a['style'])
  if tag=='span' and 'class' in a:self.classes.append(a['class'])
  if tag=='meta' and a.get('http-equiv')=='Content-Security-Policy':self.csp.append(a.get('content',''))
  for key,val in attrs:
   if key.startswith('on'):self.bad.append(key)
 def handle_data(self,data):self.text.append(data)
a=Parser();a.feed((p/'export.html').read_text());print('Active tag/handler injection:',a.bad)
assert r['expected'] in '\n'.join(a.text),'HTML newline lost';assert json.loads((p/'export.json').read_text())['annotations'][0]['note']==r['expected'];assert r['expected'] in (p/'export.md').read_text() and r['expected'] in (p/'export.org').read_text();assert not a.bad,'Unsafe HTML export markup'

assert a.sections==7,a.sections
assert any('rgb(255,255,0)' in x.replace(' ','') for x in a.styles),a.styles
assert any('rgb(12,34,56)' in x.replace(' ','') for x in a.styles),a.styles
assert a.classes==['underline'],a.classes
assert a.csp and "default-src 'none'" in a.csp[0],a.csp
combined='\n'.join(a.text);assert 'Title <script>example</script> & text' in combined and '<img src=x onerror=bad> & text' in combined and 'unresolved <svg>' in combined and 'false' in a.text,combined
print('PASS: HTML is inert, valid color and underline styles preserved, all seven records rendered, raw unresolved values and exact note newlines retained; JSON unchanged.')
