import sys, json
from PIL import ImageDraw
from gridcrop import crop, grid
x0, z0, x1, z1, step = map(float, sys.argv[1:6]); out = sys.argv[6]; sc = float(sys.argv[7])
im, T = crop(x0, z0, x1, z1, sc); d = ImageDraw.Draw(im)
D = json.load(open('/workspace/fzriver/8a/ja_lake_trace.json'))
ms = D['main_shore']['game_m']; d.line([T(*p) for p in ms] + [T(*ms[0])], fill=(255, 255, 0), width=2)
for h in D['islands_as_holes']: g = h['game_m']; d.line([T(*p) for p in g] + [T(*g[0])], fill=(255, 0, 255), width=2)
for h in D['other_water']: g = h['game_m']; d.line([T(*p) for p in g] + [T(*g[0])], fill=(0, 255, 200), width=2)
grid(d, T, x0, z0, x1, z1, step); im.save(out, quality=85); print(out)
