/*
 * 厦门地铁运营：和广州 Metro（js/game/service.js）同一套状态机，跑在 XO 区域、用 XM_LINES。
 * 列车复用 Train 类（net='xm' 涂装 + 线路图）；隧道仍在 y=-300。
 * 国铁厦门北站付费区进站后由 EastCtl 把控制权交给这里。
 */
import { Train, HALF } from '../world/train.js';
import { Geo, hex } from '../core/geo.js';
import { mats } from '../core/mats.js';
import { XM_LINES, xmNext, xmDirFor } from '../data/xm-lines.js';
import { XmStation, XM_PY, XM_NET, exitList } from '../world/xmMetro.js';
import { XmStreet, XM_EXITS, XM_STREET } from '../world/xmStreet.js';
import { XP, kioskOrigin, inHole } from '../world/exitPortal.js';
import { Render } from '../core/render.js';
import { XO } from '../world/xmn.js';
import * as Ann from '../audio/announcements.js';
import { xmExitSegs, xmDepartSegs } from '../data/phrases.js';
import { cruiseDone } from './service.js';
const B = window.BABYLON;
const TUN_Y = -300, ARR_T = 9, D0 = 100, VMAX = 22;
/** 城市地铁描述（厦门默认）：福州传自己的一份（js/game/fzService.js）。状态机、隧道、出站 / 回国铁流程两城共用 */
export const XM_SVC = {
  N: XM_NET, net: 'xm', ev: 'xm', ids: [10, 11],
  station: (scene, code) => new XmStation(scene, code),
  street: (scene, code, ex, O) => new XmStreet(scene, code, O ? { ...XM_STREET, O } : XM_STREET, ex),
  /** 同一个街区对象能不能给几个出口 / 相邻站共用（厦门：每个出口一个街区） */
  streetKey: (code, ex) => code + ':' + (ex.attr || ex.n || ''),
  next: xmNext,
  ann: { platform: Ann.xmPlatform, depart: Ann.xmDepart, arrive: Ann.arrive, welcome: Ann.welcome, exit: Ann.xmExit, doorsClosing: Ann.xmDoorsClosing },
  exitSegs: xmExitSegs, departSegs: xmDepartSegs,
  /** 这个站能不能从站厅出口走到街区（厦门北没有出口街区：XM_EXITS 里本来就没有 xmnb） */
  streetAt: code => !!XM_EXITS[code],
};

