# 福州内河 8B：晋安湖北岸 + 西岸（西汊、长洲西端半岛「西岛」、3 座步行桥、茶香路桥）+ 北湾（1号码头、出水口拱桥 FB-NB）+ 摩天轮远景剪影。
# 由 a8a.build_south 在几处挂钩调用（FZR_8B=0 关掉 → 输出与 8A 完全一样）。
# 底图 / 坐标与 8A 相同；描岸见 tools/fzriver/ja8b/（trace8b.json，小美 11-30 认可）。
# 小美 11-30 裁定：西角 x922–956 按影像重建（北汊 + 长洲 + 南汊），环湖步道跨两条接缝接通；西岛按半岛、岛心小塘填陆；
# FB-W / FB-N / FB-S + 环湖上的 FB-NB；化工河短接头与北出水口按 3B 凤坂河北头暗涵（flag 2 暗洞封口）；不做 2号码头；不加长洲步道；
# 1号码头可走栈桥（同 3号做法，不放船）+ 牌「晋安湖1号码头」/ "Jin'an Lake Pier 1"；摩天轮约 50 m 高、不点灯。
from __future__ import annotations
import json, math, os
from shapely.geometry import LineString, Polygon, Point, box, MultiPolygon
from shapely.ops import unary_union

HERE = os.path.dirname(os.path.abspath(__file__))
TRACE = os.path.join(HERE, 'ja8b', 'trace8b.json')
ON = os.environ.get('FZR_8B', '1') != '0'
SEAM_X = 956.0            # 西接缝：x < 956 归 8B（重建 8A 的 x922–956 西角）
SEAM_Z = -24.5            # 北接缝：z > -24.5 归 8B（x ≥ 1030）
REG = unary_union([box(760.0, -130.0, SEAM_X, 96.0), box(1030.0, SEAM_Z, 1150.0, 96.0)])
CLIP = [760.0, -250.0, 1145.0, 95.0]     # 8A + 8B 合并范围（铺地 / 夜里关 shade / 夜细节半径）
BOX8B = box(760.0, -130.0, 1150.0, 96.0)
POND_SEAL_Z = -3.5        # 化工河短接头封口（茶香路桥北）
CULV_SEAL_Z = 82.5        # 北出水口 → 化工路涵洞封口
STUB_H = box(796.0, -9.0, 806.6, POND_SEAL_Z)
OUTLET = box(1074.9, 74.0, 1077.9, CULV_SEAL_Z)                    # 北出水口直渠（3 m 宽）                     # 茶香路桥北：短接头（矩形，桥面盖到 z≈-7）
STUBZ = [box(793.0, -20.0, 810.0, -2.0), box(1060.0, 72.4, 1095.0, 90.0)]   # 短接头两岸保持 3 m 石岸 + 石栏（不降矮驳岸）
FBW = 3.0                 # 步行桥桥面宽（游戏米；影像 1:4 量得 1.4–1.8，人走不开，按 3 号码头栈桥同宽）

def trace():
  return json.load(open(TRACE))

PEN_SMOOTH = box(808.0, -96.0, 950.0, -16.0)   # 西岛半岛一圈（北汊 / 西汊 / 南汊两岸）：描图锯齿岸线磨圆
PAVILION = (825.5, -42.0)                       # 小美 11-30：半岛上的亭子（影像位置）
PEN_CAM = (832.0, -64.0)                        # 半岛机位（南岸边看亭）
PEN_LAND = Polygon([(812, -26), (870, -26), (870, -40), (905, -40), (905, -68), (870, -68), (860, -78), (812, -78)])   # 半岛陆地大致范围（只用于岛心种树）

def _chaikin(pts, it=3):
  P = list(pts)
  closed = P[0] == P[-1]
  if closed: P = P[:-1]
  for _ in range(it):
    Q = []
    n = len(P)
    for i in range(n):
      a, b = P[i], P[(i + 1) % n]
      Q.append((0.75 * a[0] + 0.25 * b[0], 0.75 * a[1] + 0.25 * b[1]))
      Q.append((0.25 * a[0] + 0.75 * b[0], 0.25 * a[1] + 0.75 * b[1]))
    P = Q
  return P + [P[0]]

