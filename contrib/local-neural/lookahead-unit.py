#!/usr/bin/env python3
"""Synthetic, silent regression checks for cache safety and failures."""
import importlib.util,sys,types
from pathlib import Path
import numpy as np
p=Path(__file__).with_name('worker.py');spec=importlib.util.spec_from_file_location('worker',p);m=importlib.util.module_from_spec(spec);sys.modules['worker']=m;spec.loader.exec_module(m)
events=[];m.emit=lambda event,**kwargs:events.append((event,kwargs.get('id')))
commands=[]
class Sink:
 def __init__(self,*args,**kwargs):self.stdin=self;self.exit=None;commands.append(args[0])
 def write(self,data):return len(data)
 def close(self):pass
 def wait(self,timeout=None):self.exit=0;return 0
 def poll(self):return self.exit
 def kill(self):self.exit=-9
m.subprocess=types.SimpleNamespace(Popen=Sink,PIPE=None,DEVNULL=None)
c=m.Controller({'engine':'kokoro'},p,'private','test',2);c.np=np;c.sample_rate=24000
calls=[]
def generate(unit,job):
 calls.append(unit)
 if unit.startswith('FAIL'):raise RuntimeError('synthetic failure')
 yield np.full(12000,.1,dtype=np.float32)
c.generate=generate
def play(text,lookahead='',rate=0):
 j=m.Job(str(len(events)),text,rate,0,lookahead=lookahead);c.submit(j);c.active=c.pending;c.pending=None
 try:c.speak(j)
 except RuntimeError:pass
 finally:c.active=None
 return j
play('First.','Second.');assert c.cache and c.cache[0]=='Second.'
play('Second.');assert calls.count('Second.')==1 and c.cache is None
play('First.','Second.');play('Second.',rate=25);assert calls.count('Second.')==3
play('First.','Second.');c.stop();assert c.cache is None;play('Second.');assert calls.count('Second.')==5
play('First.','FAIL next.');assert events[-1][0]=='END' and c.cache is None
play('FAIL current.');assert events[-1][0]=='ERROR' and c.cache is None
print('PASS: exact text/rate cache reuse, rate mismatch, stop invalidation, lookahead failure isolation, current error terminal')

assert all(not any(x.startswith('--volume=') for x in command) for command in commands)
c=m.Controller({'engine':'kokoro'},p,'private','test',4,125);c.np=np;c.sample_rate=24000;c.generate=generate
play('Gain test.');assert '--volume=81920' in commands[-1] and c.threads==4
print('PASS: default stream volume unchanged; opt-in 125% sets 81920 on pacat only; 4-thread option retained')
