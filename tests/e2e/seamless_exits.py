# 无缝出口（厦门 + 福州）：站厅 → 北墙出口通道楼梯 → 地面出口亭楼梯井，双向真走（不传送）+ 定点机位截图 + 楼梯上第三人称转镜头 + 性能。
# 用法：python tests/e2e/seamless_exits.py <base-url> <out-dir> <targets>   targets = 'fz:fzqy:B,fz:fznmd:G1,fz:fznmd:B,xm:wsp:4B'（FZQS='&t=night' 夜里）
import asyncio, sys, os, json, time, math
BASE = sys.argv[1]; OUTD = sys.argv[2].rstrip('/') + '/'; TARGETS = [(t.split(':') + [''])[:4] for t in sys.argv[3].split(',')]   # net:code:exit[:norot]
SHOTS = os.environ.get('SXSHOTS', '1') == '1'
sys.argv = [sys.argv[0], BASE, '-', 'q_afz']
sys.path.insert(0, os.path.dirname(__file__))
import fz_river as F
from fz_river import auto, wait, st, log, perf, FullVP, GCLOCK, JUMP, open_game, async_playwright
from common import safe_shot
os.makedirs(OUTD, exist_ok=True)
R = {'qs': F.QS, 'targets': {}, 'fails': []}
XP = dict(HW=1.95, Z0=-7.7, ZT=4.3, KZ=5.1, YC=-6.5, YT=0.06)
SLOPE = (XP['YT'] - XP['YC']) / (XP['ZT'] - XP['Z0'])
def sy(z): return XP['YC'] + (min(XP['ZT'], max(XP['Z0'], z)) - XP['Z0']) * SLOPE
def ok(tag, v, info=None):
    log('CHECK', 'OK ' if v else 'FAIL', tag, json.dumps(info, ensure_ascii=False)[:300] if info is not None else '')
    if not v: R['fails'].append([tag, info])
    return v
M = lambda net: '__game.fzMetro' if net == 'fz' else '__game.xmMetro'
async def info(pg, net): return await pg.evaluate(f"(() => {{ const m = {M(net)}, i = m.info(); return {{ side: i.side, vis: i.vis, portals: i.portals, street: !!m.street, zone: __game.state().zone, pos: __game.state().pos, code: m.code, reanchors: i.reanchors, night: !!(m.street && m.street.night && m.street.night.on) || !!(m.activeP && m.activeP.street.night && m.activeP.street.night.on), nmode: m.activeP && m.activeP.street.night ? m.activeP.street.night.mode : null, shore: !!(document.getElementById('bShore') && !document.getElementById('bShore').hidden) }}; }})()")
async def pose(pg, x, y, z, yaw, pitch, dist=None, settle=1.2):
    d = f'__game.player.dist = {dist};' if dist else ''
    # 测试机位是瞬移：落到地下（不在出口通道里）时手动切回车站一侧，正常走路不会出现
    await pg.evaluate(f"(() => {{ const p = __game.player; p.spawn({x}, {y}, {z}, {yaw}); p.pitch = {pitch}; {d} for (const m of [__game.fzMetro, __game.xmMetro]) if (m && m.station && m.side === 'street' && {y} < -1.8) m.toStation(m.laneOf(p.position) || m.activeP); }})()")
    await asyncio.sleep(settle)
async def look(pg, yaw, pitch, settle=0.8):
    await pg.evaluate(f"(() => {{ const p = __game.player; p.yaw = {yaw}; p.pitch = {pitch}; }})()"); await asyncio.sleep(settle)
async def snap(pg, T, name, net):
    async with FullVP(pg):
        pf = await perf(pg, 4, 0.3)
        i = await info(pg, net)
        path = OUTD + f"{T['tag']}_{name}.jpg"
        if SHOTS: await safe_shot(pg, path=path, type='jpeg', quality=72)
    ok(f"{T['tag']}:{name}:noShoreButton", not i['shore'], i['pos'])
    T['shots'][name] = {'perf': pf, 'side': i['side'], 'vis': i['vis'], 'zone': i['zone'], 'pos': i['pos'], 'night': i['night'], 'nmode': i['nmode']}
    log('SNAP', T['tag'], name, pf, i['side'], i['vis'], i['zone'], i['pos'])
    ok(f"{T['tag']}:{name}:budget", pf['tris'] <= 90000 and pf['draws'] <= 50, pf)
    return pf