def _smooth_poly(p):
  # 先合掉 < 1.2 m 的台阶（simplify），再 Chaikin 三遍：岸线圆顺、不出锯齿；顶点间距 ≥ ~0.6 m
  p = p.simplify(1.2, preserve_topology=True)
  ext = _chaikin(list(p.exterior.coords))
  holes = [_chaikin(list(h.coords)) for h in p.interiors]
  q = Polygon(ext, holes).buffer(0)
  return q.simplify(0.25, preserve_topology=True)

def smooth_water(w):
  # 只磨半岛一圈：PEN_SMOOTH 里换成磨圆后的岸线（边界外原样），交界处用 1.5 m 闭运算合缝
  ps = list(w.geoms) if w.geom_type == 'MultiPolygon' else [w]
  sm = unary_union([_smooth_poly(p) for p in ps]).buffer(0)
  out = unary_union([w.difference(PEN_SMOOTH), sm.intersection(PEN_SMOOTH)]).buffer(0)
  return out.buffer(0.2, join_style=1).buffer(-0.2, join_style=1)

def water8b():
  D = trace()
  ps = [Polygon(p['outer_game'], p['holes_game']).buffer(0) for p in D['water_8b']]
  w = unary_union(ps).buffer(0)
  w = smooth_water(w)
  # 化工河：只留茶香路桥北一段矩形短接头（桥北水潭其余部分出范围）
  w = w.difference(box(760.0, -8.6, 808.0, 40.0)).union(STUB_H).buffer(0)
  # 北出水口：截到涵洞封口线
  w = w.difference(box(1040.0, CULV_SEAL_Z, 1110.0, 120.0)).buffer(0)
  # 北出水口窄渠：描图边是锯齿（1.7–2.2 m 宽、斜口）→ 换成 3 m 宽的直渠，两侧直墙，封口墙正东西向
  w = w.difference(box(1060.0, 74.6, 1095.0, 120.0)).union(OUTLET).buffer(0)
  if w.geom_type == 'MultiPolygon':
    w = unary_union([p for p in w.geoms if p.area > 4.0])
  return w

def merge_water(water_new8a):
  """8A 新水面（入湖渠 + 南半湖，西 / 北两头内收的合拢）→ 去掉西角与北头合拢带，并上 8B 水面，接缝处闭运算合缝。"""
  w8 = water8b()
  base = water_new8a.difference(box(880.0, -140.0, SEAM_X, -15.0)).difference(box(1000.0, SEAM_Z - 0.1, 1150.0, 10.0))
  w = unary_union([base, w8]).buffer(0)
  seams = unary_union([box(SEAM_X - 3, -100, SEAM_X + 3, -25), box(1036, SEAM_Z - 3, 1112, SEAM_Z + 3)])
  sm = w.buffer(0.35, join_style=2).buffer(-0.35, join_style=2).intersection(seams)
  w = unary_union([w, sm]).buffer(0)
  if w.geom_type == 'MultiPolygon':
    w = unary_union([p for p in w.geoms if p.area > 8.0])
  return w, w8

def feats():
  return trace()['features']

def _unit(dx, dz):
  L = math.hypot(dx, dz) or 1.0
  return dx / L, dz / L

