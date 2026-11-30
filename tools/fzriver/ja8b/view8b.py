"""overlay trace8b_work.json (+8A lines) on a game bbox. usage: view8b.py x0 z0 x1 z1 step out scale"""
import sys, json
from PIL import Image, ImageDraw
from gridcrop import crop, grid
x0, z0, x1, z1, step = map(float, sys.argv[1:6]); out = sys.argv[6]; sc = float(sys.argv[7])
im, T = crop(x0, z0, x1, z1, sc); d = ImageDraw.Draw(im)
a8 = json.load(open('/workspace/fzriver/8b/a8a_lines.json'))
r = a8['lake']; d.line([T(*p) for p in r] + [T(*r[0])], fill=(0, 140, 255), width=2)
for c in a8['caps']: d.line([T(*c[0]), T(*c[1])], fill=(255, 0, 0), width=2)
L = a8['loop']; d.line([T(*p) for p in L] + [T(*L[0])], fill=(255, 255, 255), width=1)
J = json.load(open('/workspace/fzriver/8b/trace8b_work.json'))
for k, vs in J.items():
    for v in vs:
        for rr in [v['outer']] + v['holes']: d.line([T(*p) for p in rr], fill=(255, 230, 0) if rr is v['outer'] else (255, 60, 255), width=2)
try:
    from corr8b import ADD, REMOVE
    for p in ADD: d.line([T(*q) for q in p] + [T(*p[0])], fill=(0, 255, 0), width=1)
    for p in REMOVE: d.line([T(*q) for q in p] + [T(*p[0])], fill=(255, 0, 0), width=1)
except Exception: pass
grid(d, T, x0, z0, x1, z1, step); im.save(out, quality=85); print(out, im.size)
