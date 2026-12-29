#!/usr/bin/env python3
"""Optional offline voice trial. JSON lines; no source text logging or disk audio.
One bounded warm provider, explicit Pulse server/sink, cancelable playback.
Opt-in local registration; private test sink or explicitly selected local audio.
"""
import argparse, contextlib, json, os, queue, re, socket, subprocess, sys, threading, time
from pathlib import Path
from dataclasses import dataclass, field

protocol=sys.stdout
out_lock=threading.Lock()
null=open(os.devnull,'w')
def emit(event, **fields):
    with out_lock:
        print(json.dumps({'event':event,**fields},ensure_ascii=False),file=protocol,flush=True)

def sentences(text, max_chars=240):
    # Greek ';' and U+037E are question marks. Do not lose punctuation or words.
    for unit in re.split(r'(?<=[.!?;…\u037e])\s+',text.strip()):
        while len(unit)>max_chars:
            cut=unit.rfind(' ',0,max_chars+1)
            if cut<=0: cut=max_chars
            yield unit[:cut].strip()
            unit=unit[cut:].lstrip()
        if unit.strip(): yield unit.strip()

def plain_ssml(source, language):
    """Decode only Foliate-generated SSML, never synthesize markup or fake marks."""
    import xml.etree.ElementTree as ET
    if not isinstance(source,str) or len(source)>262144 or re.search(r'<!\s*(?:DOCTYPE|ENTITY)',source,re.I):raise ValueError('invalid SSML')
    root=ET.fromstring(source)
    if root.tag.rsplit('}',1)[-1]!='speak':raise ValueError('expected SSML speak')
    langkey='{http://www.w3.org/XML/1998/namespace}lang'
    expected=language.lower().replace('_','-').split('-')[0]
    def walk(node):
        tag=node.tag.rsplit('}',1)[-1]
        if tag=='mark':return ''  # Never manufacture a timing/index marker.
        if tag=='break':return ' '
        lang=node.get(langkey,'').lower().replace('_','-').split('-')[0]
        if lang and lang!=expected:raise ValueError('selected voice does not support SSML language')
        parts=[node.text or '']
        for child in node:
            parts.append(walk(child));parts.append(child.tail or '')
        return ''.join(parts)
    return re.sub(r'\s+',' ',walk(root)).strip()

class PausableSink:
    """Retain the PCM pipe, parser and corked Pulse stream across pause."""
    helper = Path(__file__).with_name('pulse-player.py')

    @classmethod
    def available(cls):
        try:
            return subprocess.run(['/usr/bin/python3', str(cls.helper), '--check'],
                                  stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                                  timeout=3).returncode == 0
        except (OSError, subprocess.SubprocessError):
            return False

    def __init__(self, server, device, rate, volume):
        self.control, child = socket.socketpair()
        self.control.settimeout(2)
        command=['/usr/bin/python3', str(self.helper), '--control-fd', str(child.fileno()),
                 '--server', server, '--sink', device, '--rate', str(rate)]
        if volume is not None:command += ['--volume', str(volume)]
        try:
            self.proc=subprocess.Popen(command, stdin=subprocess.PIPE, stdout=subprocess.DEVNULL,
                                       stderr=subprocess.DEVNULL, bufsize=0, pass_fds=(child.fileno(),))
        except BaseException:
            self.control.close()
            raise
        finally:
            child.close()
        self.stdin=self.proc.stdin

    def poll(self):return self.proc.poll()
    def wait(self,timeout=None):return self.proc.wait(timeout=timeout)
    def kill(self):
        try:self.control.close()
        finally:
            if self.poll() is None:self.proc.kill()
    def close(self):self.control.close()
    def control_state(self,paused):
        self.control.sendall(b'pause\n' if paused else b'resume\n')
        message=b''
        while not message.endswith(b'\n'):
            chunk=self.control.recv(16)
            if not chunk:raise RuntimeError('audio control disconnected')
            message+=chunk
        return message==b'OK\n'

