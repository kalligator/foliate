import socket, sys, time
s=socket.socket(socket.AF_UNIX); s.bind(sys.argv[1]); s.listen(5)
c,_=s.accept()
engine='espeak-ng-mbrola'; speaking=False; count=0
with c,c.makefile('rb') as f:
 while True:
  raw=f.readline()
  if not raw: break
  line=raw.decode(errors='replace').rstrip('\r\n')
  if speaking:
   if line=='.':
    count += 1
    time.sleep(.15); c.sendall(b'225-123\r\n225 OK MESSAGE QUEUED\r\n'); speaking=False; print('SPEECH_ACCEPTED',flush=True)
    if count == 2:
     time.sleep(.025); c.sendall(b'701-123\r\n701-1\r\n701 BEGIN\r\n'); time.sleep(.015); c.sendall(b'702-123\r\n702-1\r\n702 END\r\n'); print('INSTANT_END',flush=True)
   continue
  print(line,flush=True)
  if line=='LIST OUTPUT_MODULES': c.sendall(b'250-espeak-ng-mbrola\r\n250-piper\r\n250 OK MODULE LIST SENT\r\n')
  elif line=='GET OUTPUT_MODULE': c.sendall(('251-'+engine+'\r\n251 OK GET RETURNED\r\n').encode())
  elif line.startswith('SET SELF OUTPUT_MODULE '): engine=line.split()[-1]; c.sendall(b'200 OK\r\n')
  elif line=='LIST SYNTHESIS_VOICES': c.sendall(b'200-Neural Voice\ten\tnone\r\n200 OK\r\n' if engine=='piper' else b'200-Voice One\ten\tnone\r\n200 OK\r\n')
  elif line=='SPEAK': c.sendall(b'202 OK RECEIVING DATA\r\n'); speaking=True
  else: c.sendall(b'200 OK\r\n')
print('DISCONNECTED',flush=True)