async def run_target(pg, net, code, n, flags=''):
    tag = f'{net}_{code}_{n}'; T = R['targets'][tag] = {'tag': tag, 'shots': {}, 'walk': {}}
    O = 5000 if net == 'fz' else 3000
    t0 = time.time()
    ex = await pg.evaluate(f"""(() => {{ const m = {M(net)}; const t0 = performance.now(); m.buildStation('{code}'); const ms = performance.now() - t0;
      const P = m.portals.find(q => q.ex.n === '{n}'); return P ? {{ x: P.ex.x, O: P.O, ms, n: m.portals.length }} : {{ ms, none: true }}; }})()""")
    T['build_ms'] = round(ex['ms']); log('BUILD', tag, ex)
    # 列车确定状态：全部不在站（不替换 update，出口切换 portalTick 在 update 里）
    await pg.evaluate(f"(() => {{ const m = {M(net)}; for (const s of m.slots) {{ m.doors(s, 0); s.train.setVisible(false); s.state = 'away'; s.t = 1e9; }} }})()")
    if not ok(f'{tag}:portal', not ex.get('none'), ex): return
    X = O + ex['x']; KZ = ex['O']['z']
    # —— 1. 站厅里朝北看门洞（上楼前）
    await pose(pg, X, -6.45, -14.5, 0, 0.12, 4.2, 2.0)
    i = await info(pg, net); ok(f'{tag}:startStation', i['side'] == 'station' and not i['street'], i)
    await snap(pg, T, 'a_conc_lookN', net)
    # —— 2. 真走上去（autopilot，不传送）：站厅 → 楼梯脚 → 楼梯 → 亭里 → 亭外
    await pg.evaluate('window.__jmp.max=0; window.__jmp.last=null')
    sides = []
    for z in (-9.0, -3.0, 2.0, KZ - 1.5, KZ + 4.0):
        okw = await auto(pg, [[X, z]], False); i = await info(pg, net); sides.append([z, okw, i['side'], i['vis'], round(i['pos'][1], 2), i['shore']])
    J = await pg.evaluate('window.__jmp'); T['walk']['up'] = {'sides': sides, 'jmpMax': J['max']}
    i = await info(pg, net)
    ok(f'{tag}:walkUp', i['side'] == 'street' and i['street'] and abs(i['pos'][2] - (KZ + 4.0)) < 1.5 and J['max'] < 1.0, {'sides': sides, 'jmp': J['max'], 'pos': i['pos']})
    # —— 3. 街上回头看亭子 / 亭里往下看楼梯井
    await pose(pg, X + 0.5, 0.1, KZ + 5.5, math.pi, 0.12, 5.0, 2.0); await snap(pg, T, 'b_street_kiosk', net)
    await pose(pg, X, 0.1, KZ - 0.2, math.pi, 0.45, 3.2, 2.0); await snap(pg, T, 'c_down_top', net)
    # —— 4. 真走下去：亭外 → 亭里 → 楼梯 → 站厅
    await pose(pg, X, 0.1, KZ + 5, math.pi, 0.1, 4.2, 1.5)
    await pg.evaluate('window.__jmp.max=0; window.__jmp.last=null'); sides = []
    for z in (KZ + 0.6, 1.0, -4.0, -9.5, -13.0):
        okw = await auto(pg, [[X, z]], False); i = await info(pg, net); sides.append([z, okw, i['side'], i['vis'], round(i['pos'][1], 2), i['shore']])
    J = await pg.evaluate('window.__jmp'); T['walk']['down'] = {'sides': sides, 'jmpMax': J['max']}
    i = await info(pg, net)
    ok(f'{tag}:walkDown', i['side'] == 'station' and not i['street'] and i['zone'] == 'concourse' and J['max'] < 1.0, {'sides': sides, 'jmp': J['max'], 'pos': i['pos'], 'zone': i['zone']})
    # —— 5. 楼梯上往上看（地下，街区 mouth）/ 楼梯中段往下看
    await pose(pg, X, sy(-4.5) + 0.05, -4.5, 0, -0.3, 4.2, 2.0); await snap(pg, T, 'd_up_mid', net)
    await pose(pg, X, sy(1.0) + 0.05, 1.0, 0, -0.25, 4.2, 2.0); await snap(pg, T, 'e_up_high', net)
    await pose(pg, X, sy(0.0) + 0.05, 0.0, math.pi, 0.3, 4.2, 2.0); await snap(pg, T, 'f_down_mid', net)
    # —— 6. 楼梯上第三人称转一圈（两档俯仰），看镜头会不会钻墙 / 露出地下空洞
    for zz, lab in (() if 'norot' in flags else ((-3.5, 'low'), (2.6, 'high'))):
        await pose(pg, X, sy(zz) + 0.05, zz, 0, 0.3, 4.2, 1.5)
        for k in range(8):
            yaw = k * math.pi / 4
            for pt in (0.45, -0.3):
                await look(pg, yaw, pt, 0.9)
                nm = f'g_rot_{lab}_{k}_{"hi" if pt > 0 else "lo"}'
                if (k % 2 == 0 and pt > 0) or k in (2, 6): await snap(pg, T, nm, net)
                else:
                    async with FullVP(pg): pf = await perf(pg, 2, 0.25)
                    T['shots'][nm] = {'perf': pf}; ok(f'{tag}:{nm}:budget', pf['tris'] <= 90000 and pf['draws'] <= 50, pf)
                cp = await pg.evaluate('(() => { const c = __game.scene.activeCamera.globalPosition; return [c.x, c.y, c.z]; })()')
                inside = abs(cp[0] - X) < XP['HW'] + 0.05 or cp[1] > -0.02
                T['shots'][nm]['cam'] = [round(v, 2) for v in cp]
                ok(f'{tag}:{nm}:camInLane', inside, cp)
    # —— 7. 站厅（列车确定状态：全部不在站），朝四个方向
    T['ms'] = round((time.time() - t0) * 1000)
