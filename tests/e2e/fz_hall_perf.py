# 站厅性能（确定性）：同一个机位、固定列车状态（全部不在站 / 全部停站开门），4 个正交朝向峰值，每个状态重复采样 N 次；
# 另外采一段「列车照常跑」的实况，说明以前 q:concourse 的波动来自列车。只用来量，不改产品。
# 用法：python tests/e2e/fz_hall_perf.py <base-url> <out.json> [afz,gmg,lhs,qy]   （FZQS='&t=day' / '&t=night'）
import asyncio, sys, os, json, time
BASE = sys.argv[1]; OUTJ = sys.argv[2]; WHICH = (sys.argv[3] if len(sys.argv) > 3 else 'afz,gmg').split(',')
sys.argv = [sys.argv[0], BASE, '-', 'q_afz']
sys.path.insert(0, os.path.dirname(__file__))
import fz_river as F
from fz_river import FO, auto, wait, st, log, FullVP, perf, mod, nav, enter_kiosk, night_base, async_playwright, open_game, GCLOCK, JUMP
POSE = (FO + 4, -11)   # q:concourse 机位（A 口通道走进来、出入口信息牌前）
TRAINS = """(mode => { const m = __game.fzMetro;
  if (mode === 'live') { delete m.update; m.__frozen = false; return m.slots.map(s => [s.line, s.step, s.state, s.train.root.isEnabled()]); }
  if (!m.__frozen) { m.update = function () {}; m.__frozen = true; }
  for (const s of m.slots) { const tr = s.train;
    if (mode === 'none') { m.doors(s, 0); tr.setVisible(false); s.state = 'away'; s.t = 1e9; }
    else { const nx = m.S.next(s.line, m.code, s.step); tr.setLine(s.line, m.net); tr.setMap(s.line, m.code, s.step, nx); tr.setDoors(1, 0); tr.setDoors(-1, 0);
      tr.setVisible(true); m.setX(s, 0); m.doors(s, 1); s.state = 'dwell'; s.t = 1e9; } }
  return m.slots.map(s => [s.line, s.step, s.state, s.train.root.isEnabled()]); })"""
OUT = {'qs': F.QS, 'base': BASE, 'pose': POSE, 'sets': {}}
async def pose(pg):
    s = await st(pg); await auto(pg, [[POSE[0], POSE[1]]], False)
    await pg.evaluate(f"(() => {{ const p = __game.player.position; p.x = {POSE[0]}; p.z = {POSE[1]}; }})()"); await asyncio.sleep(1.0)
    s = await st(pg); return s['pos'], s['zone']
async def four(pg):
    rows = []
    async with FullVP(pg):
        for k in range(4):
            await pg.evaluate(f'__game.player.yaw = {k} * Math.PI / 2; __game.player.pitch = 0.08')
            rows.append(await perf(pg, 3, 0.3))
    return {'tris': max(r['tris'] for r in rows), 'draws': max(r['draws'] for r in rows), 'meshes': max(r['meshes'] for r in rows), 'yaw': rows}
async def measure(pg, tag, reps=3, live=6):
    p, z = await pose(pg); R = OUT['sets'][tag] = {'pos': p, 'zone': z}
    for mode in ('none', 'docked'):
        R[mode] = {'trains': await pg.evaluate(TRAINS, mode), 'reps': []}; await asyncio.sleep(1.0)
        for _ in range(reps): R[mode]['reps'].append(await four(pg))
    R['live'] = {'trains0': await pg.evaluate(TRAINS, 'live'), 'reps': []}
    for _ in range(live):
        await asyncio.sleep(3.0); d = await four(pg); d['trains'] = await pg.evaluate("__game.fzMetro.slots.map(s => [s.line, s.step, s.state, s.train.root.isEnabled()])"); R['live']['reps'].append(d)
    log('HALL', tag, {m: [(r['tris'], r['draws'], r['meshes']) for r in R[m]['reps']] for m in ('none', 'docked', 'live')})