def bridges(g, water, land, region, rect, WALL, BR, GAPS, ROADS):
  """8B 桥：茶香路桥（路桥，同福新东路西幅样式）+ FB-W / FB-N / FB-S / FB-NB（平步行桥）。桥下岸墙切成 flag 1 留口。
  返回 (bridge ids, keep 区：矮驳岸在桥头渐变回步道层)。"""
  F = feats()
  ids, keeps, rows = [], [], []
  def fit_half(cx, cz, nx, nz, tx, tz, w, h0, margin=0.6):
    # 桥长：两头 0.6 m 宽的端条整条落在陆地（不碰水面），直走 / 斜走下桥都不掉水
    s = h0
    while s < h0 + 14:
      ok = True
      for sg in (-1, 1):
        a0, a1 = (s - margin, s) if sg > 0 else (-s, -s + margin)
        strip = Polygon([(cx + tx * u + nx * v, cz + tz * u + nz * v) for u, v in ((-w / 2, a0), (w / 2, a0), (w / 2, a1), (-w / 2, a1))])
        if strip.intersects(water) or not region.contains(strip):
          ok = False; break
      if ok: return round(s + 0.2, 2)
      s += 0.1
    return round(s, 2)
  def cover_check(cx, cz, nx, nz, tx, tz, w, half):
    # 桥面范围内（栏杆内 |u| ≤ w/2−0.2）的水面必须全在桥面下：|v| ≤ half
    deck = Polygon([(cx + tx * u + nx * v, cz + tz * u + nz * v) for u, v in ((-w / 2, -half), (w / 2, -half), (w / 2, half), (-w / 2, half))])
    corridor = Polygon([(cx + tx * u + nx * v, cz + tz * u + nz * v) for u, v in ((-w / 2 + 0.2, -half - 6), (w / 2 - 0.2, -half - 6), (w / 2 - 0.2, half + 6), (-w / 2 + 0.2, half + 6))])
    out = water.intersection(corridor).difference(deck)
    near = out.intersection(Polygon([(cx + tx * u + nx * v, cz + tz * u + nz * v) for u, v in ((-w / 2, -half - 1.0), (w / 2, -half - 1.0), (w / 2, half + 1.0), (-w / 2, half + 1.0))]))
    return round(near.area, 3)
  def add(bid, a, b, w, kind, extra):
    nx, nz = _unit(b[0] - a[0], b[1] - a[1]); tx, tz = nz, -nx
    if tz < 0: tx, tz = -tx, -tz
    cx, cz = (a[0] + b[0]) / 2, (a[1] + b[1]) / 2
    if 'centre' in extra: cx, cz = extra.pop('centre')
    h0 = math.hypot(b[0] - a[0], b[1] - a[1]) / 2
    half = fit_half(cx, cz, nx, nz, tx, tz, w, max(1.0, h0 - 2.5))
    rec = {'id': bid, 'river': 'fb', 's': -1, 'x': round(cx, 2), 'z': round(cz, 2), 't': [round(tx, 4), round(tz, 4)], 'n': [round(nx, 4), round(nz, 4)],
           'hw': round(h0, 2), 'half': half, 'w': w, 'kind': kind, 'name': extra.pop('name', None), 'plate': extra.pop('plate', None), 'a8b': 1}
    rec.update(extra)
    rec['foot'] = rect(cx, cz, tx, tz, -w / 2, w / 2, -half, half)
    BR.append(rec); ids.append(bid)
    gap = rect(cx, cz, tx, tz, -(w / 2 - 0.2), (w / 2 - 0.2), -half - 0.4, half + 0.4)
    GAPS.append(gap)
    foot = rect(cx, cz, tx, tz, -w / 2, w / 2, -half, half)
    keeps.append(foot.buffer(1.2))
    rows.append((bid, rec['x'], rec['z'], half, w, cover_check(cx, cz, nx, nz, tx, tz, w, half)))
    return rec, gap
  gaps = []
  # 茶香路桥：车行路桥（同福新东路西幅：石柱栏 + 沥青桥面 + 两侧人行道）；桥面沿 n（茶香路，近东西 +1.2°）
  c = F['chaxiang_bridge']; ang = math.radians(c['axis_deg_from_east'])
  nx, nz = math.cos(ang), math.sin(ang); cx, cz = c['centre']
  w_cx = 9.0    # 影像：路面连人行道 ≈36 m 实 → 9 游戏米（deck_z -17.5..-8.5）
  rec, gp = add('cx1', (cx - nx * 5.6, cz - nz * 5.6), (cx + nx * 5.6, cz + nz * 5.6), w_cx, 'road',
                {'centre': (cx, cz), 'name': '茶香路', 'plate': '茶香路', 'note': '8B 茶香路桥（跨化工河入湖口；样式同福新东路西幅）', 'style': 'fuxin', 'railStyle': 'fuxin', 'walk': 2.6, 'b3': 0})
  gaps.append(gp)
  for sg in (-1, 1):
    # 引道一直铺到可走范围边（不在铺地中间断头）
    _rp = rect(rec['x'], rec['z'], rec['n'][0] * sg, rec['n'][1] * sg, rec['half'] - 1.0, rec['half'] + 40.0, -(w_cx / 2 - 2.0), (w_cx / 2 - 2.0)).intersection(region.buffer(-0.6)).difference(water.buffer(1.0))
    if _rp.geom_type != 'Polygon': _rp = max(_rp.geoms, key=lambda q: q.area)
    _rp = _rp.simplify(0.05)
    ROADS.append({'id': 'cx1' + ('e' if sg > 0 else 'w'), 'name': '茶香路',
                  'poly': _rp,
                  'dir': [rec['n'][0] * sg, rec['n'][1] * sg], 'w': w_cx - 4.0, 'stub': True, 'a8a': True})
  for key, bid in (('FB-W', 'fbw'), ('FB-N', 'fbn'), ('FB-S', 'fbs'), ('FB-NB', 'fbnb')):
    f = F[key]; a, b = f['game'][0], f['game'][-1]
    rec, gp = add(bid, a, b, FBW, 'foot', {'name': None, 'note': '8B ' + f['zh'], 'railStyle': 'pipe8b', 'walk': FBW})
    gaps.append(gp)
  print('8B bridges', [(r[0], r[1], r[2], 'half', r[3], 'w', r[4], 'uncovered water near ends m2', r[5]) for r in rows])
  return ids, keeps, gaps

