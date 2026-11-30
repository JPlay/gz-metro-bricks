"""crop + built e-net water (blue tint) / land(none) / void (red tint) for a game bbox. usage: maskcrop.py x0 z0 x1 z1 step out scale"""
import sys, json
from PIL import Image, ImageDraw
from gridcrop import crop, grid
from geo8b import *
x0, z0, x1, z1, step = map(float, sys.argv[1:6]); out = sys.argv[6]; sc = float(sys.argv[7])
im, T = crop(x0, z0, x1, z1, sc)
M = json.load(open('/workspace/fzriver/8b/e_mask.json'))
ov = Image.new('RGBA', im.size, (0, 0, 0, 0)); d = ImageDraw.Draw(ov)
for i, row in enumerate(M['rows']):
    z = M['z1'] - i * M['st']
    if z < z0 - 1 or z > z1 + 1: continue
    for j, c in enumerate(row):
        x = M['x0'] + j * M['st']
        if x < x0 - 1 or x > x1 + 1 or c == 'L': continue
        a = T(x - .5, z + .5); b = T(x + .5, z - .5)
        d.rectangle([a, b], fill=(0, 90, 255, 70) if c == 'W' else (255, 0, 0, 40))
im = Image.alpha_composite(im.convert('RGBA'), ov).convert('RGB'); d = ImageDraw.Draw(im)
a8 = json.load(open('/workspace/fzriver/8b/a8a_lines.json'))
for c in a8['caps']: d.line([T(*c[0]), T(*c[1])], fill=(255, 0, 0), width=3)
grid(d, T, x0, z0, x1, z1, step)
im.save(out, quality=85); print(out, im.size)
