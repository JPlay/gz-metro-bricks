# 福州内河 8B 走查补测：① 8B 五座桥（茶香路桥 cx1、FB-W / FB-N / FB-S、FB-NB）—— 每座：中线 + 两侧贴栏 + 两条对角线，两向，全程不掉水；
# ② 1号码头栈桥走到头再回岸；③ 化工河短接头 / 北出水口：从岸上横穿 —— 石栏挡住，不掉进短接头；
# ④ 8B 水面故意掉水（西汊、北汊、北湾、南汊）→「回到岸上」回到平步道。
# 用法：FZQS='&t=day'|'&t=night' python tests/e2e/fz_8b_walks.py <base-url> <输出目录>  → WALKRESULT PASS|FAIL + walks8b.json
import asyncio, sys, json, os, math
sys.path.insert(0, os.path.dirname(__file__))
from common import *
from journey import GCLOCK, auto
BASE = sys.argv[1]; OUT = sys.argv[2].rstrip('/'); os.makedirs(OUT, exist_ok=True)
QS = os.environ.get('FZQS', '&t=day'); TAG = 'night' if 't=night' in QS else 'day'

async def main():
  R = {'tag': TAG, 'walks': [], 'pier1': [], 'stubs': [], 'falls': []}
  async with async_playwright() as p:
    b, pg, logs = await open_game(p, BASE + '?q=1' + QS)
    await pg.evaluate(GCLOCK)
    await pg.evaluate(f"__game.setDtMax({float(os.environ.get('FZDT', '0.25'))})")
    await asyncio.sleep(1)
    await pg.evaluate("""(() => { const g=__game; g.east.ensure(); g.east.side='fz'; g.east.cur={st:g.station, loc:'fzmetro', area:'metro'}; g.station.kit.root.setEnabled(false); g.fzMetro.enterFromRailway(g.player); })()""")
    await asyncio.sleep(1.5)
    code = 'fzgmg'
    await pg.evaluate(f"""(async () => {{ const E = await import('/js/data/fz-exits.js'); const X = E.FZ_EXITS['{code}']; const ex = X.attr === 'fzriver' ? X : (X.more || []).find(e => e.attr === 'fzriver'); const m=__game.fzMetro; m.buildStation('{code}'); m.goStreet(ex); }})()""")
    await asyncio.sleep(5)
    if await pg.evaluate('__game.player.view') != 'first':
      await pg.evaluate('__game.toggleView()')
    await pg.evaluate("""window.__ymin === undefined && (window.__ymin = { y: 99, btn: false }, __game.scene.onAfterRenderObservable.add(() => { const p = __game.player.position; if (p.y < window.__ymin.y) window.__ymin.y = p.y; const b = document.getElementById('bShore'); if (b && !b.hidden) window.__ymin.btn = true; }))""")
    async def st():
      return await pg.evaluate("""(async () => { const M = await import('/js/data/fz-river.js'); const S=__game.fzMetro.street, R=S.kit.root.position, p=__game.player.position, b=document.getElementById('bShore');
        const x=p.x-R.x, z=p.z-R.z; return {x:+x.toFixed(2), y:+p.y.toFixed(2), z:+z.toFixed(2), btn: b ? !b.hidden : null, land: M.isLand(x,z), water: M.isWater(x,z)}; })()""")
    Rr = await pg.evaluate("(() => { const p=__game.fzMetro.street.kit.root.position; return [p.x,p.z]; })()")
    A8 = await pg.evaluate("(async () => { const M = await import('/js/data/fz-river.js'); const B = M.FZR.a8a.a8b; return { br: M.BRIDGES.filter(q => q.a8b), pier1: B.pier1, seals: B.seals, okp: null }; })()")
    allok = True
    async def walk(p0, p1, nseg=5):
      await pg.evaluate(f"__game.player.spawn({Rr[0] + p0[0]}, 0.3, {Rr[1] + p0[1]}, 0)"); await asyncio.sleep(1.2)
      await pg.evaluate("window.__ymin.y = 99; window.__ymin.btn = false")
      seq = [[Rr[0] + p0[0] + (p1[0] - p0[0]) * k / nseg, Rr[1] + p0[1] + (p1[1] - p0[1]) * k / nseg] for k in range(1, nseg + 1)]
      r = await auto(pg, seq, False); q = await st(); ym = await pg.evaluate("window.__ymin")
      return r, q, ym
    # ---- ① 桥：直走 / 贴栏 / 对角，两向 ----
    ONLY = set(filter(None, os.environ.get('BRIDGES8B', '').split(',')))
    for BX in A8['br']:
      if ONLY and BX['id'] not in ONLY: continue
      def P(u, v): return [BX['x'] + BX['t'][0] * u + BX['n'][0] * v, BX['z'] + BX['t'][1] * u + BX['n'][1] * v]
      Uw = BX['w'] / 2 - (1.0 if BX['kind'] == 'road' else 0.75)
      # 两头落脚：桥面外 2.5 m 起往回收，取两端都在陆地（不在水里）的最远一档
      E = None
      for e in (2.5, 2.0, 1.5, 1.0, 0.6):
        pts = [P(u, sv * (BX['half'] + e)) for u in (-Uw, 0, Uw) for sv in (-1, 1)]
        good = await pg.evaluate("(async (pts) => { const M = await import('/js/data/fz-river.js'); return pts.every(([x, z]) => M.isLand(x, z) && !M.isWater(x, z)); })", pts)
        if good: E = BX['half'] + e; break
      if E is None: E = BX['half'] + 0.6
      lines = [('middle', (0, -E), (0, E)), ('rail+', (Uw, -E), (Uw, E)), ('rail-', (-Uw, -E), (-Uw, E)), ('diag+', (-Uw, -E), (Uw, E)), ('diag-', (Uw, -E), (-Uw, E))]
      for name, a, c in lines:
        for dirn, s0, s1 in (('fwd', a, c), ('back', c, a)):
          p0 = P(*s0); p1 = P(*s1)
          r, q, ym = await walk(p0, p1)
          good = bool(r) and abs(q['x'] - p1[0]) < 1.5 and abs(q['z'] - p1[1]) < 1.5 and ym['y'] > -2.3 and not ym['btn'] and not q['water']
          allok = allok and good; R['walks'].append([BX['id'], name, dirn, round(E, 2), q, round(ym['y'], 3), ym['btn'], good])
          print('WALK', BX['id'], name, dirn, 'E', round(E, 2), 'end', [q['x'], q['y'], q['z']], 'ymin', round(ym['y'], 3), 'shoreBtn', ym['btn'], 'OK' if good else 'FAIL', flush=True)
    # ---- ② 1号码头：岸 → 栈桥头 → 岸 ----
    J = A8['pier1']; sp = [[J['spine'][i], J['spine'][i + 1]] for i in range(0, len(J['spine']), 2)]
    tip, root = sp[0], sp[-1]; dx, dz = root[0] - tip[0], root[1] - tip[1]; L = math.hypot(dx, dz); ux, uz = dx / L, dz / L
    land0 = [root[0] + ux * 3.0, root[1] + uz * 3.0]; tip1 = [tip[0] + ux * 0.8, tip[1] + uz * 0.8]
    for dirn, p0, p1 in (('out', land0, tip1), ('back', tip1, land0)):
      r, q, ym = await walk(p0, p1, 4)
      good = bool(r) and math.hypot(q['x'] - p1[0], q['z'] - p1[1]) < 1.5 and ym['y'] > -0.3 and not ym['btn']
      allok = allok and good; R['pier1'].append([dirn, q, ym, good])
      print('PIER1', dirn, 'end', [q['x'], q['y'], q['z']], 'ymin', round(ym['y'], 3), 'OK' if good else 'FAIL', flush=True)
    # 栈桥头往外走（横栏挡住，不掉水）
    r, q, ym = await walk(tip1, [tip[0] - ux * 6, tip[1] - uz * 6], 2)
    good = ym['y'] > -0.3 and q['y'] > -0.3 and not ym['btn']
    allok = allok and good; R['pier1'].append(['past-tip', q, ym, good]); print('PIER1 past tip blocked', [q['x'], q['y'], q['z']], 'ymin', round(ym['y'], 3), 'OK' if good else 'FAIL', flush=True)
    # ---- ③ 短接头 / 出水口：从岸上横穿 → 石栏挡住 ----
    # 化工河短接头（茶香路桥北，x 796–806.6，z -8.6..-3.5）：西岸 → 东岸；北出水口窄渠（x≈1075.5–1077.6，z 77–82.5）：西岸 → 东岸
    # ---- ②b 半岛岸边（磨圆后）：FB-N 南头 → 亭东 → 西岸边 → 南岸边 → 亭西，全程不下水 ----
    if not ONLY or 'peninsula' in ONLY:
      PW = [(846.0, -31.5), (838.0, -33.0), (832.0, -35.5), (834.0, -42.0), (834.0, -53.0), (832.0, -66.0), (822.0, -62.0), (817.0, -56.0), (817.5, -46.0)]
      for a, b in zip(PW, PW[1:]):
        r, q, ym = await walk(list(a), list(b), 3)
        good = bool(r) and math.hypot(q['x'] - b[0], q['z'] - b[1]) < 2.5 and ym['y'] > -2.3 and not ym['btn'] and not q['water']   # 矮驳岸草坡最低 -2.0（同桥头判据）；掉水会到 -3
        allok = allok and good; R.setdefault('peninsula', []).append([a, b, q, ym, good])
        print('PEN', a, '->', b, 'end', [q['x'], q['y'], q['z']], 'ymin', round(ym['y'], 3), 'OK' if good else 'FAIL', flush=True)
    STUBS = [('huagong_stub', (790.0, -6.0), (812.0, -6.0), lambda q: q['x'] < 796.0), ('north_outlet', (1071.0, 80.5), (1082.0, 80.5), lambda q: q['x'] < 1074.9)]
    for name, p0, p1, stayed in STUBS:
      r, q, ym = await walk(p0, p1, 3)
      good = stayed(q) and ym['y'] > -0.3 and not ym['btn'] and q['land']
      allok = allok and good; R['stubs'].append([name, q, ym, good])
      print('STUB', name, 'end', [q['x'], q['y'], q['z']], 'ymin', round(ym['y'], 3), 'blocked by rail' if stayed(q) else 'NOT blocked', 'OK' if good else 'FAIL', flush=True)
    # ---- ④ 8B 水面掉水 → 回到岸上 ----
    for name, wet in (('west_channel', (807.0, -55.0)), ('north_channel', (900.0, -45.0)), ('south_channel', (882.0, -72.0)), ('north_bay', (1065.0, 30.0)), ('fbnb_pocket', (1077.0, 74.0))):
      await pg.evaluate(f"__game.player.spawn({Rr[0] + wet[0]}, -2.5, {Rr[1] + wet[1]}, 0)"); await asyncio.sleep(2.5); s2 = await st()
      await pg.evaluate("(() => { const b=document.getElementById('bShore'); if (b && !b.hidden) { b.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true})); b.dispatchEvent(new PointerEvent('pointerup',{bubbles:true})); b.click(); } })()")
      await asyncio.sleep(1.5); s3 = await st()
      good = bool(s2['btn']) and s2['water'] and s3['land'] and s3['y'] > -0.25 and not s3['water']
      allok = allok and good; R['falls'].append([name, s2, s3, good])
      print('FALL', name, 'wet', s2, 'after', s3, 'OK' if good else 'FAIL', flush=True)
    R['errors'] = [l for l in errs(logs) if l[0] in ('error', 'pageerror')]
    allok = allok and not R['errors']
    print('ERRORS', R['errors'][:5])
    print('WALKRESULT', 'PASS' if allok else 'FAIL', flush=True)
    json.dump(R, open(OUT + '/walks8b.json', 'w'), indent=1, default=str)
    await b.close()

asyncio.run(main())