def cut_walls(WALL, gaps):
  """桥面下的岸墙按留口多边形切开 → flag 1（同 8A fx1 的 _cut）"""
  gU = unary_union([gp.buffer(0.6) for gp in gaps])
  out = []; n1 = 0
  for w in WALL:
    seg = LineString([(w[0], w[1]), (w[2], w[3])])
    if w[4] != 0 or not seg.intersects(gU):
      out.append(w); continue
    ins = seg.intersection(gU); outs = seg.difference(gU)
    for geom, fl in ((ins, 1), (outs, 0)):
      parts = [geom] if geom.geom_type == 'LineString' else [q for q in getattr(geom, 'geoms', []) if q.geom_type == 'LineString']
      for q in parts:
        if q.length < 0.05: continue
        cc = list(q.coords)
        if (cc[-1][0] - cc[0][0]) * (w[2] - w[0]) + (cc[-1][1] - cc[0][1]) * (w[3] - w[1]) < 0: cc = cc[::-1]
        out.append([round(cc[0][0], 2), round(cc[0][1], 2), round(cc[-1][0], 2), round(cc[-1][1], 2), fl] + list(w[5:]))
        n1 += fl
  WALL[:] = out
  return n1

def seals(WALL):
  """化工河短接头 / 北出水口：封口按 3B 凤坂河北头暗涵（flag 2：暗洞 + 挡墙，河继续往外流）"""
  n = 0
  for w in WALL:
    if w[4] != 0: continue
    mx, mz = (w[0] + w[2]) / 2, (w[1] + w[3]) / 2
    flat = abs(w[1] - w[3]) < 0.25
    if flat and abs(mz - POND_SEAL_Z) < 0.2 and 795.5 < mx < 807.2: w[4] = 2; n += 1
    elif flat and abs(mz - CULV_SEAL_Z) < 0.25 and 1066 < mx < 1084: w[4] = 2; n += 1
  return n

