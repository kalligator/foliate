import socket,subprocess,os,time,pathlib,sys,json,threading,struct
import numpy as np
p=pathlib.Path(sys.argv[1]);server=os.environ['PULSE_SERVER']; assert server.startswith('unix:/tmp/foliate-piper-acoustic.')
assert '\tfoliate_test\t' in subprocess.check_output(['/usr/bin/pactl','list','short','sinks'],text=True)
text='A quiet room opens onto a garden. The afternoon is warm, and the reader follows the gentle rhythm of several clear sentences.'
s=socket.socket(socket.AF_UNIX);s.settimeout(45);s.connect(str(p/'speech.sock')); f=s.makefile('rb')
def response():
 lines=[]
 while True:
  x=f.readline().decode(errors='replace').rstrip('\r\n')
  if not x: raise RuntimeError('SSIP closed')
  lines.append(x)
  if len(x)>3 and x[3]==' ':return int(x[:3]),lines

def command(x):
 s.sendall((x+'\r\n').encode());
 while True:
  code,lines=response()
  if code>=700:continue
  if code>=400:raise RuntimeError('SSIP rejected '+x+' '+str(lines))
  return code,lines

for c in ['SET SELF CLIENT_NAME test:foliate:tts','SET SELF OUTPUT_MODULE piper-test','SET SELF LANGUAGE en-US','SET SELF SSML_MODE on','SET SELF NOTIFICATION ALL on']:
 print(c,command(c)[0],flush=True)

def sample(label,rate,pitch):
 for k,v in [('RATE',rate),('PITCH',pitch)]: assert command(f'SET SELF {k} {v}')[0]<400
 chunks=[]; c=subprocess.Popen(['/usr/bin/parec','--raw',f'--server={server}','--device=foliate_test.monitor','--rate=24000','--format=s16le','--channels=1','--latency-msec=20','--process-time-msec=10'],stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,bufsize=0)
 def read():
  while True:
   data=c.stdout.read(4096)
   if not data:break
   chunks.append(data)
 t=threading.Thread(target=read);t.start();time.sleep(.4);start=time.monotonic()
 try:
  code,reply=command('SPEAK');print('SPEAK response',code,reply,flush=True);assert 200<=code<300; s.sendall((f'<speak xml:lang="en-US">{text}</speak>\r\n.\r\n').encode()); begin=None;end=None
  while True:
   code,lines=response()
   if code==701:begin=time.monotonic()
   if code==702:end=time.monotonic();break
   if code>=400 and code<700:raise RuntimeError(str(lines))
  time.sleep(1)
 finally:c.terminate();c.wait();t.join()
 data=b''.join(chunks); (p/(label+'.raw')).write_bytes(data); x=np.frombuffer(data[:len(data)//2*2],'<i2').astype(np.float64); block=240; n=len(x)//block; env=np.sqrt((x[:n*block].reshape(n,block)**2).mean(axis=1));active=np.flatnonzero(env>max(120,env.max()*.028)); assert len(active)>5,(label,len(data),env.max());a,b=active[0],active[-1];gaps=np.diff(active);gap=max(gaps,default=1)*.01
 # Conservative voiced-frame F0 proxy, not a listening quality or exact pitch claim.
 pitches=[];y=x[a*block:(b+1)*block]; frame=960
 for i in range(0,len(y)-frame,480):
  u=y[i:i+frame];u=u-u.mean();rms=np.sqrt(np.mean(u*u));
  if rms<150:continue
  norm=[]
  for lag in range(50,340):
   q,z=u[:-lag],u[lag:];den=np.linalg.norm(q)*np.linalg.norm(z);norm.append(float(np.dot(q,z)/den) if den else 0)
  arr=np.asarray(norm);peak=arr.max()
  if peak<.70:continue
  indices=np.flatnonzero((arr[1:-1]>=arr[:-2])&(arr[1:-1]>=arr[2:])&(arr[1:-1]>=max(.70,.92*peak)))+1
  if len(indices):pitches.append(24000/(indices[0]+50))
 result={'label':label,'rate':rate,'pitch':pitch,'duration_s':round((b-a+1)*.01,2),'max_internal_silence_s':round(gap,2),'median_voiced_hz':round(float(np.median(pitches)),1) if pitches else None,'voiced_frames':len(pitches),'ssip_end_s':round(end-start,2),'peak':int(np.max(np.abs(x))),'capture_bytes':len(data)};print(json.dumps(result),flush=True);return result
results=[sample(*v) for v in [('neutral',0,0),('slow',-50,0),('fast',50,0),('low',0,-50),('high',0,50)]]
(p/'results.json').write_text(json.dumps(results,indent=2)); n,slow,fast,low,high=results
assert slow['duration_s']>n['duration_s']*1.15 and fast['duration_s']<n['duration_s']*.8,results
assert low['median_voiced_hz']<n['median_voiced_hz']*.85 and high['median_voiced_hz']>n['median_voiced_hz']*1.15,results
print('PASS: actual private Piper/SSIP acoustic rate and pitch changes measured; no hardware playback.',flush=True)
s.close()