async def to_concourse(pg, code):
    info = await pg.evaluate(f"""(() => {{ const m=__game.fzMetro; __game.east.cur.loc='fzmetro'; __game.east.cur.area='metro'; const st=m.buildStation('{code}'); const P=st.platforms.find(p=>p.up); return P ? {{ zm:(P.up.z0+P.up.z1)/2 }} : null; }})()""")
    zm = info['zm']; await pg.evaluate(f"__game.player.spawn({FO}+2, -12.95, {zm}, -Math.PI/2)"); await asyncio.sleep(1)
    await auto(pg, [[FO - 3, zm], [FO - 12, zm]], True); await auto(pg, [[FO - 21.5, zm]], True); await auto(pg, [[FO - 22, -6], [FO - 15, -12]], True)
async def out_to_river(pg, code):
    ex = await pg.evaluate(f"(async () => {{ const E = await import('/js/data/fz-exits.js'); const e = E.FZ_EXITS['{code}']; return [e, ...(e.more || [])].find(x => x.attr === 'fzriver') || null; }})()")
    if not ex: return False
    await pg.evaluate(TRAINS, 'live'); await night_base(pg); exx = ex['x']
    await auto(pg, [[FO + exx, -9.5]], True); await auto(pg, [[FO + exx, 2.0], [FO + exx, 8.6]], True)
    if not await pg.evaluate('!!__game.fzMetro.street'): s = await st(pg); await auto(pg, [[FO + exx, s['pos'][2] + 4], [FO + exx, 8.6]], True)
    return await wait(pg, '!!__game.fzMetro.street', 8)
async def back_in(pg, code):
    await asyncio.sleep(1.5); D = await mod(pg); await nav(pg)
    okk, s, m = await enter_kiosk(pg, D, code); await asyncio.sleep(0.5)
    await auto(pg, [[FO + 10, -14], [FO + 4, -11]], False); return okk
async def main():
    T0 = time.time()
    async with async_playwright() as p:
        b, pg, logs = await open_game(p, BASE + '?q=1' + F.QS)
        await pg.evaluate(GCLOCK); await pg.evaluate(JUMP); await pg.evaluate(f"__game.setDtMax({float(os.environ.get('FZDT', '0.25'))})"); await asyncio.sleep(1)
        if F.HALF: await F._vp(pg, F.HALF_VP)
        await pg.evaluate("""(() => { const g=__game; g.east.ensure(); g.east.side='fz'; g.east.cur={st:g.station, loc:'fzmetro', area:'metro'}; g.station.kit.root.setEnabled(false); g.fzMetro.enterFromRailway(g.player); })()""")
        await asyncio.sleep(1.5)
        await pg.evaluate("window.__fzNavRes = 0.35")
        for key, code in (('afz', 'fzafz'), ('gmg', 'fzgmg'), ('lhs', 'fzlhs'), ('qy', 'fzqy')):
            if key not in WHICH: continue
            await to_concourse(pg, code); await measure(pg, f'{key}:fresh')
            await to_concourse(pg, code)
            if await out_to_river(pg, code):
                OUT['sets'].setdefault('_river', []).append([code, await pg.evaluate('__game.fzMetro.street.info().night')])
                if await back_in(pg, code): await measure(pg, f'{key}:afterRiver')
                else: OUT['sets'][f'{key}:afterRiver'] = 'enter_kiosk failed'
            else: OUT['sets'][f'{key}:afterRiver'] = 'no fzriver exit on this tree'
        OUT['errors'] = [l for l in F.errs(logs) if l[0] in ('error', 'pageerror')]; OUT['secs'] = round(time.time() - T0)
        await b.close()
    json.dump(OUT, open(OUTJ, 'w'), ensure_ascii=False, indent=1); print('HALL_DONE', OUTJ, OUT['secs'])
if __name__ == '__main__':
    asyncio.run(main())
