#!/usr/bin/env python3
"""Measure real monitor PCM, retained sink identity and cancellation; no models."""
import importlib.util
import json
import math
import os
from pathlib import Path
import struct
import subprocess
import sys
import threading
import time

spec=importlib.util.spec_from_file_location('worker',Path(__file__).with_name('worker.py'))
w=importlib.util.module_from_spec(spec);sys.modules['worker']=w;spec.loader.exec_module(w)
server=os.environ['PULSE_SERVER']
assert server.startswith('unix:/tmp/foliate-neural-audio.'),server
assert w.PausableSink.available()
sink=w.PausableSink(server,'foliate_test',24000,98304)
capture=subprocess.Popen(['/usr/bin/parec','--raw','--device=foliate_test.monitor','--rate=24000','--format=s16le','--channels=1','--latency-msec=20','--process-time-msec=10'],stdout=subprocess.PIPE,stderr=subprocess.DEVNULL)
samples=[];lock=threading.Lock()
def read():
    while b:=capture.stdout.read(960):
        pcm=struct.unpack('<%dh'%(len(b)//2),b)
        with lock:samples.append((time.monotonic(),max(map(abs,pcm)),pcm))
threading.Thread(target=read,daemon=True).start()
def streams():
    return json.loads(subprocess.check_output(['pactl','-f','json','list','sink-inputs']))
def wait_for(predicate,timeout=4):
    until=time.monotonic()+timeout
    while time.monotonic()<until:
        if result:=predicate():return result
        time.sleep(.04)
    raise AssertionError('condition timeout')
def signal():
    # Distinct frequency blocks make a restart from the beginning observable.
    try:
        for i in range(24):
            freq=300+i*100
            pcm=struct.pack('<%dh'%6000,*(int(5000*math.sin(2*math.pi*freq*j/24000)) for j in range(6000)))
            remaining=memoryview(pcm)
            while remaining:remaining=remaining[sink.stdin.write(remaining):]
        sink.stdin.close()
    except (BrokenPipeError,ValueError):pass
producer=threading.Thread(target=signal,daemon=True);producer.start()
def freq(pcm):
    return sum(a<=0<b for a,b in zip(pcm,pcm[1:]))*24000/len(pcm)
try:
    stream=wait_for(lambda:next(iter(streams()),None));idx=stream['index']
    print('GAIN',stream['volume'],flush=True)
    assert all(v['value']==98304 for v in stream['volume'].values()),stream['volume']
    time.sleep(1.1)
    assert sink.control_state(True)
    stopped=time.monotonic()
    wait_for(lambda:any(s['index']==idx and s['corked'] for s in streams()))
    time.sleep(8.0)
    with lock:
        before=[x for x in samples if stopped-.25<x[0]<stopped and x[1]>200]
        quiet=[x for x in samples if stopped+.3<x[0]<time.monotonic()]
    assert before and quiet and max(x[1] for x in quiet)<100,(len(before),len(quiet),max(x[1] for x in quiet))
    assert sink.poll() is None
    print('PAUSE',idx,'quiet chunks',len(quiet),'last frequency',freq(before[-1][2]),flush=True)
    assert sink.control_state(False)
    resumed=time.monotonic()
    wait_for(lambda:any(s['index']==idx and not s['corked'] for s in streams()))
    time.sleep(.6)
    with lock:after=[x for x in samples if resumed+.1<x[0] and x[1]>200]
    assert after and freq(after[0][2])>=freq(before[-1][2])-150,[(freq(x[2]),x[1]) for x in after[:3]]
    print('RESUME',idx,'first frequency',freq(after[0][2]),flush=True)
    assert sink.control_state(True)
    sink.kill();sink.wait(timeout=2);wait_for(lambda:not streams())
    print('PASS: identical corked stream; silent sustained pause; resumed later signal, not beginning; exact 150% stream gain; kill while paused',flush=True)
finally:
    if sink.poll() is None:sink.kill();sink.wait(timeout=2)
    sink.close()
    capture.terminate();capture.wait(timeout=2)
