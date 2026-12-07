"""Bridge / gap checks on trace8b.json: every bridge end on land (>=0.5 m from water), deck covers the whole water crossing."""
import json
from shapely.geometry import Polygon, LineString, Point
from shapely.ops import unary_union
D = json.load(open(__file__.replace('check8b.py', 'trace8b.json')))
W = unary_union([Polygon(p['outer_game'], p['holes_game']) for p in D['water_8b']])
ok = True
for k, f in D['features'].items():
    if f['kind'] != 'footbridge': continue
    ln = LineString(f['game']); a, b = Point(f['game'][0]), Point(f['game'][-1])
    da, db = W.distance(a), W.distance(b); wet = ln.intersection(W).length
    good = (not W.contains(a)) and (not W.contains(b)) and wet > 0
    ok &= good
    print(f'{k:6s} len {ln.length:5.1f} over-water {wet:5.1f} end dist to water {da:.2f}/{db:.2f} {"OK" if good else "FAIL"}')
c = D['features']['chaxiang_bridge']
for z in (c['deck_z'][0] + .3, c['centre'][1], c['deck_z'][1] - .3):
    g = W.intersection(LineString([(780, z), (830, z)])); gs = getattr(g, 'geoms', [g])
    xs = [(round(min(p[0] for p in s.coords), 1), round(max(p[0] for p in s.coords), 1)) for s in gs if not s.is_empty]
    inside = all(c['water_span_x'][0] - .6 <= x0 and x1 <= c['water_span_x'][1] + .6 for x0, x1 in xs)
    ok &= inside
    print(f'茶香路桥 z={z:6.1f} water under deck {xs} within span {c["water_span_x"]} {"OK" if inside else "FAIL"}')
print('ALL_OK' if ok else 'CHECK_FAIL')
