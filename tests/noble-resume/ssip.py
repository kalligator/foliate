import re,socket,sys,time,json,xml.etree.ElementTree as ET
s=socket.socket(socket.AF_UNIX);s.bind(sys.argv[1]);s.listen(5)
c,_=s.accept();speaking=False;count=0;body=[];stage=sys.argv[2]
ns='{http://www.w3.org/2001/10/synthesis}'
def statement(root):return ''.join(root.itertext()).strip()
with c,c.makefile('rb') as f:
 while True:
  raw=f.readline()
  if not raw:break
  line=raw.decode(errors='replace').rstrip('\r\n')
  if speaking:
   if line=='.':
    count+=1;speaking=False;msg=str(123+count);r=ET.fromstring('\n'.join(body));marks=list(r.iter(ns+'mark'))
    print('UTTERANCE '+json.dumps({'count':count,'text':statement(r),'marks':[m.attrib['name'] for m in marks]}),flush=True)
    c.sendall(f'225-{msg}\r\n225 OK MESSAGE QUEUED\r\n'.encode());time.sleep(.07);c.sendall(f'701-{msg}\r\n701-1\r\n701 BEGIN\r\n'.encode())
    if (stage=='initial' and count==1) or stage=='checkpoint':
     assert len(marks)>1,marks; mark=marks[min(len(marks)-1,3)]; name=mark.attrib['name']; assert mark.tail,ET.tostring(r);print('REAL_MARK '+json.dumps({'name':name,'text':mark.tail}),flush=True);time.sleep(.15);c.sendall(f'700-{msg}\r\n700-1\r\n700-{name}\r\n700 INDEX MARK\r\n'.encode())
    if stage=='fixed' and count<=2:
     time.sleep(.25);c.sendall(f'702-{msg}\r\n702-1\r\n702 END\r\n'.encode())
    body=[]
   else:body.append(line)
   continue
  print(line,flush=True)
  if line=='LIST OUTPUT_MODULES':c.sendall(b'250-piper\r\n250 OK MODULE LIST SENT\r\n')
  elif line=='GET OUTPUT_MODULE':c.sendall(b'251-piper\r\n251 OK GET RETURNED\r\n')
  elif line=='LIST SYNTHESIS_VOICES':c.sendall(b'200-Neural Voice\ten\tnone\r\n200 OK\r\n')
  elif line=='SPEAK':c.sendall(b'202 OK RECEIVING DATA\r\n');speaking=True
  else:c.sendall(b'200 OK\r\n')
print('DISCONNECTED',flush=True)
