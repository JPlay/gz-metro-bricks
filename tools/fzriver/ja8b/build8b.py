"""Assemble 8B trace data: water polygon with 8A seams, 8A-corner rebuild diff, features, loop splice + checks.
Writes tools/fzriver/ja8b/trace8b.json (repo) and prints a check report. Run with /workspace/.geovenv/bin/python."""
import json, math, numpy as np
from pathlib import Path
from shapely.geometry import Polygon, MultiPolygon, LineString, Point, box
from shapely.ops import unary_union
from shapely import contains_xy
from geo8b import *
import feat8b as F
HERE = Path(__file__).parent
W8 = json.load(open('/workspace/fzriver/8b/trace8b_work.json'))
E = json.load(open('/workspace/fzriver/8b/e_mask.json'))
A8 = json.load(open('/workspace/fzriver/8b/a8a_lines.json'))
def mp(parts): return unary_union([Polygon(p['outer'], p['holes']) for p in parts]).buffer(0)
trace = mp(W8['lake']); pond_ref = mp(W8['chaxiang_north_pond_ref'])
rows = E['rows']; WA = np.array([[c == 'W' for c in r] for r in rows])
EX = E['x0'] + np.arange(WA.shape[1]); EZ = E['z1'] - np.arange(WA.shape[0])
def a8_col(x):
    j = int(round(x - E['x0'])); col = WA[:, j]; out = []; s = None
    for i, v in enumerate(col):
        if v and s is None: s = i
        if (not v) and s is not None: out.append((float(EZ[i - 1]) - .5, float(EZ[s]) + .5)); s = None
    return out
def a8_row(z):
    i = int(round(E['z1'] - z)); r = WA[i]; out = []; s = None
    for j, v in enumerate(r):
        if v and s is None: s = j
        if (not v) and s is not None: out.append((float(EX[s]) - .5, float(EX[j - 1]) + .5)); s = None
    return out
def cut_v(poly, x):
    g = poly.intersection(LineString([(x, -140), (x, 110)])); gs = getattr(g, 'geoms', [g])
    return sorted([(min(c[1] for c in s.coords), max(c[1] for c in s.coords)) for s in gs if not s.is_empty])
def cut_h(poly, z, x0=990, x1=1150):
    g = poly.intersection(LineString([(x0, z), (x1, z)])); gs = getattr(g, 'geoms', [g])
    return sorted([(min(c[0] for c in s.coords), max(c[0] for c in s.coords)) for s in gs if not s.is_empty])
# ---- 8B ownership region
reg = unary_union([box(760, -140, F.SEAM_W_X, 110), box(1030, F.SEAM_N_Z, 1150, 110)])
w8b = trace.intersection(reg)
# ---- west seam blend: per channel, quad from 8B edges at x=946 to 8A edges at x=956
xs0, xs1 = F.SEAM_W_X - F.SEAM_W_BLEND, F.SEAM_W_X
b0 = cut_v(trace, xs0); a1 = [s for s in a8_col(xs1 - .5) if s[1] > -100]
blend_w = []
for (lo0, hi0) in b0:
    m = [s for s in a1 if s[0] < hi0 and s[1] > lo0]
    if not m: continue
    lo1, hi1 = min(s[0] for s in m), max(s[1] for s in m)
    blend_w.append(dict(b8=(lo0, hi0), a8=(lo1, hi1)))
    blend_w[-1]['poly'] = Polygon([(xs0, lo0), (xs1, lo1), (xs1, hi1), (xs0, hi0)])
w8b = w8b.difference(box(xs0, -140, xs1, -20)).union(unary_union([d.pop('poly') for d in blend_w]))
# ---- north seam blend: 8A row at z=-25 vs 8B row at z=-18.5
zs0, zs1 = F.SEAM_N_Z, F.SEAM_N_Z + F.SEAM_N_BLEND
a0 = [s for s in a8_row(-25.0) if s[0] > 1030]; b1 = [s for s in cut_h(trace, zs1) if s[0] > 1030]
blend_n = []
if a0 and b1:
    (l0, r0), (l1, r1) = a0[0], b1[0]
    blend_n.append(dict(a8=(l0, r0), b8=(l1, r1)))
    q = Polygon([(l0, zs0), (r0, zs0), (r1, zs1), (l1, zs1)])
    w8b = w8b.difference(box(1000, zs0, 1150, zs1)).union(q.intersection(box(1000, zs0, 1150, zs1)))
w8b = w8b.buffer(0)
for g in (w8b.geoms if w8b.geom_type == 'MultiPolygon' else [w8b]): print(' part', round(g.area, 1), [round(v, 1) for v in g.bounds])
# ---- 8A corner rebuild diff (x 922..956): built 8A water vs true trace
XX, ZZ = np.meshgrid(EX, EZ); T = contains_xy(trace, XX, ZZ)
sel = (XX >= 922) & (XX < F.SEAM_W_X) & (ZZ > -110)
a8_not_real = int((WA & ~T & sel).sum()); real_not_a8 = int((~WA & T & sel).sum())
seln = (XX > 1030) & (ZZ < -24.5) & (ZZ > -45)
n_a8_not_real = int((WA & ~T & seln).sum()); n_real_not_a8 = int((~WA & T & seln).sum())
# ---- loop checks
def plen(p): return sum(math.dist(p[i], p[i + 1]) for i in range(len(p) - 1))
def loop_check(pts, spans):
    on_deck = set()
    for _, i0, i1 in spans: on_deck |= set(range(i0, i1 + 1))
    wet = []; dmin = 99
    shore = w8b.boundary
    for i, p in enumerate(pts):
        if i in on_deck: continue
        if w8b.contains(Point(p)): wet.append((i, p))
        dmin = min(dmin, shore.distance(Point(p)))
    # densified segment check (off-deck segments must not cross water)
    cross = []
    for i in range(len(pts) - 1):
        if i in on_deck and i + 1 in on_deck: continue
        seg = LineString([pts[i], pts[i + 1]]); g = seg.intersection(w8b)
        if g.length > 0.3: cross.append((i, round(g.length, 2)))
    return wet, round(dmin, 2), cross