def pier1(water, land):
  """1号码头：岸边入口 → 直栈桥伸进北湾（同 3号码头甲板 / 细钢栏 / 落水细桩，不放船）+ 入口牌"""
  F = feats()['pier1']
  root_ref = F['gangway_from']           # 影像上引桥落岸处
  tip = (1045.5, 17.6)
  # 找岸线：从 tip 往 root 方向，第一处离水 ≥ 1.2 m 的陆地点
  dx, dz = _unit(root_ref[0] - tip[0], root_ref[1] - tip[1])
  root = None
  for i in range(0, 260):
    p = (tip[0] + dx * i * 0.1, tip[1] + dz * i * 0.1)
    if land.contains(Point(p)) and water.distance(Point(p)) > 1.4:
      root = p; break
  if root is None: root = root_ref
  L = math.hypot(root[0] - tip[0], root[1] - tip[1])
  spine = [tip] + [(tip[0] + dx * L * k / 4, tip[1] + dz * L * k / 4) for k in (1, 2, 3)] + [root]
  # 牌：入口岸上、偏栈桥左侧 2.4 m，朝岸上来人（-d 方向）
  sx, sz = root[0] + dx * 1.6 - dz * 2.4, root[1] + dz * 1.6 + dx * 2.4
  if not land.contains(Point(sx, sz)) or water.distance(Point(sx, sz)) < 1.5:
    sx, sz = root[0] + dx * 1.6 + dz * 2.4, root[1] + dz * 1.6 - dx * 2.4
  rec = {'spine': [round(v, 2) for p in spine for v in p], 'width': 3.0, 'deckTop': 0.03, 'root': [round(root[0], 2), round(root[1], 2)],
         'sign': {'x': round(sx, 2), 'z': round(sz, 2), 'f': [round(dx, 4), round(dz, 4)], 'lines': ['晋安湖1号码头', "Jin'an Lake Pier 1"]}}
  gap = Polygon([(root[0] + dx * a - dz * b, root[1] + dz * a + dx * b) for a, b in ((-0.6, -1.3), (L * 0.55, -1.3), (L * 0.55, 1.3), (-0.6, 1.3))])
  keep = Point(*root).buffer(3.2)
  print('8B pier1 tip', tip, 'root', [round(v, 2) for v in root], 'len', round(L, 2), 'sign', rec['sign']['x'], rec['sign']['z'])
  return rec, gap, keep

def ferris():
  F = feats()['ferris']
  bx, bz = F['base_centre']
  # 11-30 试 40°（描线猜的方位）：晋安湖牌望去轮面椭圆短轴/长轴 ≈0.41，偏扁 → 按小美「太斜就转正对南岸」改 90°（轮面东西向）：
  # 牌（视线方位 15.7°）≈0.96、3号码头（-51.3°）≈0.62，两处都读成圆
  return {'x': bx, 'z': bz, 'bearing': 90.0, 'bearing_trace': F['plane_bearing_deg'], 'H': 50.0, 'D': 44.0, 'cabins': 48,
          'note': '小美 11-30：不按 1:1（120 m）→ 约 50 m 高；1 组几何并进常开 solid，不点灯；轮面正对南岸'}

def owns(p, water_all, w8):
  """点（远景楼 / 树 / 灯）归 8B：最近的岸在 8B 范围"""
  q = Point(p)
  b = water_all.boundary
  from shapely.ops import nearest_points
  n = nearest_points(b, q)[0]
  return REG.contains(n)

def _lake(water):
  return water if water.geom_type == 'Polygon' else max(water.geoms, key=lambda q: q.area)

def _face(water, p):
  from shapely.ops import nearest_points
  n = nearest_points(water.boundary, p)[0]
  fx, fz = n.x - p.x, n.y - p.y; L = math.hypot(fx, fz) or 1.0
  return fx / L, fz / L, n

AVOID = []
def _avoid():
  if not AVOID:
    F = feats()
    bx, bz = F['ferris']['base_centre']
    AVOID.extend([Point(bx, bz).buffer(F['ferris'].get('plaza_r', 17) + 2), Point(1034.5, 21.0).buffer(5.0)])
  return AVOID

