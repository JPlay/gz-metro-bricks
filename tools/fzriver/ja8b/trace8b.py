"""8B shoreline trace: colour water mask (seg8b.py) -> main lake component -> hole fill -> manual add/remove (game m) -> vector.
Writes /workspace/fzriver/8b/trace8b_work.json (game m polygons). Run with /workspace/.geovenv/bin/python."""
import json, numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi
from skimage import measure
from shapely.geometry import Polygon, MultiPolygon, Point, box
from shapely.ops import unary_union
from geo8b import *
from corr8b import ADD, REMOVE
Image.MAX_IMAGE_PIXELS = None
M = json.load(open('/workspace/fzriver/8b/seg_meta.json')); bx, DS = M['box_px'], M['ds']
m = np.asarray(Image.open('/workspace/fzriver/8b/seg_raw.png')) > 127
def ij2g(i, j): return px2g(bx[0] + (j + .5) * DS, bx[1] + (i + .5) * DS)
def g2ij(x, z):
    px, py = g2px(x, z); return ((py - bx[1]) / DS - .5, (px - bx[0]) / DS - .5)
# manual corrections rasterised onto the mask (game-m polygons)
img = Image.fromarray(m.astype(np.uint8) * 255); d = ImageDraw.Draw(img)
for poly in REMOVE: d.polygon([tuple(reversed(g2ij(*p))) for p in poly], fill=0)
for poly in ADD: d.polygon([tuple(reversed(g2ij(*p))) for p in poly], fill=255)
m = np.asarray(img) > 127
from skimage.morphology import disk, binary_closing
m = binary_closing(m, disk(4))          # bridge buoy lines / boats (< 0.6 game m)
lab, n = ndi.label(m)
PXA = (DS / (PXM * 4)) ** 2      # game m^2 per mask px
OLD = json.load(open('/workspace/fzriver/8a/ja_lake_trace.json'))
old = Polygon(OLD['main_shore']['game_m']).buffer(0).buffer(12)
areas = ndi.sum(m, lab, range(1, n + 1)) * PXA
coms = ndi.center_of_mass(m, lab, range(1, n + 1))
def comp_at(x, z):
    i, j = map(int, map(round, g2ij(x, z))); return lab[i, j]
main = comp_at(870, -40)      # west arm; after ADD under 茶香路桥 the 化工河 pond north of the road joins it
lake_ids = sorted(set([main] + [k for k in range(1, n + 1) if areas[k - 1] > 25 and old.contains(Point(*ij2g(*coms[k - 1])))]))
print('lake comps', len(lake_ids), 'areas', sorted([round(areas[k-1]) for k in lake_ids], reverse=True)[:12])
keep = {'lake': lake_ids}
out = {}
for name, ids in keep.items():
    c = np.isin(lab, ids)
    # fill holes smaller than 60 game m^2 (buoy lines, boats, lamp posts)
    holes = ndi.binary_fill_holes(c) & ~c
    hl, hn = ndi.label(holes)
    sizes = ndi.sum(holes, hl, range(1, hn + 1)) * PXA
    for k, s in enumerate(sizes, 1):
        if s < 60: c[hl == k] = True
    cs = measure.find_contours(np.pad(c, 1).astype(float), 0.5)
    polys = []
    for cc in cs:
        pts = [ij2g(i - 1, j - 1) for i, j in cc]
        if len(pts) < 4: continue
        p = Polygon(pts).buffer(0)
        if p.area * 1 > 4: polys.append(p)
    # outer = largest; others inside it = holes (islands)
    # even-odd: XOR all contour polygons (outer rings and island rings)
    acc = None
    for p in sorted(polys, key=lambda p: -p.area):
        acc = p if acc is None else acc.symmetric_difference(p)
    poly = acc.buffer(0).simplify(0.35, preserve_topology=True)
    out[name] = poly
    gs = list(poly.geoms) if poly.geom_type == 'MultiPolygon' else [poly]
    print(name, 'parts', len(gs), 'area game m2', round(poly.area, 1), 'real ha', round(poly.area * 16 / 1e4, 2), 'holes', sum(len(g.interiors) for g in gs))
# 化工河 north of 茶香路 is outside 8B (PLAN-8 §6): keep it whole for reference, build only a stub to the pond cap z=POND_CAP
POND_CAP = -3.0
full = out['lake']
pondbox = box(760, -8.5, 807.5, 30).difference(box(794, -8.5, 807.5, POND_CAP))
out['chaxiang_north_pond_ref'] = full.intersection(box(760, -8.0, 807.5, 30))
out['lake'] = full.difference(pondbox).buffer(0)
for k in ('lake', 'chaxiang_north_pond_ref'):
    v = out[k]; gs = list(v.geoms) if v.geom_type == 'MultiPolygon' else [v]
    print(k, 'parts', len(gs), [round(g.area, 1) for g in gs][:6], 'holes', sum(len(g.interiors) for g in gs))
def ring(c): return [[round(x, 2), round(z, 2)] for x, z in c]
def parts(v): return list(v.geoms) if v.geom_type == 'MultiPolygon' else [v]
J = {k: [{'outer': ring(g.exterior.coords), 'holes': [ring(h.coords) for h in g.interiors]} for g in parts(v)] for k, v in out.items()}
json.dump(J, open('/workspace/fzriver/8b/trace8b_work.json', 'w'))