spW = [s for s in F.BRIDGE_SPANS if s[0] == 'FB-W']; spN = [s for s in F.BRIDGE_SPANS if s[0] == 'FB-NB']
LW, LN = F.LOOP_W, F.LOOP_N
cw, cn = loop_check(LW, spW), loop_check(LN, spN)
L8 = A8['loop']
old_w = plen([L8[i] for i in range(12, -1, -1)]); old_n = plen(L8[22:30])
lw, ln_ = plen(LW), plen(LN)
loop8a = plen(L8 + [L8[0]])
# ---- output
def ring_all(g):
    return [{'outer_game': [[round(x, 2), round(z, 2)] for x, z in p.exterior.coords],
             'holes_game': [[[round(x, 2), round(z, 2)] for x, z in h.coords] for h in p.interiors],
             'outer_wgs84': [[round(a, 7), round(b, 7)] for a, b in (g2ll(x, z) for x, z in p.exterior.coords)]}
            for p in (g.geoms if g.geom_type == 'MultiPolygon' else [g])]
def ll(p): a, b = g2ll(*p); return [round(a, 7), round(b, 7)]
feat = {}
for k, v in F.FOOTBRIDGES.items():
    pts = [v['a']] + ([v['mid']] if 'mid' in v else []) + [v['b']]
    feat[k] = dict(kind='footbridge', zh=v['zh'], game=pts, wgs84=[ll(p) for p in pts], width_game=v['w'], length_game=round(plen(pts), 1),
                   length_real=round(plen(pts) * 4, 1), on_lake_loop=v['on_loop'], confidence=v['conf'])
c = F.CHAXIANG; feat['chaxiang_bridge'] = dict(kind='road_bridge', **c, centre_wgs84=ll(c['centre']))
feat['pavilion'] = dict(kind='pavilion', **F.PAVILION, centre_wgs84=ll(F.PAVILION['centre']))
for k, v in F.OTHER.items(): feat[k] = dict(kind=k, **v)
feat['ferris'] = dict(kind='ferris_silhouette', **F.FERRIS, base_wgs84=ll(F.FERRIS['base_centre']))
out = dict(id='ja_lake_8b_trace', dated='2026-11-30', zone='Asia/Shanghai', batch='8B step 1 (trace only, no game geometry)',
           imagery='Esri World Imagery z19 mosaic /workspace/fzriver/8a/sat_esri_z19.jpg (same as 8A)',
           crs='same as 8A: 东街口 origin, scJ 1:4 about the fb south mouth (geo8b.py)',
           water_8b=ring_all(w8b), water_8b_area_game=round(w8b.area, 1), water_8b_area_real_ha=round(w8b.area * 16 / 1e4, 2),
           pond_ref=ring_all(pond_ref),
           seams=dict(west=dict(x=F.SEAM_W_X, blend_from_x=xs0, channels=blend_w,
                                note='8B owns x<956; 8A water x 922..956 is replaced (8A built it as one wide basin; real = north channel + strip + south channel)'),
                      north=dict(z=F.SEAM_N_Z, blend_to_z=zs1, edges=blend_n, note='8A built water stops at z≈-25 (cap wall); 8B owns z>-24.5')),
           a8_corner_diff_m2=dict(west_x922_956=dict(a8_water_real_land=a8_not_real, real_water_a8_land=real_not_a8),
                                   north_z_minus45_minus25=dict(a8_water_real_land=n_a8_not_real, real_water_a8_land=n_real_not_a8)),
           features=feat,
           lake_loop=dict(west=dict(game=LW, splice='replaces 8A loop vertices 0..12', length_game=round(lw, 1), length_real=round(lw * 4, 1)),
                          north=dict(game=LN, splice='replaces 8A loop vertices 22..29', length_game=round(ln_, 1), length_real=round(ln_ * 4, 1)),
                          replaced_8a_length_game=round(old_w + old_n, 1), loop8a_closed_length_game=round(loop8a, 1),
                          new_full_loop_length_game=round(loop8a - old_w - old_n + lw + ln_, 1)),
           checks=dict(loop_w=dict(wet_points=cw[0], min_shore_dist=cw[1], water_crossings=cw[2]),
                       loop_n=dict(wet_points=cn[0], min_shore_dist=cn[1], water_crossings=cn[2])))
(HERE / 'trace8b.json').write_text(json.dumps(out, ensure_ascii=False, indent=1))
json.dump(dict(w8b=ring_all(w8b)), open('/workspace/fzriver/8b/w8b.json', 'w'))
print('water 8B', out['water_8b_area_game'], 'game m2', out['water_8b_area_real_ha'], 'ha', 'parts', len(out['water_8b']), 'holes', sum(len(p['holes_game']) for p in out['water_8b']))
print('seam W', blend_w); print('seam N', blend_n)
print('8A corner diff', out['a8_corner_diff_m2'])
print('loop W', round(lw, 1), 'N', round(ln_, 1), 'replaced', round(old_w, 1), round(old_n, 1), '8A loop', round(loop8a, 1), 'new full', out['lake_loop']['new_full_loop_length_game'])
print('checks W', cw); print('checks N', cn)
for k, v in feat.items():
    if v['kind'] == 'footbridge': print(k, v['length_game'], v['width_game'])