@dataclass
class Job:
    id: str
    text: str
    rate: int
    pitch: int
    lookahead: str = ""
    cached: object = None
    cancel: threading.Event=field(default_factory=threading.Event)
    lock: threading.Lock=field(default_factory=threading.Lock)
    sink: object=None
    terminal: bool=False
    began: bool=False
    paused: bool=False
    def terminal_event(self,event):
        with self.lock:
            if self.terminal:return
            self.terminal=True
            emit(event,id=self.id)
    def stop(self):
        self.cancel.set()
        with self.lock:
            if self.sink is not None and self.sink.poll() is None:
                self.sink.kill()
        self.terminal_event('CANCEL')
    def set_paused(self, paused):
        with self.lock:
            if self.terminal or self.cancel.is_set():return False
            if self.sink is not None:
                if not isinstance(self.sink,PausableSink) or self.sink.poll() is not None:return False
                try:
                    if not self.sink.control_state(paused):return False
                except (OSError,RuntimeError):return False
            self.paused=paused
            return True
    def begin(self):
        with self.lock:
            if not self.terminal and not self.cancel.is_set() and not self.began:
                self.began=True;emit('BEGIN',id=self.id)

class Controller:
    def __init__(self, provider, registry, server, sink, threads, output_volume_percent=None):
        self.provider=provider;self.registry=registry;self.server=server;self.device=sink;self.threads=threads
        self.output_volume = None if output_volume_percent is None else round(65536 * output_volume_percent / 100)
        self.cv=threading.Condition();self.pending=None;self.active=None;self.closed=False;self.cache=None;self.can_pause=False
    def load(self):
        # Silence dependency warnings and all provider output. Never log spoken text.
        with contextlib.redirect_stdout(null), contextlib.redirect_stderr(null):
            import numpy as np
            import torch
            torch.set_num_threads(self.threads);torch.set_num_interop_threads(1)
            self.np=np
            p=self.provider
            if p['engine']=='kokoro':
                from kokoro import KPipeline
                model=KPipeline(lang_code=p['languageCode'],device='cpu',repo_id=p['model'],trf=False)
                model.load_voice(p['voice']);self.sample_rate=p['sampleRate']
                def generate(unit,job):
                    for item in model(unit,voice=p['voice'],speed=2**(job.rate/100),split_pattern=r'\n+'):
                        if job.cancel.is_set():return
                        if item.audio is not None:yield item.audio.detach().cpu().numpy()
            elif p['engine']=='pocket':
                from pocket_tts import TTSModel
                from pathlib import Path
                model=TTSModel.load_model(config=str((self.registry.parent/p['config']).resolve()))
                voice=model.get_state_for_audio_prompt(str((self.registry.parent/p['voiceFile']).resolve()));self.sample_rate=model.sample_rate
                def generate(unit,job):
                    # Even after cancellation drain the native decoder so it cannot retain threads.
                    for chunk in model.generate_audio_stream(voice,unit,stop=job.cancel):
                        if not job.cancel.is_set():yield chunk.detach().cpu().numpy()
            else:raise ValueError('unsupported engine')
            self.generate=generate
    def submit(self,job):
        with self.cv:
            if self.closed:return
            if self.pending:self.pending.stop()
            if self.cache is not None:
                text,rate,pcm=self.cache
                if text==job.text and rate==job.rate:job.cached=pcm
                self.cache=None
            if self.active and not self.active.terminal:self.active.stop()
            self.pending=job;self.cv.notify()
    def stop(self):
        with self.cv:
            self.cache=None
            if self.pending:self.pending.stop();self.pending=None
            if self.active:self.active.stop()
    def set_paused(self, id, paused):
        if not self.can_pause:return False
        with self.cv:
            job=next((x for x in (self.pending,self.active) if x and x.id==id),None)
            return job.set_paused(paused) if job else False
    def shutdown(self):
        self.stop()
        with self.cv:self.closed=True;self.cv.notify_all()
    def loop(self):
        while True:
            with self.cv:
                self.cv.wait_for(lambda:self.closed or self.pending is not None)
                if self.closed:return
                job=self.active=self.pending;self.pending=None
            try:self.speak(job)
            except Exception:
                if not job.cancel.is_set():job.terminal_event('ERROR')
            finally:
                with self.cv:
                    if self.active is job:self.active=None
    def pcm_chunks(self,job):
        for i,unit in enumerate(sentences(job.text)):
            if job.cancel.is_set():return
            if i==0 and job.cached is not None:
                yield from job.cached;job.cached=None;continue
            for arr in self.generate(unit,job):
                if job.cancel.is_set():return
                arr=self.np.asarray(arr).reshape(-1)
                pcm=(self.np.clip(arr,-1,1)*32767).astype('<i2').tobytes()
                if pcm:yield pcm
    def overlap(self,job):
        # Exactly one queued PCM chunk and a single synthesis thread; the
        # consumer can block on Pulse while inference proceeds independently.
        chunks=queue.Queue(maxsize=1); done=object(); failed=object()
        def put(value):
            while not job.cancel.is_set():
                try:chunks.put(value,timeout=.05);return True
                except queue.Full:pass
            return False
        def produce():
            sent_done=False
            try:
                for pcm in self.pcm_chunks(job):
                    if not put(pcm):return
                if not put(done):return
                sent_done=True
                if job.lookahead and not job.cancel.is_set():
                    first=next(sentences(job.lookahead),None)
                    if first:
                        # One sentence of the following paragraph only; cache
                        # is exact text+rate, never a playback request or mark.
                        upcoming=Job(job.id,first,job.rate,job.pitch,cancel=job.cancel)
                        pcm=tuple(self.pcm_chunks(upcoming))
                        with self.cv:
                            if pcm and not job.cancel.is_set() and self.active is job and self.pending is None:
                                self.cache=(job.lookahead,job.rate,pcm)
            except Exception:
                # A lookahead failure must not fail the current utterance.
                if not job.cancel.is_set() and not sent_done:put(failed)
        producer=threading.Thread(target=produce,daemon=True);producer.start()
        def consume():
            while not job.cancel.is_set():
                try:pcm=chunks.get(timeout=.05)
                except queue.Empty:continue
                if pcm is done:return
                if pcm is failed:raise RuntimeError('synthesis failed')
                yield pcm
        return consume(),producer
    def speak(self,job):
        if job.cancel.is_set():return
        command=['/usr/bin/pacat','--raw','--playback',f'--server={self.server}',f'--device={self.device}',f'--rate={self.sample_rate}','--format=s16le','--channels=1','--latency-msec=40','--process-time-msec=10','--client-name=FoliateNeuralTrial']
        # Explicit per-stream opt-in; never set the device/master volume.
        if self.output_volume is not None:
            command.append(f'--volume={self.output_volume}')
        proc=PausableSink(self.server,self.device,self.sample_rate,self.output_volume) if self.can_pause else subprocess.Popen(command,stdin=subprocess.PIPE,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,bufsize=0)
        with job.lock:
            job.sink=proc
            if job.cancel.is_set():proc.kill()
            elif job.paused and isinstance(proc,PausableSink):
                if not proc.control_state(True):job.cancel.set();proc.kill()
        producer=None;completed=False
        try:
            count=0
            with contextlib.redirect_stdout(null), contextlib.redirect_stderr(null):
                if self.provider['engine']=='kokoro':chunks,producer=self.overlap(job)
                else:chunks=self.pcm_chunks(job)
                for pcm in chunks:
                    if job.cancel.is_set():break
                    # Small writes; cancel() kills the playback process without waiting for inference.
                    for pos in range(0,len(pcm),960):
                        if job.cancel.is_set():break
                        remaining=memoryview(pcm)[pos:pos+960]
                        while remaining and not job.cancel.is_set():
                            n=proc.stdin.write(remaining)
                            if not n:raise RuntimeError('audio write failed')
                            count+=n;remaining=remaining[n:];job.begin()
                if job.cancel.is_set():return
                proc.stdin.close()
                # A paused stream may legitimately stay open for hours.
                # Count only ordinary drain time toward the existing bound.
                budget=max(5,len(job.text)/2)
                while True:
                    try:r=proc.wait(timeout=.25);break
                    except subprocess.TimeoutExpired:
                        if job.cancel.is_set():return
                        if not job.paused:budget-=.25
                        if budget<=0:raise RuntimeError('audio drain timed out')
                if producer:producer.join()
            if job.cancel.is_set():return
            if r==0 and count>=self.sample_rate//10 and job.began:
                completed=True;job.terminal_event('END')
            else:job.terminal_event('ERROR')
        except Exception:
            # Report a current synthesis/sink failure before canceling the
            # producer for cleanup, otherwise the UI could wait forever.
            if not job.cancel.is_set():job.terminal_event('ERROR')
            raise
        finally:
            if not completed:
                job.cancel.set()
                with self.cv:self.cache=None
            if proc.poll() is None:proc.kill()
            proc.wait(timeout=2)
            if isinstance(proc,PausableSink):proc.close()
            if producer:producer.join()
            with job.lock:job.sink=None

