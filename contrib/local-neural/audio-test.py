#!/usr/bin/env python3
"""Synthetic local provider playback verification. No real sound device or book."""
import collections,json,os,queue,struct,subprocess,sys,threading,time
from pathlib import Path
here=Path(__file__).resolve().parent; trial=here.parent
server=os.environ['PULSE_SERVER']; assert server.startswith('unix:/tmp/foliate-neural-audio.')
sink='foliate_test'; names=subprocess.check_output(['/usr/bin/pactl','list','short','sinks'],text=True).splitlines();assert len(names)==1 and '\tfoliate_test\t' in names[0]
corpus=json.loads((trial/'corpus.json').read_text())

def check(provider, lang):
    p=subprocess.Popen([str(trial/'.venv/bin/python'),str(here/'worker.py'),'--registry',str(here/'voices.json'),'--provider',provider,'--server',server,'--sink',sink,'--threads','2'],stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,text=True,bufsize=1)
    events=queue.Queue(); seen=[]
    def events_reader():
        for line in p.stdout:
            try:ev=json.loads(line);ev['time']=time.monotonic();events.put(ev)
            except Exception:events.put({'event':'PROTOCOL_ERROR','time':time.monotonic()})
    threading.Thread(target=events_reader,daemon=True).start()
    cap=subprocess.Popen(['/usr/bin/parec','--raw',f'--server={server}',f'--device={sink}.monitor','--rate=24000','--format=s16le','--channels=1','--latency-msec=20','--process-time-msec=10'],stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,bufsize=0)
    samples=collections.deque(maxlen=40000);lock=threading.Lock()
    def monitor_reader():
        while True:
            b=cap.stdout.read(960)
            if not b:break
            if len(b)%2:b=b[:-1]
            peak=max((abs(x[0]) for x in struct.iter_unpack('<h',b)),default=0)
            with lock:samples.append((time.monotonic(),peak,len(b)))
    threading.Thread(target=monitor_reader,daemon=True).start()
    def send(**v):p.stdin.write(json.dumps(v,ensure_ascii=False)+'\n');p.stdin.flush()
    def expect(event,id=None,timeout=45):
        deadline=time.monotonic()+timeout
        while time.monotonic()<deadline:
            e=events.get(timeout=max(.01,deadline-time.monotonic()));seen.append(e)
            if e['event'] in ('PROTOCOL_ERROR','LOAD_ERROR','ERROR','INVALID_REQUEST'):raise RuntimeError(e['event'])
            if e['event']==event and (id is None or e.get('id')==id):return e
        raise TimeoutError(event)
    def active_since(at,timeout=12):
        deadline=time.monotonic()+timeout
        while time.monotonic()<deadline:
            with lock:
                match=[t for t,peak,_ in samples if t>=at and peak>160]
            if match:return match[0]
            time.sleep(.025)
        raise AssertionError('no measured audio on private monitor')
    try:
        ready=expect('READY');assert not ready['pitch'] and ready['rate']==(provider=='kokoro-heart')
        # Long utterance interrupted after actual monitor energy, not merely a generation event.
        text=' '.join(corpus[lang]*2); t=time.monotonic();send(op='speak',id='long',text=text)
        begin=expect('BEGIN','long',timeout=25); onset=active_since(t); assert onset>=t
        stop_at=time.monotonic();send(op='stop');cancel=expect('CANCEL','long',timeout=2);expect('STOPPED',timeout=2)
        time.sleep(.65)
        with lock:
            tail=[(t0,peak,n) for t0,peak,n in samples if t0>stop_at+.25]
            stale=[x for x in tail if x[1]>160]
        # Real monitor must still be producing silence; no active sink input after cancellation.
        inputs=subprocess.check_output(['/usr/bin/pactl','list','short','sink-inputs'],text=True).strip()
        assert not inputs and tail and not stale,(len(tail),len(stale),inputs)
        # A skip after cancellation is played, completes, and does not replay the canceled request.
        t2=time.monotonic();send(op='speak',id='skip',text=corpus[lang][0],rate=0);expect('BEGIN','skip',timeout=25);active_since(t2);expect('END','skip',timeout=60)
        # Cancel a fresh in-flight utterance immediately, then play the replacement.
        send(op='speak',id='old',text=text);time.sleep(.05);send(op='speak',id='replacement',text=corpus[lang][1]);expect('CANCEL','old',timeout=3);expect('BEGIN','replacement',timeout=25);expect('END','replacement',timeout=60)
        assert not any(e.get('id') in ('long','old') and e['event']=='END' for e in seen)
        assert not any(e.get('id')=='long' and e['event']=='BEGIN' and e['time']>cancel['time'] for e in seen)
        send(op='shutdown');expect('CLOSED',timeout=15);p.wait(timeout=3);assert p.returncode==0
        print(json.dumps({'provider':provider,'actualMonitor':True,'firstAudioLatency':round(onset-t,3),'cancelAckLatency':round(cancel['time']-stop_at,3),'silentSamplesAfter250ms':len(tail),'staleAudioSamplesAfter250ms':len(stale),'replacementPlayed':True,'noStaleEnd':True,'marks':'no exact word marks claimed'},ensure_ascii=False),flush=True)
    finally:
        if p.poll() is None:p.kill();p.wait()
        if cap.poll() is None:cap.terminate();cap.wait(timeout=3)

for provider,lang in [('kokoro-heart','en'),('pocket-eleni','el')]:check(provider,lang)