def extras(water, land, region, lamps8a, far8a, LB, HB):
  """8A 灯 / 远景楼：最近岸在 8B 范围的丢掉（西角 / 北头合拢带）；8B 岸另取：灯每 19 m，远景楼每 17 m"""
  lake = _lake(water)
  keepL = []
  for L in lamps8a:
    p = Point(L[0], L[1])
    if water.contains(p):   # 3号栈桥灯
      keepL.append(L); continue
    if owns((L[0], L[1]), water, None) or not land.contains(p): continue
    keepL.append(L)
  keepF = [f for f in far8a if not REG.contains(Point(f[0], f[1])) or f[1] < -24.5 and f[0] > 956]
  keepF = [f for f in keepF if not water.buffer(6.0).contains(Point(f[0], f[1])) and not owns((f[0], f[1]), water, None)]
  newL = []
  try:
    ring = water.buffer(LB * 0.52, quad_segs=6)
  except Exception:
    ring = None
  rings = [ring] if ring is not None and ring.geom_type == 'Polygon' else list(getattr(ring, 'geoms', []))
  for R in rings:
    for line in [R.exterior] + list(R.interiors):
      d = 0.0
      while d < line.length - 1:
        p = line.interpolate(d); d += 19.0
        if not BOX8B.contains(p) or not region.contains(p) or not land.contains(p): continue
        if water.buffer(1.2).contains(p): continue
        fx, fz, n = _face(water, p)
        if not REG.contains(n): continue
        if any(a.contains(p) for a in _avoid()): continue
        if any(math.hypot(p.x - L[0], p.y - L[1]) < 9 for L in keepL + newL): continue
        newL.append([round(p.x, 2), round(p.y, 2), round(fx, 4), round(fz, 4)])
  newL = newL[:26]
  newF = []
  try:
    rf = water.buffer(LB + HB + 26, quad_segs=5)
  except Exception:
    rf = None
  rfs = [rf] if rf is not None and rf.geom_type == 'Polygon' else list(getattr(rf, 'geoms', []))
  for R in rfs:
    line = R.exterior; d = 0.0
    while d < line.length - 1:
      p = line.interpolate(d); d += 17.0
      if not box(CLIP[0] - 30, -140, 1175, CLIP[3] + 30).contains(p): continue
      if water.buffer(2.0).contains(p): continue
      fx, fz, n = _face(water, p)
      if not REG.contains(n): continue
      if any(a.contains(p) for a in _avoid()): continue
      if any(math.hypot(p.x - f[0], p.y - f[1]) < 12 for f in keepF + newF): continue
      newF.append([round(p.x, 2), round(p.y, 2), round(fx, 4), round(fz, 4)])
  print('8B extras: lamps 8A kept', len(keepL), '/', len(lamps8a), 'new', len(newL), '| far kept', len(keepF), '/', len(far8a), 'new', len(newF))
  return keepL + newL, keepF + newF

def trees(water, land, trees8a, LB, HB, lamps, cams):
  keep = [t for t in trees8a if not owns((t[0], t[1]), water, None) and not water.buffer(4.0).contains(Point(t[0], t[1]))]
  out = []
  try:
    tr = water.buffer(LB + HB + 6.5, quad_segs=5)
  except Exception:
    tr = None
  trs = [tr] if tr is not None and tr.geom_type == 'Polygon' else list(getattr(tr, 'geoms', []))
  for R in trs:
    line = R.exterior; d = 0.0
    while d < line.length - 1:
      p = line.interpolate(d); d += 7.0
      if not box(CLIP[0] - 30, -140, 1175, CLIP[3] + 30).contains(p): continue
      if water.buffer(4.0).contains(p): continue
      fx, fz, n = _face(water, p)
      if not REG.contains(n): continue
      if any(a.contains(p) for a in _avoid()): continue
      if any(math.hypot(p.x - L[0], p.y - L[1]) < 3.5 for L in lamps): continue
      k = len(out)
      out.append([round(p.x, 2), round(p.y, 2), round(fx, 3), round(fz, 3), round(0.78 + (k * 7 % 5) * 0.06, 2)])
  # 半岛（西岛）岛心：同款岸树散种（离水 ≥ 5 m、离亭 ≥ 8 m、离路灯 ≥ 3.5 m），确定性抖动
  pen = []
  for j in range(-30, 30):
    for i in range(-30, 30):
      x = 838.0 + i * 5.0 + ((i * 7 + j * 3) % 5 - 2) * 0.8; z = -50.0 + j * 5.0 + ((i * 5 + j * 11) % 5 - 2) * 0.9
      if not (812.0 < x < 905.0 and -80.0 < z < -26.0): continue
      p = Point(x, z)
      if not land.contains(p) or water.distance(p) < 4.5: continue
      if not PEN_LAND.contains(p): continue
      if math.hypot(x - PAVILION[0], z - PAVILION[1]) < 8.0: continue
      if math.hypot(x - PEN_CAM[0], z - PEN_CAM[1]) < 9.0 or LineString([PEN_CAM, PAVILION]).distance(p) < 3.5: continue   # 半岛机位前方 / 视线上不种（不挡亭、不出前景树干）
      if any(math.hypot(x - L[0], z - L[1]) < 3.5 for L in lamps): continue
      if (i * 13 + j * 7) % 4 == 0: continue   # 留空地，不种成整齐方阵
      fx, fz, _ = _face(water, p)
      k = len(pen)
      pen.append([round(x, 2), round(z, 2), round(fx, 3), round(fz, 3), round(0.8 + (k * 7 % 5) * 0.07, 2)])
  print('8B trees: 8A kept', len(keep), '/', len(trees8a), 'new', len(out), 'peninsula', len(pen))
  return keep + out + pen

