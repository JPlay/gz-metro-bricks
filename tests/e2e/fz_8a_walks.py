# 福州内河 8A 走查补测（小美 93e2f83）：① 福新东路西幅桥面 —— 沿路直走（中间 / 两侧人行道）+ 两条对角线，两向，全程不掉水；
# ② 3号水湾铺砖坡 —— 正好站在三角形棱上（含 z=-60 格缝）不下沉，坡上上下走。
# 用法：FZQS='&t=day'|'&t=night' python tests/e2e/fz_8a_walks.py <base-url> <输出目录>  → WALKRESULT PASS|FAIL + walks.json
import asyncio, sys, json, os, math
sys.path.insert(0, os.path.dirname(__file__))
from common import *
from journey import GCLOCK
from perfhud import perf
BASE = sys.argv[1]; OUT = sys.argv[2].rstrip('/'); os.makedirs(OUT, exist_ok=True)
QS = os.environ.get('FZQS', '&t=day'); TAG = 'night' if 't=night' in QS else 'day'
SPOTS = """(async () => {
  const M = await import('/js/data/fz-river.js');
  const A = M.FZR.a8a;
  if (!A || !A.cams) return [];
  const cam = (name, c) => [name, c.x, c.z, c.look[0], c.look[2], (c.pitch != null ? c.pitch : 0.04), c.y || 1.6, 1];
  const out = [];
  if (A.cams.inlet) out.push(cam('inlet', A.cams.inlet));
  if (A.cams.pier3) out.push(cam('pier3', A.cams.pier3));
  return out;
})()"""

