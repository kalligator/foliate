import json,os,queue,subprocess,time,threading,sys,struct,collections
from pathlib import Path
d=Path(__file__).resolve().parent;trial=Path(os.environ.get('FOLIATE_NEURAL_TRIAL',str(d.parent)))
server=os.environ['PULSE_SERVER'];assert server.startswith('unix:/tmp/foliate-neural-audio.')
sink='foliate_test';assert '\tfoliate_test\t' in subprocess.check_output(['pactl','list','short','sinks'],text=True)
worker=Path(os.environ.get('TEST_WORKER',str(d/'worker.py'))); threads=os.environ.get('TEST_THREADS','2')
p=subprocess.Popen([str(trial/'.venv/bin/python'),str(worker),'--registry',str(trial/'provider-prototype/voices.json'),'--provider','kokoro-heart','--server',server,'--sink',sink,'--threads',threads],stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,text=True,bufsize=1)
q=queue.Queue();events=[];samples=collections.deque(maxlen=20000);lock=threading.Lock()
def reader():
 for l in p.stdout:
  e=json.loads(l);e['t']=time.monotonic();q.put(e)
threading.Thread(target=reader,daemon=True).start()
cap=subprocess.Popen(['/usr/bin/parec','--raw',f'--server={server}','--device=foliate_test.monitor','--rate=24000','--format=s16le','--channels=1','--latency-msec=20','--process-time-msec=10'],stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,bufsize=0)
def monitor():
 while b:=cap.stdout.read(960):
  peak=max((abs(x[0]) for x in struct.iter_unpack('<h',b[:len(b)//2*2])),default=0)
  with lock:samples.append((time.monotonic(),peak))
threading.Thread(target=monitor,daemon=True).start()
def send(**obj):p.stdin.write(json.dumps(obj)+'\n');p.stdin.flush()
def expect(event,id=None,timeout=45):
 end=time.monotonic()+timeout
 while time.monotonic()<end:
  e=q.get(timeout=max(.01,end-time.monotonic()));events.append(e)
  assert e['event'] not in ('ERROR','LOAD_ERROR','INVALID_REQUEST'),e
  if e['event']==event and (id is None or e.get('id')==id):return e['t']
 raise AssertionError(event)
def onset(after,timeout=15):
 end=time.monotonic()+timeout
 while time.monotonic()<end:
  with lock:
   x=next((t for t,peak in samples if t>=after and peak>160),None)
  if x is not None:return x
  time.sleep(.025)
 raise AssertionError('no monitor PCM')
a='The morning light drifted across the quiet room.'; b='When the weather finally cleared, we walked along the old stone bridge and stopped to watch the small boats pass beneath the trees.'; c='A different sentence begins with an entirely new idea.'
try:
 expect('READY'); t=time.monotonic();send(op='speak',id='first',text=a,lookaheadSSML='<speak>'+b+'</speak>');expect('BEGIN','first');first=onset(t)-t;end=expect('END','first');t=time.monotonic();send(op='speak',id='second',text=b);begin=expect('BEGIN','second');actual=onset(t)-t;expect('END','second');print(json.dumps({'worker':worker.name,'threads':threads,'firstMonitor':round(first,3),'nextBegin':round(begin-t,3),'nextMonitor':round(actual,3),'interParagraphGap':round(begin-end,3)}),flush=True)
 # Stop should prevent all prefetched sound; replacement must actually play, no stale END.
 send(op='speak',id='cancel',text=a+' '+b,lookaheadSSML='<speak>'+b+'</speak>');expect('BEGIN','cancel');stop=time.monotonic();send(op='stop');expect('CANCEL','cancel',timeout=3);expect('STOPPED',timeout=3);time.sleep(.65)
 with lock:assert not [x for x in samples if x[0]>stop+.25 and x[1]>160]
 assert not subprocess.check_output(['pactl','list','short','sink-inputs'],text=True).strip()
 send(op='speak',id='replacement',text=c);expect('BEGIN','replacement');expect('END','replacement');assert not any(e.get('id')=='cancel' and e['event']=='END' for e in events)
 send(op='shutdown');expect('CLOSED',timeout=15);p.wait(timeout=3);assert p.returncode==0;print('PASS: stop silence, replacement, no stale END',flush=True)
 if os.environ.get('REQUIRE_LOOKAHEAD')=='1':assert actual<.75,(actual,'prefetch must reduce next onset')
finally:
 if p.poll() is None:p.kill();p.wait()
 cap.terminate();cap.wait(timeout=3)