def _snap_loop(pts, water, land):
  out = []
  for x, z in pts:
    p = Point(x, z)
    if land.contains(p) and water.distance(p) > 1.5:
      out.append([round(x, 2), round(z, 2)]); continue
    best = None
    for r in [i * 0.5 for i in range(1, 24)]:
      for k in range(16):
        a = k * math.pi / 8
        q = Point(x + math.cos(a) * r, z + math.sin(a) * r)
        if land.contains(q) and water.distance(q) > 1.5:
          best = q; break
      if best: break
    if best: out.append([round(best.x, 2), round(best.y, 2)])
  return out

def data(g, water, land, B8):
  D = trace(); F = D['features']
  LW = D.get('lake_loop', {})
  rec = {
    'note': '8B：晋安湖西岸（西汊 + 长洲 + 西岛半岛）+ 北岸 / 北湾；茶香路桥、FB-W/N/S/NB、1号码头、摩天轮（约 50 m，不点灯）；化工河短接头 / 北出水口按暗涵封口（flag 2）。',
    'bridges': B8['ids'],
    'pier1': B8['pier1'],
    'ferris': ferris(),
    'ting': {'x': PAVILION[0], 'z': PAVILION[1], 'f': [1.0, 0.0]},   # 半岛方亭（同琴亭做法，不挂匾 / 不立名牌——实名未知）
    'seams': {'x': SEAM_X, 'z': SEAM_Z},
    'seals': [[796.0, POND_SEAL_Z, 806.6, POND_SEAL_Z], [1074.9, CULV_SEAL_Z, 1077.9, CULV_SEAL_Z]],
    'loop': {k: _snap_loop(v['game'], water, land) for k, v in LW.items() if isinstance(v, dict) and 'game' in v},
    'plates': [{'x': B8['pier1']['sign']['x'], 'z': B8['pier1']['sign']['z'], 'f': B8['pier1']['sign']['f'], 'lines': B8['pier1']['sign']['lines'], 'pier': 1}],
    'area': round(water8b().area, 1),
    'cams': CAMS,
  }
  return rec

# 8B 取景机位 [x, z, lookX, lookZ, pitch, eye, hover]（都站在步道层平地 / 桥面上，离水 ≥ 6 m，前景不贴灯杆树干）
CAMS = {
  'island':   [838.0, -16.0, 826.0, -46.0, 0.08, 1.7, 0],
  'cx_seal':  [804.0, -7.2, 799.5, -3.5, 0.5, 1.2, 1],     # 茶香路桥北栏外悬停，朝北看化工河短接头暗涵封口
  'chaxiang': [794.0, -30.0, 801.0, -13.0, 0.06, 1.7, 0],
  'fbs':      [847.5, -87.75, 858.0, -72.0, 0.06, 1.7, 0],
  'seamw':    [938.0, -26.0, 905.0, -50.0, 0.05, 1.7, 0],
  'north':    [1094.75, 6.75, 1060.0, 40.0, 0.05, 1.7, 0],
  'pier1':    [1027.0, 34.0, 1046.0, 16.0, 0.06, 1.7, 0],
  'culvert':  [1076.4, 73.6, 1076.4, 82.5, 0.33, 0.6, 1],   # FB-NB 北栏外悬停，朝北看出水口暗涵封口
  'peninsula':    [832.0, -64.0, 825.5, -42.0, 0.04, 1.7, 0],    # FB-N 南头下桥，看半岛岛心：亭 + 树
  'ferris_sign':  [1001.5, -102.7, 1027.0, -12.0, -0.22, 1.7, 0],
  'ferris_pier3': [1107.6, -76.5, 1027.0, -12.0, -0.2, 1.7, 1],
}

def streak_cams():
  out = []
  for k, c in CAMS.items():
    if k.startswith('ferris'): continue
    out.append([c[0], c[1], c[2], c[3], 110.0, 40.0, [], c[5]])
  return out
