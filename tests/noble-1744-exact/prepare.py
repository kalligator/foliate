from pathlib import Path
import sys,subprocess,xml.etree.ElementTree as ET
root,probe=map(Path,sys.argv[1:]); app='com.github.johnfactotum.Foliate'; pref='/com/github/johnfactotum/Foliate';res=root/'usr/share'/app/f'{app}.gresource'; tmp=root/'instrument';tmp.mkdir(exist_ok=True); xml=ET.Element('gresources');g=ET.SubElement(xml,'gresource',prefix=pref)
for path in subprocess.check_output(['gresource','list',str(res)],text=True).splitlines():
 assert path.startswith(pref+'/'),path;name=path[len(pref)+1:];dest=tmp/name;dest.parent.mkdir(parents=True,exist_ok=True);data=subprocess.check_output(['gresource','extract',str(res),path]);dest.write_bytes(data);ET.SubElement(g,'file',compressed='true').text=name
p=tmp/'book-viewer.js';s=p.read_text();n='        else await this._view.next()\n    }\n    #onRelocate';assert s.count(n)==1;p.write_text(s.replace(n,'        else await this._view.next()\n'+probe.read_text()+'    }\n    #onRelocate'))
ET.ElementTree(xml).write(tmp/'gresource.xml',encoding='utf-8');subprocess.run(['glib-compile-resources',f'--sourcedir={tmp}',f'--target={res}',str(tmp/'gresource.xml')],check=True)
