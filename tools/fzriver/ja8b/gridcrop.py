"""Render a satellite crop for a game-m bbox with a labelled game grid (+ optional 8A / 8B lines).
usage: gridcrop.py x0 z0 x1 z1 step out.jpg [scale]"""
import sys, json
from PIL import Image, ImageDraw, ImageFont
from geo8b import *
Image.MAX_IMAGE_PIXELS = None
FONT = '/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc'
_SAT = None
def sat():
    global _SAT
    if _SAT is None: _SAT = Image.open(SAT).convert('RGB')
    return _SAT
def crop(x0, z0, x1, z1, scale):
    (pa, pb), (pc, pd) = g2px(x0, z1), g2px(x1, z0)
    box = (int(pa), int(pb), int(pc), int(pd))
    im = sat().crop(box)
    im = im.resize((int(im.width * scale), int(im.height * scale)), Image.LANCZOS)
    def T(x, z):
        px, py = g2px(x, z); return ((px - box[0]) * scale, (py - box[1]) * scale)
    return im, T
def grid(d, T, x0, z0, x1, z1, step, fs=14):
    f = ImageFont.truetype(FONT, fs)
    import math
    gx = math.ceil(x0 / step) * step
    while gx <= x1:
        a, b = T(gx, z1), T(gx, z0); d.line([a, b], fill=(255, 255, 255), width=1)
        d.text((a[0] + 2, a[1] + 2), f'{gx:g}', fill=(255, 255, 0), font=f, stroke_width=2, stroke_fill=(0, 0, 0)); gx += step
    gz = math.ceil(z0 / step) * step
    while gz <= z1:
        a, b = T(x0, gz), T(x1, gz); d.line([a, b], fill=(255, 255, 255), width=1)
        d.text((a[0] + 2, a[1] + 2), f'{gz:g}', fill=(0, 255, 255), font=f, stroke_width=2, stroke_fill=(0, 0, 0)); gz += step
if __name__ == '__main__':
    x0, z0, x1, z1, step = map(float, sys.argv[1:6]); out = sys.argv[6]; sc = float(sys.argv[7]) if len(sys.argv) > 7 else 0.5
    im, T = crop(x0, z0, x1, z1, sc); d = ImageDraw.Draw(im)
    a8 = json.load(open('/workspace/fzriver/8b/a8a_lines.json'))
    r = a8['lake']; d.line([T(*p) for p in r] + [T(*r[0])], fill=(0, 140, 255), width=2)
    for c in a8['caps']: d.line([T(*c[0]), T(*c[1])], fill=(255, 0, 0), width=3)
    extra = sys.argv[8] if len(sys.argv) > 8 else None
    if extra:
        E = json.load(open(extra))
        for name, poly in E.get('lines', {}).items():
            pts = [T(*p) for p in poly]; d.line(pts, fill=(255, 230, 0), width=2)
            for p in pts: d.ellipse([p[0]-2, p[1]-2, p[0]+2, p[1]+2], outline=(255, 80, 0))
    grid(d, T, x0, z0, x1, z1, step)
    im.save(out, quality=85); print(out, im.size)