export class XmMetro {
  constructor(scene, ctx, S = XM_SVC) {
    this.scene = scene; this.ctx = ctx; // { player, Audio, events, onTunnel, getRailway }
    this.S = S; this.N = S.N; this.net = S.net;
    this.dirKey = (line, step) => Object.keys(this.N.LINES[line].dirs).find(d => this.N.LINES[line].dirs[d].step === step);
    this.trains = S.ids.map(i => this.makeTrain(i));
    this.slots = []; this.ride = null; this.legs = 0; this.station = null; this.code = null;
    this.portals = []; this.activeP = null; this.side = 'station';
    this.buildTunnel();
  }
  makeTrain(i) {
    const t = new Train(this.scene, i); t.net = this.net; t.setVisible(false);
    t.root.getChildMeshes(false).forEach(m => { m.layerMask = 0x10000000; });
    (t.pax || []).forEach(({ p }) => { if (p && p.mesh) p.mesh.setEnabled(false); });  // 少乘客省 draw
    if (this.ctx.onNewTrain) this.ctx.onNewTrain(t);
    return t;
  }
  buildTunnel() {
    const M = mats(this.scene), g = new Geo(), gl = new Geo(), root = this.tunnel = new B.TransformNode(this.net + 'RideTunnel', this.scene);
    g.slab(-90, 90, -1.75, -1.35, -2.6, 2.6, hex('#4A5260'));
    for (const z of [-0.72, 0.72]) g.slab(-90, 90, -1.35, -1.2, z - 0.05, z + 0.05, hex('#B8C0C8'));
    for (const s of [-1, 1]) g.slab(-90, 90, -1.75, 3.6, s * 2.3, s * 2.6, hex('#596170'));
    g.slab(-90, 90, 3.6, 3.9, -2.6, 2.6, hex('#596170'));
    const m1 = g.toMesh('xmTunWalls', this.scene, M.solid, root);
    gl.box(0, 2.6, 0, 0.9, 0.14, 0.05, hex('#FFE9A8'));
    const lamp = gl.toMesh('xmTunLamp', this.scene, M.glow, root); lamp.isVisible = false;
    this.lamps = [];
    for (let i = 0; i < 24; i++) for (const s of [-1, 1]) { const l = lamp.createInstance('xtl'); l.parent = root; l.position.set(-90 + i * 7.5 + (s > 0 ? 3.7 : 0), 0, s * 2.27); this.lamps.push(l); }
    root.position.y = TUN_Y; root.setEnabled(false); m1.isPickable = false;
  }
  buildStation(code) {
    // 无缝出口：街区不在这里一律拆掉 —— 能给新站接着用的（福州内河同一片河网）留下来换对齐，其余拆掉；新站每个出口的街区预先建好（关着）
    const street = this.street; this.street = null;
    if (this.station) this.station.dispose();
    const st = this.S.station(this.scene, code);
    this.station = st; this.code = code;
    this.setupPortals(code, street);
    this.attach(st);
    // 离开厦门北站台时关掉国铁站房；回到厦门北再打开
    const rail = this.ctx.getRailway && this.ctx.getRailway();
    if (rail) {
      if (code === this.N.rail) {
        rail.show('solo');
        // 福州南地铁没有街区出口，出站必须走上国铁出站层 / 东广场。站房一定要建出来。
        // 但在地铁站台上不必整座开着（会超 iPad 的 50 draws / 90k tris）；只关候车室和车厢外观，
        // 并且仅当人靠近西段换乘楼梯（lx < -60）或已经上到出站层 / 广场（y > -10）时才打开站房。
        // 不要只用 lx < -60：到了东广场 lx 又大于 -60，会把地面关掉，人走进空洞。
        const pp = this.ctx.player && this.ctx.player.position;
        const need = !!pp && (pp.y > -10 || (pp.x - this.N.O.x) < -60);
        if (rail.station) rail.station.setEnabled(need);
        if (rail.station && rail.station.onArea) rail.station.onArea('metro');
        if (rail.solo && rail.solo.root) rail.solo.root.setEnabled(false);
      } else { rail.show(null); }
    }
    this.ctx.events.emit(this.S.ev, { code, station: st.info() });
    return st;
  }
  attach(station) {
    this.station = station; this.slots = []; this.exitWait = null; this.lvY = null;
    const free = this.trains.filter(t => !this.ride || t !== this.ride.train);
    free.forEach(t => t.setVisible(false));
    let rideSlot = null;
    for (const P of station.platforms) for (const side of Object.values(P.sides)) {
      const slot = { P, side, line: P.line, step: side.step, state: 'away', t: 2 + Math.random() * 6, train: null, u: 0, f: 0, ann: false };
      if (this.ride && this.ride.line === P.line && this.ride.step === side.step) { slot.train = this.ride.train; this.ride.slot = rideSlot = slot; }
      else slot.train = free.shift() || (this.trains.push(this.makeTrain(this.S.ids[0] + this.trains.length)), this.trains[this.trains.length - 1]);   // 吕厝 4 个站台侧：按需补车
      this.slots.push(slot);
    }
    // 终点站是侧式单边站台（镇海路：只有往岩内方向那一侧 B，step -1）：开过来的车（step +1）没有同方向的槽位。
    // 以前 ride.slot 还指着上一站的旧槽位 → exitTunnel 把一个已不在 this.slots 里的槽位设成 arriving，再也没人推进它
    // → 列车永远“进站中”、不开门、下不了车。现在：同线路找不到同方向槽位时，借这条线的站台槽位终到（车从 -x 开进来停在这一侧），
    // 乘客下车后清客开走；下一班再按这一侧本来的方向（side.step）进站。
    if (this.ride && !rideSlot) {
      const slot = this.slots.find(o => o.line === this.ride.line);
      if (slot) { if (slot.train && slot.train !== this.ride.train) { slot.train.setVisible(false); this.trains.includes(slot.train) || this.trains.push(slot.train); } slot.train = this.ride.train; slot.step = this.ride.step; this.ride.slot = slot; }
    }
    this.slots.forEach((s, i) => { if (s.state === 'away') s.t = 2 + i * 2.5; });
  }
  playerOn(train) { return train.contains(this.ctx.player.position); }
  setX(slot, x) {
    // 列车世界 x = XO.x + 局部 x；站台 root 已在 XO
    const t = slot.train; t.setPos(this.N.O.x + x, slot.P.y, slot.side.trackZ);
  }
  doors(slot, f) { slot.f = f; slot.train.setDoors(slot.side.doorSg, f); this.station.setPSD(slot.side, f); }
  update(dt) {
    if (!this.station) return;
    const p = this.ctx.player.position, A = this.ctx.Audio, seated = !!this.ctx.player.seat;
    if (!(this.ride && this.ride.phase === 'cruise')) this.portalTick(p);
    if (this.street) { const r = this.street.update(this.ctx.player); if (r === 'back') this.backFromStreet(); else if (r === 'kiosk') this.reanchorTo(this.street.wantK); return; }
    if (this.ride && this.ride.phase === 'cruise') return this.cruise(dt);
    let sound = null;
    const inCar = this.slots.some(o => o.train.root.isEnabled() && this.playerOn(o.train));
    const multi = this.station.platforms.length > 1;
    // 叠层换乘站：玩家算在哪一层（离哪层站台面近；换乘楼梯半中间留 ±0.6 m 回差，不在两层之间来回闪）
    if (multi) { const ys = [...new Set(this.station.platforms.map(q => q.y))], d = y => Math.abs(p.y - y);
      if (!ys.includes(this.lvY) || ys.some(y => d(y) < d(this.lvY) - 1.2)) this.lvY = ys.reduce((a, y) => d(y) < d(a) ? y : a, ys[0]); }
    for (const s of this.slots) {
      if (s.state === 'away' && s.step !== s.side.step) s.step = s.side.step;   // 借来终到的槽位（见 attach）：清客开走后恢复这一侧本来的方向
      const tr = s.train, nx = this.S.next(s.line, this.code, s.step);
      const aboard = this.playerOn(tr), onPlat = !inCar && this.ctx.zone && this.ctx.zone.kind === 'platform' && this.ctx.zone.P === s.P;
      // 人在车上、车停在这一站：先把下一段景点出口广播的 MP3 下载、解码好（同广州 service.js）
      if (aboard && nx && s.pre !== s.step && s.state !== 'away' && s.state !== 'departing') { s.pre = s.step; this.preloadNext(s, nx); }
      s.t -= dt;
      // 坐在车里时对面那趟车先不进站（iPad 预算：车厢里 ≤50 draws）
      if (inCar && !aboard) {
        if (s.state === 'arriving' || s.state === 'away') { if (tr.root.isEnabled()) tr.setVisible(false); s.state = 'away'; s.t = Math.max(s.t, 3); continue; }
      }
      switch (s.state) {
        case 'away':
          if (s.t <= 0) {
            s.state = 'arriving'; s.u = 0; tr.setLine(s.line, this.net); tr.setMap(s.line, this.code, s.step, nx); tr.setDoors(1, 0); tr.setDoors(-1, 0);
            tr.setVisible(true); this.setX(s, -D0 * s.step);
            if (onPlat) { this.S.ann.platform(s.line, this.dirKey(s.line, s.step), s.side.n); A.sfx('train.approach', { volume: 0.8 }); }
          }
          break;
        case 'arriving': {
          s.u = Math.min(1, s.u + dt / ARR_T); const x = -D0 * s.step * (1 - s.u) ** 2;
          this.move(s, x); sound = this.louder(sound, { speed: (1 - s.u) * 0.9, inside: aboard, braking: true });
          if (s.u >= 1) { s.state = 'opening'; s.t = 1.2; A.sfx('doorChime'); A.sfx('psdOpen', { volume: 0.7 }); A.sfx('doorOpen'); if (aboard) A.sfx('train.airRelease', { volume: 0.6 }); }
          break;
        }
        case 'opening': this.doors(s, 1 - Math.max(0, s.t) / 1.2); if (s.t <= 0) { s.state = 'dwell'; s.t = 10; s.ann = false; } break;
        case 'dwell': {
          this.doors(s, 1);
          const terminalHold = !nx && aboard, hold = terminalHold || (!seated && tr.inDoorway(p));
          const ew = this.exitWait && this.exitWait.slot === s ? this.exitWait : null;
          if (!hold) s.t = Math.min(s.t, ew && ew.release ? 3.1 + Ann.EXIT_MARGIN : 3.5);
          // 刚从这列车下来、出口广播（“前往××的乘客，请从×出口出站”）还在播：关门提示（interrupt）和关门都等它播完 + EXIT_MARGIN 秒；
          // 播放期间最多多停 EXIT_CAP 秒（游戏时间）。没有出口广播的站 exitWait 为空 → 停站时长照旧
          if (ew) {
            ew.el += dt;
            if (!ew.done && ew.el < Ann.EXIT_CAP) s.t = Math.max(s.t, 3.5 + Ann.EXIT_MARGIN);
            else { if (!ew.doneAt) ew.doneAt = performance.now(); if (!ew.release) { ew.release = true; s.t = Math.max(s.t, 3.1 + Ann.EXIT_MARGIN); } }
          }
          if (!s.ann && s.t < 3.1 && (aboard || onPlat) && !terminalHold) { s.ann = true; (this.S.ann.doorsClosing || Ann.doorsClosing)(); A.sfx('doorChime'); }
          if (s.t <= 0 && !hold) { s.state = 'closing'; s.t = 1.4; if (ew) { this.lastExit = { ...this.exitInfo(), closeAt: Math.round(performance.now() - ew.t0) }; this.exitWait = null; } }
          break;
        }
        case 'closing': this.doors(s, Math.max(0, s.t) / 1.4); if (s.t <= 0) {
          s.state = 'departing'; s.u = 0;
          if (aboard && nx) {
            this.legs++; const dk = this.dirKey(s.line, s.step), wd = this.legs === 1 || this.ride?.line !== s.line;
            this.S.ann.depart(s.line, nx, dk, s.step, wd); A.sfx('train.tractionStart', { volume: 0.7 });
            // 下一站有景点出口广播：行车等整段广播播完再进站（同广州 service.js cruiseDone）；其它站 hold=0 不变
            const hold = Ann.departHold(this.S.departSegs(s.line, nx, dk, s.step, wd));
            this.ride = { train: tr, line: s.line, step: s.step, phase: 'out', slot: s, next: nx, hold, el: 0, from: this.code };
          }
          else if (!nx && aboard) { /* 终点：门再开 */ s.state = 'opening'; s.t = 1.2; }
        } break;
        case 'departing': {
          s.u = Math.min(1, s.u + dt / 8); const x = D0 * s.step * s.u * s.u;
          this.move(s, x); sound = this.louder(sound, { speed: s.u * 0.9, inside: aboard, braking: false });
          if (aboard && this.ride && this.ride.train === tr) this.ride.el += dt;
          if (aboard && nx && Math.abs(x) >= 80) { this.enterTunnel(s, nx); return; }
          if (s.u >= 1) { s.state = 'away'; s.t = 8 + Math.random() * 10; tr.setVisible(false); if (this.ride && this.ride.train === tr && !aboard) this.alighted(); }
          break;
        }
      }
      if (this.ride && this.ride.train === tr && !aboard && s.state !== 'departing' && s.state !== 'arriving') this.alighted();
      // 叠层换乘站：只画玩家所在那一层的列车（另一层隔着楼板看不见，省 draw）
      //（以前是 |p.y - P.y| < 5：东街口 / 帝封江换乘楼梯半中间两层都算“近”，四趟车一起画 —— 61 draws / 124k tris）
      if (multi && s.state !== 'away') { const near = aboard || (s.P.y === this.lvY && Math.abs(p.y - s.P.y) < 5); if (tr.root.isEnabled() !== near) tr.setVisible(near); }
      // 国铁换乘站（福州南 / 厦门北）：人在换乘通道西段 / 楼梯下半段（离站台端墙门洞 24 m 以上）时不画列车：
      // 隔着 6 m 宽的门洞和屏蔽门几乎看不见，两趟车同时停站时朝东上方看会到 53 draws / 101k tris
      const farHide = this.code === this.N.rail && !aboard && (p.x - this.N.O.x) < -60;
      if (farHide) { if (tr.root.isEnabled()) { tr.setVisible(false); s.farHid = true; } }
      else if (s.farHid) { s.farHid = false; if (s.state !== 'away' && !(multi && !(s.P.y === this.lvY && Math.abs(p.y - s.P.y) < 5))) tr.setVisible(true); }
    }
    if (sound) A.trainSound(sound); else if (!(this.ride && this.ride.phase === 'cruise')) A.trainSound({ speed: 0 });
  }
  /** 下车了：有景点出口的站再播一句“前往××的乘客，请从N号出口出站”（每到一次站播一次） */
  alighted() {
    const from = this.ride; this.ride = null;
    const segs = this.S.exitSegs(this.code);
    if (from && this.guided !== this.code && segs.length) {
      this.guided = this.code;
      const s = from.slot, ew = this.exitWait = s && (s.state === 'dwell' || s.state === 'opening') ? { code: this.code, slot: s, dur: +Ann.seconds(segs).toFixed(2), t0: performance.now(), el: 0, done: false, doneAt: 0, release: false } : null;
      if (ew && s.state === 'dwell') s.t = Math.max(s.t, 3.5 + Ann.EXIT_MARGIN);   // 同一帧里关门提示不能先抢播
      Promise.resolve(this.S.ann.exit(this.code)).then(() => { if (ew) { ew.done = true; ew.doneAt = ew.doneAt || performance.now(); } });
    }
  }
  exitInfo() { const e = this.exitWait; return e ? { code: e.code, dur: e.dur, el: +e.el.toFixed(2), done: e.done, doneAt: e.doneAt ? Math.round(e.doneAt - e.t0) : null } : null; }
  move(s, x) {
    const tr = s.train, pl = this.ctx.player, aboard = this.playerOn(tr);
    const prev = tr.root.position.x, worldX = this.N.O.x + x; tr.setPos(worldX, s.P.y, s.side.trackZ); this.refresh(tr);
    if (aboard) pl.position.x += worldX - prev;
  }
  refresh(tr) { tr.root.computeWorldMatrix(true); tr.kit.colliders.forEach(c => c.computeWorldMatrix(true)); }
  enterTunnel(s, nx) {
    const tr = s.train, pl = this.ctx.player, off = pl.position.subtract(tr.root.position);
    this.ride.phase = 'cruise'; this.ride.t = 0; this.ride.off = off; this.ride.from = this.code;
    tr.setPos(0, TUN_Y, 0); this.refresh(tr); pl.position.copyFrom(tr.root.position.add(off)); pl.collider.computeWorldMatrix(true);
    this.tunnel.setEnabled(true);
    this.slots.forEach(o => { if (o.train !== tr) o.train.setVisible(false); });
    this.ctx.onTunnel(true);
    this.buildStation(nx);
    this.ctx.events.emit('ride', { phase: 'cruise', from: this.ride.from, to: nx, line: s.line, net: this.net });
  }
  cruise(dt) {
    const r = this.ride, A = this.ctx.Audio; r.t += dt;
    const step = r.step;
    for (const l of this.lamps) { l.position.x -= step * VMAX * dt; if (l.position.x < -90) l.position.x += 180; if (l.position.x > 90) l.position.x -= 180; }
    A.trainSound({ speed: 1, inside: true, braking: false });
    if (cruiseDone(r, A.isAnnouncing(), r.hold > 0 && Ann.visitLeft())) this.exitTunnel();
  }
  preloadNext(s, nx) {
    const ids = Ann.prefetchDepart(this.S.departSegs(s.line, nx, this.dirKey(s.line, s.step), s.step, this.legs === 0 || this.ride?.line !== s.line));
    const exitIds = Ann.prefetchSegs(this.S.exitSegs(nx));   // 下一站下车的出口广播也提前一站预载
    if (ids.length || exitIds.length) this.preload = { at: this.code, next: nx, ids, exitIds };
  }
  exitTunnel() {
    const r = this.ride, tr = r.train, pl = this.ctx.player, s = r.slot;
    this.lastLeg = { from: r.from, to: this.code, hold: +(r.hold || 0).toFixed(2), out: +(r.el || 0).toFixed(2), cruise: +r.t.toFixed(2), total: +((r.el || 0) + r.t).toFixed(2), ext: !!r.hold && r.t > Math.max(14, r.hold - (r.el || 0) + 6) };
    const off = pl.position.subtract(tr.root.position);
    s.state = 'arriving'; s.u = 1 - Math.sqrt(0.8);
    tr.setLine(r.line, this.net); tr.setMap(r.line, this.code, r.step, this.S.next(r.line, this.code, r.step));
    const x = -D0 * r.step * (1 - s.u) ** 2;
    tr.setPos(this.N.O.x + x, s.P.y, s.side.trackZ); this.refresh(tr);
    pl.position.copyFrom(tr.root.position.add(off)); pl.collider.computeWorldMatrix(true);
    this.tunnel.setEnabled(false); r.phase = 'in';
    this.ctx.onTunnel(false);
    this.S.ann.arrive(this.code); this.ctx.Audio.sfx('train.brake', { volume: 0.5 });
    this.ctx.events.emit('ride', { phase: 'arrive', to: this.code, line: r.line, net: this.net });
  }
  /* ================= 无缝出口（js/world/exitPortal.js） =================
   * 每个能走出去的出口 = 一个 portal：{ ex, O = 出口亭原点（世界）, street = 预先建好的街区（对齐到 O）}。
   * 人在车站一侧（side 'station'）还是街区一侧（'street'）按楼梯上的高度切（-1.2 / -1.8 回差），不传送；
   * 每帧 portalVis 按镜头决定：街区 full / mouth（亭子周围一小份）/ off，车站 full / mouth（出口通道 + 站厅门洞那块）/ off。 */
  setupPortals(code, keep = null) {
    const old = new Map(); for (const P of this.portals) if (P.street) old.set(P.street, P.skey); if (keep && !old.has(keep)) old.set(keep, keep.skey || null);
    const exits = this.S.streetAt(code) ? exitList(this.N.EXITS[code]) : [];
    const ports = exits.map(e => ({ ex: e, O: kioskOrigin(this.N, e), skey: (this.S.streetKey || XM_SVC.streetKey)(code, e), street: null }));
    // 能接着用的街区（同一个 key：福州内河同一片河网），其余先拆（内河换网要先拆旧的，河网数据是全局活绑定）
    const reuse = new Map(); for (const [st, key] of old) { if (key && ports.some(P => P.skey === key) && !reuse.has(key)) reuse.set(key, st); else { try { st.setMode && st.setMode('off'); st.setEnv && st.setEnv('off'); st.dispose(); } catch (e) { console.warn('street dispose', e); } } }
    for (const P of ports) {
      let st = reuse.get(P.skey) || (ports.find(q => q !== P && q.skey === P.skey && q.street) || {}).street;
      if (!st) { st = this.S.street(this.scene, code, P.ex, P.O); st.skey = P.skey; st.setCols(false); st.setMode('off'); st.setEnv('off'); }
      reuse.set(P.skey, st); P.street = st;
    }
    this.portals = ports; this.side = 'station'; this.activeP = null;
    if (keep && ports.some(P => P.street === keep)) { this.activeP = ports.find(P => P.street === keep); }
    for (const P of ports) if (P.street !== (this.activeP && this.activeP.street)) { P.street.setMode('off'); P.street.setEnv('off'); }
    if (!this.activeP && ports.length) this.setActive(ports[0]);
  }
  disposePortals() { const seen = new Set(); for (const P of this.portals) if (P.street && !seen.has(P.street)) { seen.add(P.street); try { P.street.dispose(); } catch (e) { console.warn('street dispose', e); } } this.portals = []; this.activeP = null; this.street = null; this.side = 'station'; if (Render.active) Render.active.forceSky = false; }
  /** 当前出口（站厅里离谁近就是谁；内河共用街区时把河网对齐到这个出口亭） */
  setActive(P) {
    const prev = this.activeP; if (prev === P) return;
    if (prev && prev.street !== P.street) { prev.street.setMode('off'); prev.street.setEnv('off'); }
    if (P.street.reanchor && P.street.kioskFor) { const K = P.street.kioskFor(this.code, P.ex); if (K && K !== P.street.K) P.street.reanchor(K, P.O); }
    this.activeP = P; P.street.setEnv(this.side === 'street' ? 'full' : 'sky');
  }
  laneOf(p, m = 0.4) { const lx = p.x - this.N.O.x; return this.portals.find(P => Math.abs(lx - P.ex.x) < XP.HW + m && p.z > XP.Z0 - 0.3 && p.z < XP.KZ + 1.5) || null; }
  portalTick(p) {
    if (!this.portals.length || p.y < -100) return;
    if (this.side === 'station') {
      // 站厅 / 出口通道里：离哪个出口近就对哪个（回差 1.5 m）
      const L = this.laneOf(p);
      if (L) this.setActive(L);
      else if (p.y > XM_PY + 4 && this.portals.length > 1) { const lx = p.x - this.N.O.x, d = P => Math.abs(lx - P.ex.x), best = this.portals.reduce((a, P) => d(P) < d(a) ? P : a); if (best !== this.activeP && d(best) < d(this.activeP) - 1.5) this.setActive(best); }
      if (L && L === this.activeP && p.y > -1.2) this.toStreet(L);
    } else if (p.y < -1.8) { const L = this.laneOf(p); if (L) { if (L !== this.activeP) this.setActive(L); this.toStation(L); } }   // 任何一个出口通道里低于地面 = 回到车站一侧
  }
  toStreet(P) {
    this.side = 'street'; this.street = P.street; this.streetEx = P.ex;
    P.street.setCols(true); P.street.setMode('full'); P.street.setEnv('full');
    this.trains.forEach(t => t.setVisible(false));
    this.slots.forEach(s => { if (s.train !== (this.ride && this.ride.train)) { s.state = 'away'; s.t = 6 + Math.random() * 6; this.doors(s, 0); } });
    try { this.ctx.Audio.cancelAnnouncements(); this.ctx.Audio.trainSound({ speed: 0 }); } catch (_) {}
    this.ctx.events.emit(this.S.ev, { street: true, code: this.code, ex: P.ex.n });
  }
  toStation(P) {
    this.side = 'station'; const st = this.street; this.street = null;
    if (st) { if (st.inside) { st.inside.dispose(); st.inside = null; } st.setCols(false); st.setEnv('sky'); }   // 地下一侧不碰街区的碰撞（内河岸墙 / 边界墙伸到地下）
    this.ctx.events.emit(this.S.ev, { street: false, code: this.code, ex: P && P.ex.n });
  }
  /** 内河：走近另一个出口亭 → 那个站在下面建好（同一片河网接着用），河网平移让这个亭子对上它的出口通道；人 / 镜头同一帧一起挪 */
  reanchorTo(K) {
    const st = this.street, pl = this.ctx.player; if (!st || !K) return;
    if (K.code !== this.code) {
      st.skey = st.skey || this.activeP.skey;
      this.buildStation(K.code); this.street = null;
      const P = this.portals.find(q => q.street === st);
      if (!P) { console.warn('reanchor: no portal for', K.code); return; }
    }
    const P = this.portals.find(q => q.street === st && st.kioskFor(this.code, q.ex) === K) || this.portals.find(q => q.street === st);
    if (!P) return;
    const R0 = st.kit.root.position.clone();
    this.activeP = P; const K2 = st.kioskFor(this.code, P.ex) || K; st.reanchor(K2, P.O);
    const dx = st.kit.root.position.x - R0.x, dz = st.kit.root.position.z - R0.z;
    pl.position.x += dx; pl.position.z += dz; pl.collider.computeWorldMatrix(true);
    const cam = this.scene.activeCamera; if (cam) { cam.position.x += dx; cam.position.z += dz; }
    this.side = 'street'; this.street = st; this.streetEx = P.ex; st.setCols(true); st.setMode('full'); st.setEnv('full');
    this.reanchors = (this.reanchors || 0) + 1; this.lastReanchor = { code: this.code, kiosk: K2.code + ':' + K2.n, dx: +dx.toFixed(2), dz: +dz.toFixed(2) };
    this.ctx.events.emit(this.S.ev, { street: true, code: this.code, ex: P.ex.n, reanchor: true });
  }
  /** 列车画不画（main.js 的 layerMask）：街上 / 出口通道里 / 站厅里没对着站台楼梯口时都看不见站台 */
  trainsHidden(cam) {
    if (this.side === 'street') return true;
    if (!this.station) return false; const z = this.station.zoneOf(this.ctx.player.position);
    if (z.kind === 'exit') return true;
    if (z.kind !== 'concourse' || !cam || !this.station.platforms.some(P => P.up)) return false;
    const O = this.N.O.x, bi = this._upBox || (this._upBox = new B.BoundingInfo(new B.Vector3(O - 24.4, -13.2, -8.4), new B.Vector3(O - 9.3, -3.2, 2.8)));
    return !cam.isInFrustum(bi);
  }
  /** 每帧（main.js 在 player.updateCamera 之后）：街区 / 车站各开哪一份 */
  portalVis(cam) {
    const P = this.activeP, st = this.station; if (!st || !cam) return;
    const c = cam.globalPosition || cam.position, p = this.ctx.player.position;
    let sMode = 'off', tMode = 'full';
    if (P && p.y > -100) {
      const X = this.N.O.x + P.ex.x, O = P.O;
      const hb = P._hole || (P._hole = new B.BoundingInfo(new B.Vector3(X - XP.HW, -3.2, O.z + XP.HZ0 - 1.0), new B.Vector3(X + XP.HW, 0.6, O.z + XP.HZ1 + 0.2)));
      const laneCol = Math.abs(c.x - X) < XP.HW + 0.6 && c.z > XP.Z0 - 0.5 && c.z < O.z + 1.5;
      if (this.side === 'street') {
        sMode = 'full';
        const lb = P._lane || (P._lane = new B.BoundingInfo(new B.Vector3(X - XP.HW - 0.3, -7, -18.5), new B.Vector3(X + XP.HW + 0.3, 0.2, O.z + XP.HZ1 + 0.2)));
        tMode = (c.y < -0.3 && laneCol) || (cam.isInFrustum(hb) && cam.isInFrustum(lb)) ? 'mouth' : 'off';
      } else {
        // 镜头在出口通道里：车站只看得见通道本身 + 站厅门洞那块（mouth），街区整份开（顺楼梯往上看得到楼、树、路灯）
        const inLane = laneCol && c.z > XP.Z0 + 3.5 && c.y > XP.YC + 0.3;   // 离楼梯脚 3.5 m 以上：透过 3.9 m 宽的门洞看站厅最多 ±8 m，落在 mouth 的站厅块（±9 m）里
        const inStation = c.y > XM_PY + 4.5 && c.y < 0.6 && c.z > -18.8 && c.z < O.z + 1.5 && Math.abs(c.x - this.N.O.x) < 26;
        if (inLane) { const nightS = !!(P.street.night && P.street.night.on); sMode = c.y > -1.0 && !nightS ? 'full' : 'mouth'; tMode = 'mouth'; }   // 夜里地下一侧只用 mouth（压暗的克隆材质；整份街区在室内灯光下会是白天的亮度）
        else if (inStation && cam.isInFrustum(hb)) sMode = 'mouth';
      }
    }
    if (P) { P.street.setMode(sMode); if (this.side !== 'street') P.street.setEnv('sky'); }
    if (st.setMode) st.setMode(tMode, P ? 'ex:' + P.ex.n : null);
    if (Render.active) Render.active.forceSky = this.side !== 'street' && sMode !== 'off';
    this.vis = { s: sMode, t: tMode, side: this.side, ex: P ? P.ex.n : null };
  }
  /** 测试 / 续玩用：直接站到出口亭门口（街区一侧）。平常走楼梯上来不经过这里 */
  goStreet(ex = this.N.EXITS[this.code]) {
    const pl = this.ctx.player, P = this.portals.find(q => q.ex === ex) || this.portals.find(q => ex && q.ex.n === ex.n) || this.portals[0];
    if (!P) return;
    this.setActive(P); this.toStreet(P);
    const [x, y, z, yaw] = P.street.spawn(); pl.spawn(x, y, z, yaw);
  }
  /** 测试 / SM 旺街闸机用：回到站厅（这个出口通道的楼梯脚，面向站厅） */
  backFromStreet() {
    const pl = this.ctx.player, P = this.activeP;
    this.toStation(P);
    if (P) pl.spawn(this.N.O.x + P.ex.x, XM_PY + 6.55, XP.Z0 - 1.9, Math.PI);
  }
  // 走楼梯回国铁时，同一帧里 main 先算了 inXm 再由 east.update 拆站：station 可能已为 null
  zoneOf(p) { return this.street ? this.street.zoneOf(p) : this.station ? this.station.zoneOf(p) : { kind: 'xmn', area: 'passage' }; }
  /** 从国铁付费区进入厦门北站地铁站台 */
  enterFromRailway(player) {
    const rc = this.N.rail;
    this.buildStation(rc);
    const P = this.station.platformFor(1) || this.station.platforms[0];
    player.spawn(this.N.O.x - 20, P.y + 0.05, P.zc + 1.5, Math.PI);
    this.S.ann.welcome(rc);
    this.ctx.events.emit(this.S.ev, { enter: true, code: rc });
  }
  /** 走楼梯下来：只建站，不动人（人正踩在楼梯上） */
  enterWalk() {
    const rc = this.N.rail;
    this.buildStation(rc);
    this.S.ann.welcome(rc);
    this.ctx.events.emit(this.S.ev, { enter: true, code: rc, walk: true });
  }
  exitToRailway(player, walk = false) {
    // 回到国铁出站层换乘通道
    const rail = this.ctx.getRailway && this.ctx.getRailway();
    if (rail) rail.show('solo');
    if (rail && rail.station && rail.station.onArea) rail.station.onArea('passage');   // 回到国铁换乘通道：站房整份几何（east.js 之后按区再切）
    this.disposePortals();
    if (this.station) { this.station.dispose(); this.station = null; this.code = null; this.slots = []; }
    this.trains.forEach(t => t.setVisible(false));
    if (!walk) player.spawn(this.N.O.x - 92, -6.45, -80, Math.PI / 2);
    this.ctx.events.emit(this.S.ev, { enter: false, walk });
  }
  louder(a, b) { if (!a) return b; return { speed: Math.max(a.speed, b.speed), inside: a.inside || b.inside, braking: a.braking || b.braking }; }
  call(line, step) { const s = this.slots.find(o => o.line === line && o.step === step); if (s && s.state === 'away') s.t = 0; return !!s; }
  info() {
    return { code: this.code, ride: this.ride ? { phase: this.ride.phase, line: this.ride.line, step: this.ride.step, next: this.ride.next, hold: this.ride.hold, el: this.ride.el, t: this.ride.t } : null, lastLeg: this.lastLeg || null, preload: this.preload || null, exitWait: this.exitInfo(), lastExit: this.lastExit || null,
      slots: this.slots.map(s => ({ line: s.line, side: s.side.key, step: s.step, state: s.state, t: +s.t.toFixed(1), x: +(s.train.root.position.x - this.N.O.x).toFixed(1), doors: +s.f.toFixed(2) })),
      station: this.station ? this.station.info() : null, street: this.street ? this.street.info() : null, side: this.side, vis: this.vis || null, portals: this.portals.map(P => ({ n: P.ex.n, x: P.ex.x, O: [P.O.x, P.O.z], skey: P.skey, mode: P.street.mode, active: P === this.activeP })), reanchors: this.reanchors || 0, lastReanchor: this.lastReanchor || null };
  }
}