def main():
    ap=argparse.ArgumentParser();ap.add_argument('--registry',type=Path,required=True);ap.add_argument('--provider',required=True);ap.add_argument('--server',required=True);ap.add_argument('--sink',required=True);ap.add_argument('--threads',type=int,default=2);ap.add_argument('--allow-user-audio',action='store_true');args=ap.parse_args()
    if not (1<=args.threads<=4):raise SystemExit('invalid core budget')
    os.environ.update(HF_HUB_OFFLINE='1',TRANSFORMERS_OFFLINE='1',TOKENIZERS_PARALLELISM='false',OMP_NUM_THREADS=str(args.threads),MKL_NUM_THREADS=str(args.threads),OPENBLAS_NUM_THREADS=str(args.threads))
    # Private test sink by default. A future user-local opt-in manifest can
    # explicitly allow the owner's own Pulse socket, never a network server.
    private=args.server.startswith('unix:/tmp/foliate-neural-audio.') and args.sink=='foliate_test'
    user_audio=args.allow_user_audio and args.server==f'unix:/run/user/{os.getuid()}/pulse/native' and args.sink=='@DEFAULT_SINK@'
    if not (private or user_audio):raise SystemExit('private monitor or explicit local user audio required')
    path=args.registry.resolve(); registry=json.loads(path.read_text()); providers=registry['providers'];p=next(x for x in providers if x['id']==args.provider)
    if registry.get('hfHome'):os.environ['HF_HOME']=str(Path(registry['hfHome']).expanduser().resolve())
    output_volume_percent=registry.get('outputVolumePercent')
    if output_volume_percent is not None and (type(output_volume_percent) is not int or not 0<=output_volume_percent<=150):
        raise SystemExit('invalid outputVolumePercent (expected integer 0..150)')
    controller=Controller(p,path,args.server,args.sink,args.threads,output_volume_percent)
    try:controller.load()
    except Exception:emit('LOAD_ERROR');return 2
    controller.can_pause=PausableSink.available()
    thread=threading.Thread(target=controller.loop,daemon=True);thread.start();emit('READY',provider=p['id'],rate=p['rate'],pitch=p['pitch'],sampleRate=controller.sample_rate,pause=controller.can_pause)
    try:
        for line in sys.stdin:
            try:
                request=json.loads(line);op=request['op']
                if op=='stop':controller.stop();emit('STOPPED');continue
                if op in ('pause','resume'):
                    id=request.get('id');ok=controller.set_paused(id,op=='pause')
                    emit('PAUSED' if op=='pause' else 'RESUMED',id=id,ok=ok);continue
                if op=='shutdown':break
                if op!='speak':raise ValueError()
                id=request['id'];text=plain_ssml(request['ssml'],p['language']) if 'ssml' in request else request['text'];rate=request.get('rate',0);pitch=request.get('pitch',0)
                if not isinstance(id,str) or not re.fullmatch(r'[A-Za-z0-9._-]{1,80}',id) or not isinstance(text,str) or not 1<=len(text)<=32768 or not text.strip() or type(rate) is not int or type(pitch) is not int or not -100<=rate<=100 or pitch!=0 or (rate!=0 and not p['rate']):raise ValueError()
                lookahead=''
                if p['engine']=='kokoro' and 'lookaheadSSML' in request:
                    try:
                        lookahead=plain_ssml(request['lookaheadSSML'],p['language'])
                        if len(lookahead)>32768:lookahead=''
                    except Exception:pass
                controller.submit(Job(id,text,rate,pitch,lookahead=lookahead))
            except Exception:emit('INVALID_REQUEST')
    finally:controller.shutdown();thread.join(timeout=10)
    emit('CLOSED');return 0

if __name__=='__main__':raise SystemExit(main())