async def run_reanchor(pg, code, n, other):
    # 内河：从 code 的出口上到河边 → 走到同一片河网里另一个站（other）的出口亭前 → 河网整体换对齐（人 / 镜头同帧平移，画面不跳）→ 走下 other 的楼梯进站
    tag = f'rv_{code}_{n}_{other}'; T = R['targets'][tag] = {'tag': tag, 'shots': {}, 'walk': {}}
    r = await pg.evaluate(f"""(() => {{ const m = __game.fzMetro; m.buildStation('{code}'); const P = m.portals.find(q => q.ex.n === '{n}'); m.goStreet(P.ex);
      const st = m.street, K = Object.values(st.others).find(k => k.code === '{other}'); if (!K) return {{ none: true, others: st.others.map(k => k.code + ':' + k.n) }};
      const R0 = st.kit.root.position; return {{ K: {{ x: K.x + R0.x, z: K.z + R0.z, n: K.n }}, R0: [R0.x, R0.z] }}; }})()""")
    log('RV', tag, r)
    if not ok(f'{tag}:otherKiosk', not r.get('none'), r): return
    K = r['K']
    await pose(pg, K['x'], 0.2, K['z'] + 4.5, math.pi, 0.12, 4.2, 3.0)
    await wait(pg, f"__game.fzMetro.code === '{other}'", 20)
    i = await info(pg, 'fz'); q = await pg.evaluate("(() => { const m = __game.fzMetro, P = m.activeP; return { code: m.code, last: m.lastReanchor, O: P && P.O, n: P && P.ex.n, root: [m.street.kit.root.position.x, m.street.kit.root.position.z], pos: __game.state().pos }; })()")
    T['reanchor'] = q; ok(f'{tag}:reanchored', q['code'] == other and i['side'] == 'street' and abs(q['pos'][2] - (q['O']['z'] + 4.5)) < 1.0, q)
    await snap(pg, T, 'a_after_reanchor', 'fz')
    X, KZ = q['O']['x'], q['O']['z']
    await pg.evaluate('window.__jmp.max=0; window.__jmp.last=null'); sides = []
    for z in (KZ + 0.6, 1.0, -4.0, -9.5, -13.0):
        okw = await auto(pg, [[X, z]], False); i = await info(pg, 'fz'); sides.append([z, okw, i['side'], i['vis'], round(i['pos'][1], 2), i['shore']])
    J = await pg.evaluate('window.__jmp'); i = await info(pg, 'fz')
    ok(f'{tag}:walkDownOther', i['side'] == 'station' and i['code'] == other and i['zone'] == 'concourse' and J['max'] < 1.0, {'sides': sides, 'jmp': J['max'], 'zone': i['zone']})
    await snap(pg, T, 'b_concourse_other', 'fz')
async def main():
    T0 = time.time()
    async with async_playwright() as p:
        b, pg, logs = await open_game(p, BASE + '?q=1' + F.QS)
        await pg.evaluate(GCLOCK); await pg.evaluate(JUMP); await pg.evaluate(f"__game.setDtMax({float(os.environ.get('FZDT', '0.25'))})"); await asyncio.sleep(1)
        if F.HALF: await F._vp(pg, F.HALF_VP)
        cur = None
        for net, code, n, flags in TARGETS:
            if net != cur:
                side = 'xm' if net == 'xm' else 'fz'
                # 换城市 = 先离开另一边的地铁（游戏里走 exitToRailway 会 disposePortals；测试直接切，要手动收掉，不然福州的夜空 / 街区留着）
                await pg.evaluate("(() => { for (const m of [__game.fzMetro, __game.xmMetro]) if (m && m.portals && m.portals.length) m.disposePortals(); })()")
                await pg.evaluate(f"""(() => {{ const g=__game; g.east.ensure(); g.east.side='{side}'; g.east.cur={{st:g.station, loc:'{side}metro', area:'metro'}}; g.station.kit.root.setEnabled(false); {M('xm' if net == 'xm' else 'fz')}.enterFromRailway(g.player); }})()""")
                await asyncio.sleep(1.5); cur = net
            # 列车：全部不在站（确定性）
            try: await (run_reanchor(pg, code, n, flags) if net == 'rv' else run_target(pg, net, code, n, flags))
            except Exception as e: ok(f'{net}:{code}:{n}:exception', False, str(e)[:300])
        R['errors'] = [l for l in __import__('common').errs(logs) if l[0] in ('error', 'pageerror')][:20]
        ok('noPageErrors', not R['errors'], R['errors'])
        R['secs'] = round(time.time() - T0)
        await b.close()
    json.dump(R, open(OUTD + 'result.json', 'w'), ensure_ascii=False, indent=1)
    print('SX_DONE', 'fails', len(R['fails']), R['secs'], flush=True)
asyncio.run(main())
