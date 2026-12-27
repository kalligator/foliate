import re,socket,sys,time,json,xml.etree.ElementTree as ET
s=socket.socket(socket.AF_UNIX);s.bind(sys.argv[1]);s.listen(5);c,_=s.accept();speaking=False;count=0;body=[];mode=sys.argv[2];ns='{http://www.w3.org/2001/10/synthesis}'
with c,c.makefile('rb') as f:
 while True:
  raw=f.readline()
  if not raw:break
  line=raw.decode(errors='replace').rstrip('\r\n')
  if speaking:
   if line=='.':
    count+=1;speaking=False;msg=str(123+count);r=ET.fromstring('\n'.join(body));marks=list(r.iter(ns+'mark'));text=''.join(r.itertext()).strip();print('UTTERANCE',count,text[:16],flush=True)
    c.sendall(f'225-{msg}\r\n225 OK MESSAGE QUEUED\r\n'.encode());time.sleep(.07);c.sendall(f'701-{msg}\r\n701-1\r\n701 BEGIN\r\n'.encode())
    if mode=='marked-off' and count==1:
     assert len(marks)>90;mark=marks[-6].attrib['name'];time.sleep(.4);c.sendall(f'700-{msg}\r\n700-1\r\n700-{mark}\r\n700 INDEX MARK\r\n'.encode());print('REAL_MARK',mark,flush=True)
    if mode!='marked-off' and count<4:
     time.sleep(.65);c.sendall(f'702-{msg}\r\n702-1\r\n702 END\r\n'.encode())
    body=[]
   else:body.append(line)
   continue
  if line=='LIST OUTPUT_MODULES':c.sendall(b'250-piper\r\n250 OK MODULE LIST SENT\r\n')
  elif line=='GET OUTPUT_MODULE':c.sendall(b'251-piper\r\n251 OK GET RETURNED\r\n')
  elif line=='LIST SYNTHESIS_VOICES':c.sendall(b'200-Neural Voice\ten\tnone\r\n200 OK\r\n')
  elif line=='SPEAK':c.sendall(b'202 OK RECEIVING DATA\r\n');speaking=True
  else:c.sendall(b'200 OK\r\n')
print('DISCONNECTED',flush=True)