async def main():
  R = {'tag': TAG, 'cases': []}
  async with async_playwright() as p:
    b, pg, logs = await open_game(p, BASE + '?q=1' + QS)
    await pg.evaluate(GCLOCK)
    await pg.evaluate(f"__game.setDtMax({float(os.environ.get('FZDT', '0.25'))})")
    await asyncio.sleep(1)
    await pg.evaluate("""(() => { const g=__game; g.east.ensure(); g.east.side='fz'; g.east.cur={st:g.station, loc:'fzmetro', area:'metro'}; g.station.kit.root.setEnabled(false); g.fzMetro.enterFromRailway(g.player); })()""")
    await asyncio.sleep(1.5)
    code = os.environ.get('FZKIOSK', 'fzgmg')  # 光明港 D，与 3B 凤坂河同一入口
    await pg.evaluate(f"""(async () => {{ const E = await import('/js/data/fz-exits.js'); const X = E.FZ_EXITS['{code}']; const ex = X.attr === 'fzriver' ? X : (X.more || []).find(e => e.attr === 'fzriver'); const m=__game.fzMetro; m.buildStation('{code}'); m.goStreet(ex); }})()""")
    await asyncio.sleep(5)
    si = await pg.evaluate('__game.fzMetro.street ? __game.fzMetro.street.info() : null')
    R['street'] = si
    print('street', json.dumps({k: (si or {}).get(k) for k in ('kiosk', 'net', 'night')}), flush=True)
    if await pg.evaluate('__game.player.view') != 'first':
      await pg.evaluate('__game.toggleView()')
    async def put(x, y, z):
      await pg.evaluate(f"(() => {{ const S=__game.fzMetro.street, R=S.kit.root.position, pl=__game.player; pl.position.x=R.x+({x}); pl.position.y={y}; pl.position.z=R.z+({z}); pl.vy=0; }})()")
    from journey import auto
    await pg.evaluate("""window.__ymin === undefined && (window.__ymin = { y: 99 }, __game.scene.onAfterRenderObservable.add(() => { const p = __game.player.position; if (p.y < window.__ymin.y) window.__ymin.y = p.y; }))""")
    async def pos():
      return await pg.evaluate("(() => { const R=__game.fzMetro.street.kit.root.position, p=__game.player.position; return [+(p.x-R.x).toFixed(3), +p.y.toFixed(3), +(p.z-R.z).toFixed(3)]; })()")
    Rr = await pg.evaluate("(() => { const p=__game.fzMetro.street.kit.root.position; return [p.x,p.z]; })()")
    ok = True; R['walks'] = []; R['edges'] = []
    # ---- ① 福新东路 ----
    BX = await pg.evaluate("(async () => { const M = await import('/js/data/fz-river.js'); return M.BRIDGES.find(q => q.id === 'fx1'); })()")
    def P(u, v): return [BX['x'] + BX['t'][0] * u + BX['n'][0] * v, BX['z'] + BX['t'][1] * u + BX['n'][1] * v]
    E = BX['half'] + 2.5; Uw = BX['w'] / 2 - 1.0
    lines = [('middle', (0, -E), (0, E)), ('sidewalk+', (Uw, -E), (Uw, E)), ('sidewalk-', (-Uw, -E), (-Uw, E)),
             ('diag+', (-Uw, -E), (Uw, E)), ('diag-', (Uw, -E), (-Uw, E))]
    PARTS = os.environ.get('WALKS', 'fx,bay').split(',')
    for name, a, c in (lines if 'fx' in PARTS else []):
      for dirn, s0, s1 in (('fwd', a, c), ('back', c, a)):
        p0 = P(*s0); p1 = P(*s1)
        await pg.evaluate(f"__game.player.spawn({Rr[0] + p0[0]}, 0.3, {Rr[1] + p0[1]}, 0)"); await asyncio.sleep(1.2)
        await pg.evaluate("window.__ymin.y = 99")
        nseg = 6; seq = [[Rr[0] + p0[0] + (p1[0] - p0[0]) * k / nseg, Rr[1] + p0[1] + (p1[1] - p0[1]) * k / nseg] for k in range(1, nseg + 1)]
        r = await auto(pg, seq, False)   # autopilot 每段 12 s 游戏时间上限：37 m 分 6 段走
        q = await pos(); ymin = await pg.evaluate("window.__ymin.y")
        good = bool(r) and abs(q[0] - p1[0]) < 1.5 and abs(q[2] - p1[1]) < 1.5 and ymin > -0.3
        ok = ok and good; R['walks'].append([name, dirn, s0, s1, q, ymin, good])
        print('WALK fx1', name, dirn, 'end', q, 'ymin', round(ymin, 3), 'OK' if good else 'FAIL', flush=True)
    # ---- ② 3号水湾铺砖坡：三角形棱上站 8 s ----
    pts = await pg.evaluate("""(async () => { const M = await import('/js/data/fz-river.js'); const L = M.FZR.land, out = [];
      for (const key of Object.keys(L)) { const c = L[key]; if (!c.y) continue;
        for (let t = 0; t < c.i.length; t += 3) for (let k = 0; k < 3; k++) { const a = c.i[t + k], d = c.i[t + (k + 1) % 3];
          const ax = c.p[2*a], az = c.p[2*a+1], dx = c.p[2*d], dz = c.p[2*d+1], ay = c.y[a], dy = c.y[d];
          if (ax < 1090 || ax > 1118 || az < -78 || az > -42) continue;
          if (Math.min(ay, dy) > -0.3 || Math.max(ay, dy) < -1.9 || Math.abs(ay - dy) < 0.1) continue;   // 斜棱（两端高差 ≥ 0.1），坡中段
          if (Math.hypot(dx - ax, dz - az) < 1.0) continue;
          out.push([+(ax + (dx - ax) * 0.5).toFixed(6), +(az + (dz - az) * 0.5).toFixed(6), +((ay + dy) / 2).toFixed(3), key]); } }
      return out; })()""")
    seen = set(); sel = []
    for q in sorted(pts, key=lambda q: (round(q[0]), round(q[1]))):
      k = (round(q[0] / 3), round(q[1] / 3))
      if k in seen: continue
      seen.add(k); sel.append(q)
    sel = sel[:10] + [[1102.2, -60.0, None, 'seam'], [1103.5, -60.0, None, 'seam'], [1102.0, -60.0, None, 'seam-vertex']]
    async def top(x, z):   # 最上面的碰撞体（名字, y）
      return await pg.evaluate(f"(() => {{ const R=__game.fzMetro.street.kit.root.position, B=BABYLON; const h=__game.scene.pickWithRay(new B.Ray(new B.Vector3(R.x+({x}), 6, R.z+({z})), new B.Vector3(0,-1,0), 12), m => m.checkCollisions && m.isEnabled() && m !== __game.player.collider); return h && h.hit ? [h.pickedMesh.name, h.pickedPoint.y] : [null, null]; }})()")
    for x, z, y_e, key in (sel if 'bay' in PARTS else []):
      nm, gy = await top(x, z)
      if not nm or not nm.startswith('fzrLand'):
        print('EDGE skip (not bare ramp)', key, x, z, nm, flush=True); continue
      await pg.evaluate(f"(() => {{ const R=__game.fzMetro.street.kit.root.position, pl=__game.player; pl.position.x=R.x+({x}); pl.position.y={gy}+0.6; pl.position.z=R.z+({z}); pl.vy=0; }})()")
      await asyncio.sleep(1.5); y1 = (await pos())[1]; await asyncio.sleep(8.0); q = await pos()
      good = q[1] > gy - 0.03 and abs(q[1] - y1) < 0.02 and abs(q[0] - x) < 0.05 and abs(q[2] - z) < 0.05
      ok = ok and good; R['edges'].append([x, z, key, gy, y1, q, good])
      print('EDGE', key, x, z, 'ground', round(gy, 3), 'after1.5', y1, 'after9.5', q[1], 'OK' if good else 'FAIL', flush=True)
    # 坡上上下走（从坡顶走到驳岸边再回来）
    BAYW = (('down', (1112.0, -66.0), (1101.0, -61.0)), ('up', (1101.0, -61.0), (1112.0, -66.0)), ('along', (1108.5, -76.0), (1107.5, -50.0)))
    for name, a, c in (BAYW if 'bay' in PARTS else ()):
      await pg.evaluate(f"__game.player.spawn({Rr[0] + a[0]}, 0.3, {Rr[1] + a[1]}, 0)"); await asyncio.sleep(1.5)
      await pg.evaluate("window.__ymin.y = 99")
      seq = [[Rr[0] + a[0] + (c[0] - a[0]) * k / 4, Rr[1] + a[1] + (c[1] - a[1]) * k / 4] for k in range(1, 5)]
      r = await auto(pg, seq, False); await asyncio.sleep(1.0); q = await pos()
      _, gy = await top(q[0], q[2])
      good = bool(r) and gy is not None and abs(q[1] - gy) < 0.06 and math.hypot(q[0] - c[0], q[2] - c[1]) < 1.5
      ok = ok and good; R['walks'].append(['bay', name, a, c, q, gy, good])
      print('WALK bay', name, 'end', q, 'ground', gy, 'OK' if good else 'FAIL', flush=True)
    print('WALKRESULT', 'PASS' if ok else 'FAIL', flush=True)
    json.dump(R, open(OUT + '/walks.json', 'w'), indent=1, default=str)
    await b.close()

asyncio.run(main())
