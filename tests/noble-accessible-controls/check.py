import gi,time,json
gi.require_version('Atspi','2.0');from gi.repository import Atspi
Atspi.init()
d=Atspi.get_desktop(0); print('APPS',d.get_child_count())

def walk(e,path='',depth=0):
 if depth>60:return
 try:
  role=e.get_role_name();name=e.get_name();desc=e.get_description();state=e.get_state_set();show=state.contains(Atspi.StateType.SHOWING);path=path+'/'+role
  relations=[]
  try:
   for rel in e.get_relation_set():
    relations.append({'role':str(rel.get_relation_type()),'targets':[rel.get_target(i).get_name() for i in range(rel.get_n_targets())]})
  except Exception:pass
  if role in ('push button','toggle button','menu button','button','check box','radio button','slider','text','entry','combo box') and (show or name in ('Right-click to reset','Speed','Pitch','Voice','Speech engine')): print('NODE',json.dumps({'path':path,'role':role,'name':name,'description':desc,'showing':show,'relations':relations}))
  for i in range(e.get_child_count()):
   x=e.get_child_at_index(i)
   if x:walk(x,path,depth+1)
 except Exception as e: print('ERR',str(e))
for i in range(d.get_child_count()):
 e=d.get_child_at_index(i);print('APP',e.get_name());walk(e)
