#!/usr/bin/env python3
"""Promote a resolved Elyx color export into the Foliate source and preview.

Resolve the approved .elyx file with the local Elyx CLI.
This is a release-time task only; Foliate does not need Elyx at runtime.
"""
from pathlib import Path
import argparse
import hashlib
import json
import math
import re
import subprocess

ROOT = Path(__file__).resolve().parents[1]
ROLES = ('fg', 'bg', 'link')
MODES = ('light', 'dark')
THEMES = ('default','gray','sepia','grass','cherry','sky','solarized','gruvbox','nord','rosepine','graphite')
PALETTE = re.compile(r"(name: '([\w-]+)', label: _\('[^']+'\),\n)(        light: \{[^\n]+\},\n        dark: \{[^\n]+\},)")
RGB = re.compile(r'rgb\(([-\d.]+) ([-\d.]+) ([-\d.]+) / ([-\d.]+)\)')

def extract(report):
    result = {name: {mode: {} for mode in MODES} for name in THEMES}
    for t in report['tokens']:
        scope = t.get('scope', [])
        if len(scope) != 1 or not scope[0].startswith('theme-'):
            continue
        name = scope[0][6:]
        mode, role = t['name'].split('-', 1)
        if name not in result or mode not in MODES or role not in ROLES or role in result[name][mode]:
            raise ValueError(f'Unexpected or duplicate token: {name}/{mode}/{role}')
        m = RGB.fullmatch(t['value'])
        if t['type'] != 'color' or not m or float(m[4]) != 1:
            raise ValueError(f'Invalid opaque RGB token: {t}')
        values = [float(m[i]) for i in [1,2,3]]
        if not all(math.isfinite(v) and 0 <= v <= 255 for v in values):
            raise ValueError(t)
        result[name][mode][role] = '#' + ''.join(f'{math.floor(v + .5):02x}' for v in values)
    for name in THEMES:
        for mode in MODES:
            if set(result[name][mode]) != set(ROLES):
                raise ValueError(f'Missing token roles: {name}/{mode}')
    return result

def lum(h):
    c = [int(h[i:i+2],16)/255 for i in (1,3,5)]
    return sum(w*(x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4) for x,w in zip(c,[.2126,.7152,.0722]))

def ratio(a,b):
    lo,hi = sorted((lum(a),lum(b)))
    return (hi+.05)/(lo+.05)

def source_colors(source):
    result = {}
    for m in PALETTE.finditer(source):
        result[m[2]] = {mode: dict(re.findall(r"(fg|bg|link): '(#[0-9a-f]{6})'", row))
                        for mode,row in zip(MODES,m[3].splitlines())}
    return result

def render(source, palettes):
    assert set(source_colors(source)) == set(THEMES)
    def replace(m):
        return m[1]+ '\n'.join('        '+mode+': { '+', '.join(f"{r}: '{palettes[m[2]][mode][r]}'" for r in ROLES)+' },' for mode in MODES)
    result = PALETTE.sub(replace,source)
    assert source_colors(result) == palettes
    return result

def preview(source, palettes):
    articles = re.compile(r'<article><header><h2>([^<]+)</h2>.*?</article>')
    sections = re.compile(r'(<section style="--fg:)[^"]+("><div class="meta"><span>(Light|Dark)</span><span>)[\d.]+:1 text(</span></div>.*?<span class="ratio">)[\d.]+:1(</span>.*?</section>)')
    seen=set()
    def replace(article):
        name=article[1].lower()
        if name not in palettes:return article[0]
        seen.add(name)
        def section(m):
            p=palettes[name][m[3].lower()]
            return m[1]+f'{p["fg"]};--bg:{p["bg"]};--link:{p["link"]}'+m[2]+f'{ratio(p["fg"],p["bg"]):.2f}:1 text'+m[4]+f'{ratio(p["link"],p["bg"]):.2f}:1'+m[5]
        result,n=sections.subn(section,article[0]);assert n==2,name
        return result
    result=articles.sub(replace,source)
    assert seen==set(THEMES),seen
    return result

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('tokens',type=Path,help='Exact approved HSL source to resolve')
    parser.add_argument('--elyx-cli',default='elyx',help='Path to local Elyx CLI')
    args=parser.parse_args()
    hsl=args.tokens.read_bytes()
    palettes=extract(json.loads(subprocess.check_output([args.elyx_cli,'tokens',str(args.tokens.resolve())],text=True)))
    if args.tokens.read_bytes()!=hsl:raise ValueError('Tokens changed during export; retry once saved')
    source=ROOT/'src/themes.js'
    doc=ROOT/'docs/reading-palettes.html'
    target=render(source.read_text(),palettes)
    html=preview(doc.read_text(),palettes)
    manifest={'hsl_sha256':hashlib.sha256(hsl).hexdigest(),'palettes':palettes}
    # Validate all inputs before changing any files.
    for name,modes in palettes.items():
        for mode,p in modes.items():
            text,link=ratio(p['fg'],p['bg']),ratio(p['link'],p['bg'])
            if min(text,link)<4.5:raise ValueError(f'{name} {mode} inadequate contrast: {text:.3f}, {link:.3f}')
            print(f'{name} {mode}: text {text:.2f}:1 link {link:.2f}:1')
    (ROOT/'docs/reading-palettes.elyx').write_bytes(hsl)
    (ROOT/'docs/reading-palettes.json').write_text(json.dumps(manifest,indent=2)+'\n')
    source.write_text(target)
    doc.write_text(html)

if __name__=='__main__':
    main()
