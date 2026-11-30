"""Colour water mask for the 8B area (Esri z19 mosaic), at 1/2 resolution. Writes /workspace/fzriver/8b/seg_raw.png + meta."""
import numpy as np, json
from PIL import Image, ImageFilter
from geo8b import *
Image.MAX_IMAGE_PIXELS = None
BB = (760, -125, 1150, 100)       # game bbox
DS = 2                            # downsample factor
im = Image.open(SAT).convert('RGB')
(a, b), (c, d) = g2px(BB[0], BB[3]), g2px(BB[2], BB[1])
box = (int(a), int(b), int(c), int(d))
cr = im.crop(box); cr = cr.resize((cr.width // DS, cr.height // DS), Image.BOX)
A = np.asarray(cr).astype(np.float32); R, G, B_ = A[..., 0], A[..., 1], A[..., 2]
V = A.max(-1)
# local std of luminance in 5x5 (texture: trees/roofs high, water low)
L = A.mean(-1)
from numpy.lib.stride_tricks import sliding_window_view as sw
pad = np.pad(L, 2, mode='edge'); win = sw(pad, (5, 5)); sd = win.std(axis=(-1, -2))
w = (G - R >= 9) & (G - B_ >= 8) & (V > 92) & (V < 175) & (sd < 7.5)
m = Image.fromarray((w * 255).astype(np.uint8))
m = m.filter(ImageFilter.MedianFilter(5)).filter(ImageFilter.MaxFilter(3)).filter(ImageFilter.MinFilter(3))
m.save('/workspace/fzriver/8b/seg_raw.png')
json.dump({'box_px': box, 'ds': DS, 'bb_game': BB}, open('/workspace/fzriver/8b/seg_meta.json', 'w'))
print(m.size, box)
