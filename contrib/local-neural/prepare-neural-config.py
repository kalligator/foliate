#!/usr/bin/env python3
"""Prepare optional future local Foliate registration. Dry run by default.
Does not install packages, download models, change Speech Dispatcher, or start sound.
Run --enable only when the owner approves enabling the neural-capable build.
"""
import argparse,json,os,stat
from pathlib import Path
p=Path(__file__).resolve().parent;trial=p.parent
ap=argparse.ArgumentParser();ap.add_argument('--enable',action='store_true');args=ap.parse_args()
config=Path(os.environ.get('XDG_CONFIG_HOME',str(Path.home()/'.config')))/'com.github.johnfactotum.Foliate'/'neural-voices.json'
registry=p/'voices.json';worker=p/'worker.py';python=trial/'.venv/bin/python';server=Path(f'/run/user/{os.getuid()}/pulse/native')
for f in (registry,worker,python):assert f.exists(),f'missing local provider asset: {f.name}'
assert stat.S_ISSOCK(server.stat().st_mode),'local PipeWire/PulseAudio socket not available'
data={'enabled':True,'python':str(python),'worker':str(worker),'registry':str(registry),'server':'unix:'+str(server),'sink':'@DEFAULT_SINK@','allowUserAudio':True}
if args.enable:
    config.parent.mkdir(parents=True,exist_ok=True)
    if config.exists():raise SystemExit('existing registry preserved; edit it deliberately instead')
    fd=os.open(config,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600)
    with os.fdopen(fd,'w') as f:json.dump(data,f,indent=2);f.write('\n')
    print('Local provider registry enabled; reopen a neural-capable Foliate and choose provider.')
else:print('Dry run: would register two local voices in the Foliate user configuration. No changes made.')
