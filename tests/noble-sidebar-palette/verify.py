"""Verify actual native screenshot pixels using ImageMagick, no Pillow dependency."""
from collections import Counter
from pathlib import Path
import json
import subprocess
import sys

p = Path(sys.argv[1])


def lum(color):
    return sum(w * (x / 255 / 12.92 if x / 255 <= .04045 else ((x / 255 + .055) / 1.055) ** 2.4) for x, w in zip(color, [.2126, .7152, .0722]))


def rgb(hex_color):
    return tuple(int(hex_color[i:i + 2], 16) for i in [1, 3, 5])


count = 0
for line in (p / 'app.log').read_text().splitlines():
    if 'SIDEBAR_CASE ' not in line:
        continue
    d = json.loads(line.split('SIDEBAR_CASE ')[1])
    image = str(p / f'{d["key"]}.png')
    width, height = map(int, subprocess.check_output(['identify', '-format', '%w %h', image], text=True).split())
    pixels = subprocess.check_output(['convert', image, '-depth', '8', 'rgb:-'])
    assert len(pixels) == width * height * 3

    def pixel(x, y):
        assert 0 <= x < width and 0 <= y < height
        i = (y * width + x) * 3
        return tuple(pixels[i:i + 3])

    x, y, w, h = map(int, (d['x'], d['y'], d['w'], d['h']))
    fg = rgb(d['palette']['fg'])
    bg = pixel(x + w // 2, y + h // 2)
    head = pixel(x + w // 2, y - 6)
    page = pixel(w + 400, y + h // 2)
    candidates = [tuple(round((1-alpha) * b + alpha * f) for b, f in zip(bg, fg))
                  for alpha in (.09, .11)]
    colors = Counter(pixel(px, py) for py in range(y + 3, y + 70) for px in range(x + 10, x + w - 10))
    selected = Counter({c: v for c,v in colors.items()
                        if any(all(abs(a-b)<=2 for a,b in zip(c,t)) for t in candidates)})
    assert selected, (d['key'], 'selected row not painted in palette')
    sel = selected.most_common(1)[0][0]
    near = selected.total()
    contrast = (max(lum(fg), lum(sel)) + .05) / (min(lum(fg), lum(sel)) + .05)
    assert bg == head, (d['key'], bg, head)
    assert page == rgb(d['palette']['bg']), (d['key'], page)
    assert d['fg'] == 'rgb(' + ','.join(map(str, fg)) + ')', d
    assert near > 500 and contrast >= 4.5, (d['key'], near, contrast)
    print(f'SIDEBAR_PASS {d["key"]} selected pixels={near} contrast={contrast:.2f}')
    count += 1
assert count == 24
print('SIDEBAR_COMPLETE 24')
