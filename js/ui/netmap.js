/*
 * 线路图（共用）：售票机屏幕上的单线“蛇形”线路图（SVG，可点选；Canvas 版画在 3D 售票机屏幕上）、游戏票价。
 * 全网图（networkSVG）：HUD 地图按钮全屏打开，站厅墙上也挂一张。
 * 站名和站序全部来自 js/data/lines.js；线路色 1 号线 #F3D03E、2 号线 #00629B。
 * 换乘站：公园前（1↔2）画成 1 号线黄 + 2 号线蓝的双色圆环；能换乘其他线路的站统一画白心粗深色圈（图例“可以换乘其他线路”）；“你在这里”大而亮，带呼吸光圈。
 */
import { LINES, STATIONS, OTHER_LINES } from '../data/lines.js';
import { XM_LINES, XM_STATIONS } from '../data/xm-lines.js';
import { FZ_LINES, FZ_STATIONS } from '../data/fz-lines.js';
import { ATTRACTIONS } from '../data/attractions.js';
import { XM_ATTRACTIONS } from '../data/xm-visits.js';
import { FZ_ATTRACTIONS } from '../data/fz-visits.js';
import { iconSVG } from './mapicons.js';

export const GYQ = 'gyq';
/** 两站之间的站数（同线直接数；跨线经 1/2 号线的换乘站） */
export function stopsBetween(a, b) {
  if (a === b) return 0;
  let best = Infinity;
  for (const la of STATIONS[a].lines) for (const lb of STATIONS[b].lines) {
    const A = LINES[la].stations, Bs = LINES[lb].stations;
    if (la === lb) best = Math.min(best, Math.abs(A.indexOf(a) - A.indexOf(b)));
    else for (const x of A.filter(c => Bs.includes(c))) best = Math.min(best, Math.abs(A.indexOf(a) - A.indexOf(x)) + Math.abs(Bs.indexOf(x) - Bs.indexOf(b)));
  }
  return best;
}
/** 游戏票价（元）：按站数分段，起步 2 元。只是游戏里的价格，不是广州地铁的官方票价。 */
export function fareFor(a, b) {
  const n = stopsBetween(a, b);
  return n <= 3 ? 2 : n <= 6 ? 3 : n <= 9 ? 4 : n <= 13 ? 5 : n <= 18 ? 6 : 7;
}
export const isTransfer = c => STATIONS[c].lines.length > 1;
/** 售票机上选中的目的地颜色：单程票的青绿色（“你的票去这里”），和线路色、红色的“你在这里”都不一样 */
export const SEL = '#1AA39B';
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
/** 名字太长（5 个字以上）就拆两行 */
export function wrapName(zh) { if (zh.length <= 4) return [zh]; const h = Math.ceil(zh.length / 2); return [zh.slice(0, h), zh.slice(h)]; }

/* ---------- 单线蛇形图（售票机屏幕 / 选目的地） ---------- */
const PER_ROW = 8, X0 = 72, DX = 122, ROW_H = 176, Y0 = 92;
export function snakeLayout(line) {
  const st = LINES[line].stations, rows = Math.ceil(st.length / PER_ROW);
  const pts = st.map((c, i) => { const r = Math.floor(i / PER_ROW), k = i % PER_ROW, kk = r % 2 ? PER_ROW - 1 - k : k; return { code: c, x: X0 + kk * DX, y: Y0 + r * ROW_H, r }; });
  return { pts, w: X0 * 2 + DX * (PER_ROW - 1), h: Y0 + (rows - 1) * ROW_H + 92, rows };
}
/** 单线图 SVG：here = 当前站，sel = 选中的目的地；每个站带 data-code，可点 */
export function lineSVG(line, { here, sel } = {}) {
  const L = LINES[line], { pts, w, h } = snakeLayout(line);
  let d = `M${pts[0].x} ${pts[0].y}`;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i];
    if (a.r !== b.r) { const ex = a.x + (a.r % 2 === 0 ? 70 : -70); d += ` C${ex} ${a.y} ${ex} ${b.y} ${b.x} ${b.y}`; }
    else d += ` L${b.x} ${b.y}`;
  }
  let s = `<svg class="linemap" viewBox="0 0 ${w} ${h}" xmlns="http://www.w3.org/2000/svg" style="--lc:${L.color}">`;
  s += `<path d="${d}" fill="none" stroke="${L.color}" stroke-width="16" stroke-linecap="round" stroke-linejoin="round"/>`;
  pts.forEach(p => {
    const isHere = p.code === here, isSel = p.code === sel, tr = isTransfer(p.code), nm = wrapName(STATIONS[p.code].zh);
    s += `<g class="st${isHere ? ' here' : ''}${isSel ? ' sel' : ''}" data-code="${p.code}">`;
    s += `<rect class="hit" x="${p.x - DX / 2}" y="${p.y - 46}" width="${DX}" height="${ROW_H - 18}" rx="18"/>`;
    if (isSel) s += `<circle class="glow" cx="${p.x}" cy="${p.y}" r="36"/>`;
    if (isHere) s += `<circle class="pulse" cx="${p.x}" cy="${p.y}" r="26"/>`;
    // 选中的目的地：白心 + 粗的单程票青绿圈（SEL）+ 名字青绿底白字，和红色实心的“你在这里”区分开
    if (isSel) s += `<circle class="dot" cx="${p.x}" cy="${p.y}" r="24" fill="#fff" stroke="${SEL}" stroke-width="10"/>` + (tr ? `<circle cx="${p.x}" cy="${p.y}" r="9" fill="#fff" stroke="${LINES[2].color}" stroke-width="5"/>` : '');
    else if (tr) s += `<circle cx="${p.x}" cy="${p.y}" r="${isHere ? 25 : 21}" fill="#fff" stroke="${LINES[1].color}" stroke-width="9"/><circle cx="${p.x}" cy="${p.y}" r="${isHere ? 14 : 11}" fill="#fff" stroke="${LINES[2].color}" stroke-width="6"/>`;
    else s += `<circle class="dot" cx="${p.x}" cy="${p.y}" r="${isHere ? 22 : 15}" fill="${isHere ? '#FF5A4E' : '#fff'}" stroke="${isHere ? '#fff' : L.color}" stroke-width="${isHere ? 6 : 7}"/>`;
    const fy = p.y + 58, fs = isHere || isSel ? 31 : 27;
    if (isSel) { const lw = Math.max(...nm.map(t => t.length)) * fs + 22; s += `<rect class="selbg" x="${p.x - lw / 2}" y="${fy - fs - 4}" width="${lw}" height="${nm.length * (fs + 3) + 14}" rx="14" fill="${SEL}"/>`; }
    nm.forEach((t, j) => { s += `<text class="nm" x="${p.x}" y="${fy + j * (fs + 3)}" font-size="${fs}" text-anchor="middle">${esc(t)}</text>`; });
    if (isHere) s += `<g class="youare"><rect x="${p.x - 62}" y="${p.y - 78}" width="124" height="38" rx="19"/><text x="${p.x}" y="${p.y - 51}" text-anchor="middle">你在这里</text></g>`;
    if (tr && !isHere) s += `<text class="xfer" x="${p.x}" y="${p.y - 32}" text-anchor="middle">换乘</text>`;
    s += '</g>';
  });
  return s + '</svg>';
}

/* ---------- Canvas 小线路图（售票机 3D 屏幕贴图） ---------- */
export function drawLineCanvas(c, line, here, x, y, w, h) {
  const L = LINES[line], { pts, w: W, h: H } = snakeLayout(line), k = Math.min(w / W, h / H), ox = x + (w - W * k) / 2, oy = y + (h - H * k) / 2;
  const P = p => [ox + p.x * k, oy + p.y * k];
  c.lineWidth = 16 * k; c.strokeStyle = L.color; c.lineCap = 'round'; c.lineJoin = 'round'; c.beginPath();
  pts.forEach((p, i) => { const [px, py] = P(p); if (i === 0) c.moveTo(px, py); else if (pts[i - 1].r !== p.r) { const [ax, ay] = P(pts[i - 1]), right = pts[i - 1].r % 2 === 0, ex = ax + (right ? 70 : -70) * k; c.bezierCurveTo(ex, ay, ex, py, px, py); } else c.lineTo(px, py); });
  c.stroke();
  pts.forEach(p => {
    const [px, py] = P(p), me = p.code === here;
    c.beginPath(); c.arc(px, py, (me ? 22 : 15) * k, 0, 7); c.fillStyle = me ? '#FF5A4E' : '#fff'; c.fill(); c.lineWidth = 6 * k; c.strokeStyle = me ? '#fff' : L.color; c.stroke();
    c.fillStyle = '#1B2430'; c.font = `600 ${Math.round((me ? 31 : 26) * k)}px "PingFang SC","Noto Sans CJK SC","Noto Sans SC",sans-serif`; c.textAlign = 'center'; c.textBaseline = 'alphabetic';
    wrapName(STATIONS[p.code].zh).forEach((t, j) => c.fillText(t, px, py + (56 + j * 30) * k));
  });
}

/* ---------- 全网图（1 号线 + 2 号线；HUD 地图按钮全屏打开，站厅墙上也挂一张） ----------
 * 示意图，不按真实比例：2 号线南北竖直穿过公园前，1 号线东西向（西段在黄沙拐向南到西塱，东段在体育中心拐向北到广州东站）。
 * 站序全部来自 lines.js；换乘站（公园前 1↔2）画大双色环，有其他已开通换乘线路的站统一画白心粗深色圈。
 */
const NW = 1240, NH = 1010, GX = 600, GY = 520;
const L1_POS = {   // 1 号线：[x, y, 标签位置 a=上 b=下 l=左 r=右]
  xl: [280, 820, 'l'], kk: [280, 745, 'l'], hdw: [280, 670, 'l'], fc: [280, 595, 'l'], hs: [280, GY, 'a'],
  csl: [360, GY, 'a'], cjc: [440, GY, 'a'], xmk: [520, GY, 'a'], gyq: [GX, GY, 'x'],
  njs: [680, GY, 'b'], lsly: [760, GY, 'A'], dsk: [840, GY, 'b'], yj: [920, GY, 'a'], tyxl: [1000, GY, 'b'], tyzx: [1080, GY, 'r'], gzdz: [1080, 420, 'r']
};
/** portrait = 竖屏版：同一张示意图横向收窄、纵向拉长（2 号线南北向更舒展），铺满竖屏宽度；图例挪到右下空白处 */
export function networkLayout(portrait = false) {
  const pos = {};
  LINES[1].stations.forEach(c => { pos[c] = L1_POS[c].slice(); });
  const s2 = LINES[2].stations, g = s2.indexOf('gyq');
  s2.forEach((c, i) => { if (c === 'gyq') return; pos[c] = i > g ? [GX, 440 - (i - g - 1) * 38, 'l'] : [GX, 600 + (g - 1 - i) * 34, 'r']; });
  if (!portrait) return { pos, w: NW, h: NH, legend: [40, 40] };
  for (const p of Object.values(pos)) { p[0] = p[0] - 100; p[1] = 760 + (p[1] - GY) * 1.45; }
  return { pos, w: 1140, h: 1500, legend: [790, 1060] };
}
/** “你在这里”脉动圈：r 30、描边 8，动画放大到 1.9 倍（css hereBreath）→ 最大外沿半径 */
export const PULSE_R = 30, PULSE_W = 8, PULSE_MAX = (PULSE_R + PULSE_W / 2) * 1.9;
const YOU_AT = { hs: 'L', tyzx: 'B', gzdz: 'L', lsly: 'U' };
/** 在某站时，旁边站的站名换个边给“你在这里”让路（E = 上方、右对齐） */
const HERE_SIDE = { dsk: { lsly: 'E' } };
/** 景点小图标：放在站名旁边的空白处，图标下面写景点短名。每个景点有几个候选位置（相对站点圆心），按顺序取第一个
 *  不压站名 / 站点 / 线 / “你在这里”标签 / 别的图标的位置（“你在这里”那一站站名变大，所以每次画图都重新挑）；离站点远时画一条线路色细引线。 */
export const ICON_R = 27, ICON_FS = 24, ICON_LY = ICON_R + 25;   // 图标半径、景点名字号（≥ 站名字号的一半）、景点名基线在圆心下方多少
export const NET_DEBUG = { obst: null };   // 排查用：上一次画图时图标要躲开的外框
/** 候选位置（相对站点圆心）[dx, dy, 景点名位置 'b' = 图标下面（默认）| 'r' = 图标右边, -, 画引线?]；横屏 / 竖屏站距不同，分开写。
 *  候选都放不下时在附近网格里找：离自己站最近（不比离别的站近）、不压东西的地方；离站远（> LEAD_D）就画引线。 */
const ICON_CAND = {
  L: {
    sysy: [[100, 8, 'r'], [100, 4, 'r'], [100, 0, 'r'], [104, 8, 'r'], [180, -6, 'r', false, true]],
    rams: [[64, -14, 'r'], [64, -10, 'r'], [68, -16, 'r'], [100, -12, 'r'], [100, -16, 'r'], [104, -12, 'r']],
    njs: [[86, 46], [88, 48], [90, 46], [88, 64], [80, 80], [88, 96], [96, 96], [100, 88], [108, 88]],
    hotel: [[86, 136], [86, 140], [88, 154], [80, 170], [88, 186], [96, 186], [100, 178], [108, 178], [170, 46], [170, 136]],
    cjc: [[0, 52], [-10, 52], [-40, 52], [40, 52], [0, -100], [-40, -100], [60, 100], [0, 100], [-20, 100], [20, 100]],
    shamian: [[-70, -10], [-70, -14], [0, -100], [-50, -60]],
    east: [[0, -80], [0, -86], [-20, -80], [20, -84], [0, -96], [-70, -40]],
  },
  P: {
    sysy: [[100, 0, 'r'], [100, -4, 'r'], [104, 6, 'r']],
    rams: [[56, -2, 'r'], [60, -6, 'r'], [102, -24, 'r'], [76, -20, 'r'], [80, -20, 'r']],
    njs: [[86, 46], [88, 48], [90, 46], [88, 64], [80, 80], [88, 96], [96, 96], [100, 88], [108, 88]],
    hotel: [[86, 136], [86, 140], [88, 154], [80, 170], [88, 186], [96, 186], [100, 178], [108, 178], [170, 46]],
    cjc: [[0, 52], [-10, 52], [-40, 52], [40, 52]],
    shamian: [[0, -100], [-50, -60], [-70, -10]],
    east: [[0, -80], [0, -86], [-20, -80], [20, -84], [0, -96], [-70, -40]],
  },
};
const LEAD_D = 110;
/** 只在给“你在这里”标签让位时才用的远处位置（带引线） */
const ICON_EXTRA = { L: { sysy: [] }, P: { sysy: [], cjc: [[0, 110], [60, 110], [0, 120, 'b', false, true], [0, 130, 'b', false, true], [40, 120, 'b', false, true], [-40, 120, 'b', false, true], [0, 150, 'b', false, true]] } };
for (let dx = 160; dx <= 320; dx += 20) for (let dy = -130; dy <= 20; dy += 10) { ICON_EXTRA.L.sysy.push([dx, dy, 'r', false, true]); (ICON_EXTRA.L.rams ||= []).push([dx, dy - 20, 'r', false, true]); }
const GRID = []; for (let dx = -200; dx <= 200; dx += 10) for (let dy = -160; dy <= 160; dy += 8) for (const m of ['b', 'r']) { const d = Math.hypot(dx, dy); if (d > 40) GRID.push([dx, dy, m, d + (m === 'r' ? 24 : 0)]); }
GRID.sort((a, b) => a[3] - b[3]);
/** a = 矩形 [x, y, w, h]；b = 矩形，或圆 [cx, cy, r]（“你在这里”脉动圈放到最大时的外沿） */
const hit = (a, b) => b.length === 3 ? Math.hypot(Math.max(a[0], Math.min(b[0], a[0] + a[2])) - b[0], Math.max(a[1], Math.min(b[1], a[1] + a[3])) - b[1]) < b[2]
  : a[0] < b[0] + b[2] && b[0] < a[0] + a[2] && a[1] < b[1] + b[3] && b[1] < a[1] + a[3];
/** 文字的大致外框（中文每字约 1 个字号宽） */
const textRect = (x, y, t, fs, anc) => { const w = [...String(t)].length * fs + 2, x0 = anc === 'end' ? x - w : anc === 'start' ? x : x - w / 2; return [x0 - 1, y - fs * 1.15, w + 2, fs * 1.5]; };
const segRects = (x0, y0, x1, y1, hw) => { const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / (hw * 1.5))), out = []; for (let i = 0; i <= n; i++) { const t = i / n, x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t; out.push([x - hw, y - hw, hw * 2, hw * 2]); } return out; };
export const iconFs = name => [...name].length >= 5 ? ICON_FS - 3 : ICON_FS;   // 名字长（中山纪念堂）字小一号
/** 景点名的位置：'b' 图标正下方居中；'r' 图标右边、和圆心齐平 */
export const labelAt = (x, y, name, mode) => mode === 'r' ? [x + ICON_R + 7, y + iconFs(name) * 0.36, 'start'] : [x, y + ICON_LY, 'middle'];
export const iconRects = (x, y, name, mode) => { const [lx, ly, anc] = labelAt(x, y, name, mode); return [[x - ICON_R - 2, y - ICON_R - 2, ICON_R * 2 + 4, ICON_R * 2 + 4], textRect(lx, ly, name, iconFs(name), anc)]; };
/** 挑位置：obstacles = 已有元素外框；返回每个景点 { ...a, x, y, leader } */
export function placeIcons(pos, obstacles, portrait = false, here = null, noGrid = false, extra = false) {   // 按默认顺序摆；有图标只能退到网格里时，换成纪念堂最后摆再试一次，取退得少的
  let res = null;
  for (const order of [ATTRACTIONS, [...ATTRACTIONS.filter(a => a.code !== 'jnt'), ...ATTRACTIONS.filter(a => a.code === 'jnt')]]) {
    const ob = obstacles.slice(), out = placeOrder(order, pos, ob, portrait, here, noGrid, extra), bad = out.filter(a => a.forced).length * 100 + out.filter(a => a.ringSoft).length * 10 + out.filter(a => a.grid).length;
    if (!res || bad < res.bad) res = { out, ob, bad };
    if (!bad) break;
  }
  obstacles.length = 0; obstacles.push(...res.ob);
  return ATTRACTIONS.map(a => res.out.find(b => b.id === a.id));
}
function placeOrder(order, pos, obstacles, portrait, here, noGrid, extra) {
  const out = [], C0 = ICON_CAND[portrait ? 'P' : 'L'], X = ICON_EXTRA[portrait ? 'P' : 'L'], C = extra ? Object.fromEntries(Object.entries(C0).map(([k, v]) => [k, [...v, ...(X[k] || [])]])) : C0;
  for (const a of order) {
    const [sx, sy] = pos[a.code];
    let best = null;
    const amb = (x, y, d) => Object.entries(pos).some(([c, p]) => c !== a.code && Math.hypot(x - p[0], y - p[1]) < d);
    // 第 1 轮：手写候选 + 附近网格，全部要躲（含“你在这里”脉动圈最大外沿）；第 2 轮（别的站的图标才有）：只用手写候选，允许被脉动圈扫到
    const rounds = [[noGrid ? C[a.id] : [...C[a.id], ...GRID.map(g => [g[0], g[1], g[2], true])], obstacles]];
    if (a.code !== here) rounds.push([C[a.id], obstacles.filter(o => o.length === 4)]);
    for (const [cands, avoid] of rounds) { if (best) break;
    for (const [dx, dy, m = 'b', grid, lead] of cands) {
      const x = sx + dx, y = sy + dy, d = Math.hypot(dx, dy), far = lead || (grid && d > LEAD_D);   // 手写候选不画引线（除非第 5 项写了 true）
      if (grid && amb(x, y, d)) continue;
      const R = iconRects(x, y, a.name, m);
      if (R.some(r => avoid.some(o => hit(r, o)))) continue;
      const L = far ? segRects(sx + dx * 26 / d, sy + dy * 26 / d, x - dx * (ICON_R + 2) / d, y - dy * (ICON_R + 2) / d, 2) : [];
      if (L.some(r => avoid.some(o => o.length === 4 && hit(r, o)))) continue;
      best = { ...a, x, y, mode: m, leader: far ? [sx, sy] : null, grid: !!grid, ringSoft: avoid !== obstacles }; obstacles.push(...R, ...L); break;
    } }
    if (!best) { const [dx, dy, m = 'b'] = C[a.id][0]; best = { ...a, x: sx + dx, y: sy + dy, mode: m, leader: null, forced: true }; }
    out.push(best);
  }
  return out;
}
/** 五角星 path（图例里“景点”的小白圆图标） */
const star = (cx, cy, r) => 'M' + Array.from({ length: 10 }, (_, i) => { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * 0.45 : r; return (cx + Math.cos(a) * q).toFixed(1) + ' ' + (cy + Math.sin(a) * q).toFixed(1); }).join('L') + 'Z';
/** 换乘其他线路的站：统一一种样式（白心 + 粗深色圈），不再按换乘线路上色 */
export const XRING = '#1B2430', XR = 14, XW = 7;
const OTHER = c => STATIONS[c].x.map(k => OTHER_LINES[k]).filter(Boolean);
/** 全网图 SVG；here = 当前站（脉动的“你在这里”），opts.wall = 墙上版（不要动画，字更粗） */
export function networkSVG(here, opts = {}) {
  const { pos, w, h, legend: [gx, gy] } = networkLayout(!!opts.portrait), F = 'font-family="PingFang SC,Hiragino Sans GB,Noto Sans CJK SC,Noto Sans SC,Microsoft YaHei,sans-serif"';
  let s = `<svg class="netmap" viewBox="0 0 ${w} ${h}" xmlns="http://www.w3.org/2000/svg" ${F}>`;
  s += `<rect width="${w}" height="${h}" rx="28" fill="#FFFFFF"/>`;
  // 标题 + 图例（换乘站只有两种样式：公园前 1↔2 双色环；其他站能换乘别的线路 = 白心粗深色圈）
  s += `<text x="${gx}" y="${gy + 26}" font-size="40" font-weight="800" fill="#1B2430">广州地铁</text><text x="${gx}" y="${gy + 60}" font-size="20" font-weight="600" fill="#6B7787" font-family="Helvetica Neue,Arial,sans-serif">Guangzhou Metro</text>`;
  [1, 2].forEach((l, i) => { const L = LINES[l], y = gy + 100 + i * 56; s += `<rect x="${gx}" y="${y}" width="74" height="40" rx="12" fill="${L.color}"/><text x="${gx + 37}" y="${y + 30}" font-size="28" font-weight="800" fill="${L.ink}" text-anchor="middle">${l}</text><text x="${gx + 86}" y="${y + 30}" font-size="26" font-weight="700" fill="#1B2430">${L.zh}</text>`; });
  s += `<circle cx="${gx + 22}" cy="${gy + 240}" r="18" fill="#fff" stroke="${LINES[1].color}" stroke-width="8"/><circle cx="${gx + 22}" cy="${gy + 240}" r="8" fill="#fff" stroke="${LINES[2].color}" stroke-width="6"/><text x="${gx + 52}" y="${gy + 249}" font-size="23" font-weight="700" fill="#34404F">1号线和2号线在这里换乘</text>`;
  s += `<circle cx="${gx + 22}" cy="${gy + 290}" r="${XR}" fill="#fff" stroke="${XRING}" stroke-width="${XW}"/><text x="${gx + 52}" y="${gy + 299}" font-size="23" font-weight="700" fill="#34404F">可以换乘其他线路</text>`;
  s += `<g class="legend-attr"><circle cx="${gx + 22}" cy="${gy + 340}" r="17" fill="#fff" stroke="#6B7787" stroke-width="3"/><path d="${star(gx + 22, gy + 340, 10)}" fill="#F2B233"/></g><text x="${gx + 52}" y="${gy + 349}" font-size="23" font-weight="700" fill="#34404F">可以下车游玩的景点</text>`;
  const obst = [];   // 景点图标要躲开的元素外框
  [[gx, gy, 315, 362]].forEach(r => obst.push(r));   // 标题 + 图例
  // 线
  for (const l of [1, 2]) {
    const pts = LINES[l].stations.map(c => pos[c]);
    for (let i = 0; i < pts.length - 1; i++) obst.push(...segRects(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], 9).map(r => Object.assign(r, { ln: 1 })));   // ln：线路本身（“你在这里”的引线可以跨过）
    s += `<polyline points="${pts.map(p => p[0] + ',' + p[1]).join(' ')}" fill="none" stroke="${LINES[l].color}" stroke-width="16" stroke-linecap="round" stroke-linejoin="round"/>`;
  }
  // 站点 + 站名
  for (const [c, [x, y, side0]] of Object.entries(pos)) {
    const side = HERE_SIDE[here]?.[c] || side0, S = STATIONS[c], both = S.lines.length > 1, oth = OTHER(c), me = c === here, l = S.lines[0];
    if (both) s += `<circle cx="${x}" cy="${y}" r="27" fill="#fff" stroke="${LINES[1].color}" stroke-width="11"/><circle cx="${x}" cy="${y}" r="13" fill="#fff" stroke="${LINES[2].color}" stroke-width="8"/>`;
    else if (oth.length) s += `<circle cx="${x}" cy="${y}" r="${XR}" fill="#fff" stroke="${XRING}" stroke-width="${XW}"/>`;
    else s += `<circle cx="${x}" cy="${y}" r="10" fill="#fff" stroke="${LINES[l].color}" stroke-width="6"/>`;
    const fs = me ? 30 : both ? 30 : 25, fw = me || both ? 800 : 600, col = me ? '#E2312A' : '#1B2430';
    let tx = x, ty = y + 9, anc = 'middle';
    if (side === 'a') ty = y - 26; else if (side === 'A') { ty = y - 26; tx = x - 12; anc = 'start'; } else if (side === 'E') { ty = y - 26; tx = x + 12; anc = 'end'; } else if (side === 'b') ty = y + 44; else if (side === 'l') { tx = x - 24; anc = 'end'; } else if (side === 'r') { tx = x + 24; anc = 'start'; } else { tx = x - 30; ty = y + 54; anc = 'end'; }
    s += `<text x="${tx}" y="${ty}" font-size="${fs}" font-weight="${fw}" fill="${col}" text-anchor="${anc}" paint-order="stroke" stroke="#fff" stroke-width="6" stroke-linejoin="round">${esc(S.zh)}</text>`;
    obst.push(textRect(tx, ty, S.zh, fs, anc), Object.assign([x - 30, y - 30, 60, 60].map((v, i) => i < 2 ? v + (both ? 0 : 14) : both ? v : v - 28), { dot: 1 }));   // dot：站点圆（外框留了余量，“你在这里”引线按实际大小算）
  }
  // 景点小图标（白底圆 + 线路色细圈 + 彩色剪影，下面写景点名；点一下打开小卡片，见 main.js）
  if (here && pos[here]) { const [x, y] = pos[here]; obst.push(Object.assign([x - 32, y - 32, 64, 64], { me: 1 }), [x, y, PULSE_MAX + 2]); }   // 红点 + 脉动圈最大时的外沿
  NET_DEBUG.obst = obst.slice();
  // “你在这里”标签的首选位置（站名另一侧 / YOU_AT）如果本身不压东西，先占住，图标让开
  let icons = null, youFix = null;
  if (here && pos[here]) {
    // 依次试“你在这里”标签的几个常用位置：标签位本身空着就先占住，再摆图标；图标都能放在手写位置、引线也不压图标才采用
    const [hx, hy] = pos[here];
    // 图标先只用手写位置；还不行再退到网格里。引线可以跨过线路，但不能穿过图标 / 图标引线 / 站名 / 站点
    const spots = [...youSpots(here, pos), ...youRing(hx, hy)];
    for (const [noGrid, soft, extra] of [[true, false], [true, true], [true, true, true], [false, true, true]]) { if (icons) break;
      for (const [lx, ly] of spots) {
        const r = [lx - 80, ly - 27, 160, 54];
        if (lx < 84 || ly < 30 || lx > w - 84 || ly > h - 30 || obst.some(o => o.length === 4 && hit(r, o))) continue;
        if (!noGrid && youCost(hx, hy, lx, ly, obst) >= 1000) continue;   // 第 2 轮慢，先用固定障碍筛一遍
        const ob = [...obst, r], t = placeIcons(pos, ob, !!opts.portrait, here, noGrid, extra);
        if (t.some(a => a.forced || (noGrid && a.grid) || (!soft && a.ringSoft))) continue;   // 先找图标都不用让的；再允许别的站的图标被脉动圈扫到（ringSoft，本来就允许）；最后图标可以退到网格
        ob.splice(ob.indexOf(r), 1);
        if (youCost(hx, hy, lx, ly, ob) >= 1000) continue;
        icons = t; youFix = [lx, ly]; obst.length = 0; obst.push(...ob); break;
      }
    }
  }
  if (!icons) icons = placeIcons(pos, obst, !!opts.portrait, here);   // 先摆图标，“你在这里”标签再挑一个不压图标 / 站名的方向
  const youXY = here && pos[here] ? youFix || youAt(here, pos, obst, w, h) : null;
  NET_DEBUG.youFix = youFix;
  for (const a of icons) {
    const ring = LINES[STATIONS[a.code].lines[0]].color;
    if (a.leader) { const [sx, sy] = a.leader, d = Math.hypot(a.x - sx, a.y - sy), ux = (a.x - sx) / d, uy = (a.y - sy) / d; s += `<line class="attrlead" x1="${(sx + ux * 16).toFixed(1)}" y1="${(sy + uy * 16).toFixed(1)}" x2="${(a.x - ux * (ICON_R + 1)).toFixed(1)}" y2="${(a.y - uy * (ICON_R + 1)).toFixed(1)}" stroke="${ring}" stroke-width="3" stroke-dasharray="2 5" stroke-linecap="round"/>`; }
    s += `<g class="attr" data-attr="${a.id}" data-code="${a.code}"${a.forced ? ' data-forced="1"' : ''}${a.grid ? ' data-grid="1"' : ''}${a.ringSoft ? ' data-ringsoft="1"' : ''}><circle cx="${a.x}" cy="${a.y + (a.mode === 'r' ? 0 : 8)}" r="${ICON_R + 14}" fill="#fff" fill-opacity="0"/>${iconSVG(a.icon, a.x, a.y, ICON_R, ring)}`;
    const [lx, ly, anc] = labelAt(a.x, a.y, a.name, a.mode);
    s += `<text class="attrnm" x="${lx}" y="${ly.toFixed(1)}" font-size="${iconFs(a.name)}" font-weight="700" fill="#34404F" text-anchor="${anc}" paint-order="stroke" stroke="#fff" stroke-width="5" stroke-linejoin="round">${esc(a.name)}</text></g>`;
  }
  // 你在这里：红点 + 脉动圈 + 标签
  if (here && pos[here]) {
    const [x, y] = pos[here];
    if (!opts.wall) s += `<circle class="pulse" cx="${x}" cy="${y}" r="${PULSE_R}" fill="none" stroke="#FF5A4E" stroke-width="${PULSE_W}"/>`;
    // 标签放在站名的另一侧（不盖住站名）；几个拐角站单独指定
    const [lx, ly] = youXY;
    s += `<g class="youare"><line x1="${x}" y1="${y}" x2="${lx}" y2="${ly}" stroke="#FF5A4E" stroke-width="5"/><rect x="${lx - 78}" y="${ly - 25}" width="156" height="50" rx="25" fill="#FF5A4E" stroke="#fff" stroke-width="4"/><text x="${lx}" y="${ly + 10}" font-size="28" font-weight="800" fill="#fff" text-anchor="middle">你在这里</text></g>`;
    s += `<circle class="here" cx="${x}" cy="${y}" r="${opts.wall ? 20 : 16}" fill="#FF5A4E" stroke="#fff" stroke-width="5"/>`;
  }
  return s + '</svg>';
}
const YOU_D = { R: [128, 0], L: [-128, 0], B: [0, 74], U: [0, -70], UR: [140, -96], DR: [150, 100], UL: [-140, -96], DL: [-150, 100], UU: [80, -130], UUL: [-80, -130], UR2: [100, -120], UR3: [96, -164], BL: [-70, 80] };
/** “你在这里”标签位置：默认放在站名的另一侧；obst 给了就按顺序换方向，躲开景点图标（站名、站点也躲，不压别的东西） */
const youPref = (here, pos) => YOU_AT[here] || { l: 'R', r: 'L', a: 'B', A: 'B', b: 'U', x: 'UR' }[pos[here][2]];
/** 常用位置：首选方向（站名另一侧 / YOU_AT）+ 几个固定方向 */
function youSpots(here, pos) { const [x, y] = pos[here]; return [youPref(here, pos), 'U', 'B', 'R', 'L', 'UR', 'UR2', 'UR3', 'DR', 'UL', 'DL', 'BL'].map(sd => [x + YOU_D[sd][0], y + YOU_D[sd][1]]); }
const youRing = (x, y) => { const out = []; for (const d of [90, 110, 130, 150, 175, 200, 230, 260, 300]) for (const sx of [1.3, 1, 1.7]) for (let k = 0; k < 36; k++) out.push([x + Math.round(Math.cos(k / 36 * Math.PI * 2) * d * sx), y + Math.round(Math.sin(k / 36 * Math.PI * 2) * d)]); out.sort((a, b) => Math.hypot(a[0] - x, a[1] - y) - Math.hypot(b[0] - x, b[1] - y)); return out; };
/** 标签放在 (lx, ly) 的代价：标签压到任何东西 / 引线压到站名、站点、图标 = 每个 1000；引线跨过线路 = 1 */
function youCost(x, y, lx, ly, obst) {
  const d = Math.hypot(lx - x, ly - y), e = Math.min(80 / Math.max(1e-6, Math.abs(lx - x)), 27 / Math.max(1e-6, Math.abs(ly - y)));
  const pill = [lx - 80, ly - 27, 160, 54], L = segRects(x + (lx - x) * 20 / d, y + (ly - y) * 20 / d, lx - (lx - x) * e, ly - (ly - y) * e, 3);   // 引线：从红点外沿（半径 20）到标签边
  return obst.filter(o => o.length === 4 && hit(pill, o)).length * 1000 + obst.filter(o => o.length === 4 && !o.me && !(o[0] < x && x < o[0] + o[2] && o[1] < y && y < o[1] + o[3]) && L.some(r => hit(r, o.dot ? [o[0] + 2, o[1] + 2, o[2] - 4, o[3] - 4] : o))).reduce((t, o) => t + (o.ln ? 1 : 1000), 0);
}
/** “你在这里”标签位置：常用位置里第一个完全不压东西的；都不行就在一圈圈更远的地方找代价最小（其次离站近）的 */
function youAt(here, pos, obst, W = 1e9, H = 1e9) {
  const [x, y] = pos[here], spots = youSpots(here, pos);
  if (!obst) return spots[0];
  const cands = spots.slice();
  cands.push(...youRing(x, y));
  let best = null, bs = Infinity;
  cands.forEach(([lx, ly], i) => {
    if (bs === -1 || lx < 84 || ly < 30 || lx > W - 84 || ly > H - 30) return;
    const n = youCost(x, y, lx, ly, obst), sc = n * 1000 + Math.hypot(lx - x, ly - y);
    if (n === 0 && i < spots.length) { bs = -1; best = [lx, ly]; return; }
    if (sc < bs) { bs = sc; best = [lx, ly]; }
  });
  NET_DEBUG.youN = bs === -1 ? 0 : Math.floor(bs / 1e6);
  return best;
}
/** 屏幕坐标 ↔ svg 坐标（viewBox + 默认 xMidYMid meet；不用 getScreenCTM，某些浏览器在缩放 / 弹窗里会算错） */
export function svgMap(svg) {
  const r = svg.getBoundingClientRect(), vb = svg.viewBox.baseVal, k = Math.min(r.width / vb.width, r.height / vb.height);
  const ox = r.left + (r.width - vb.width * k) / 2, oy = r.top + (r.height - vb.height * k) / 2;
  return { toSvg: (x, y) => [(x - ox) / k, (y - oy) / k], toClient: (x, y) => [ox + x * k, oy + y * k] };
}
/** 全网图上离 (x, y)（svg 坐标）最近的车站；超过 r 返回 null（问路的选站面板用：点站名或圆点附近都算） */
export function nearestStation(x, y, portrait, r = 80) {
  const { pos } = networkLayout(portrait); let best = null, bd = r;
  for (const [c, [px, py, side]] of Object.entries(pos)) {
    // 站名在哪边就往哪边多算一点，点字也行
    const lx = side === 'l' ? px - 60 : side === 'r' ? px + 60 : px, ly = side === 'a' ? py - 30 : side === 'b' ? py + 30 : py;
    const d = Math.min(Math.hypot(x - px, y - py), Math.hypot(x - lx, y - ly)); if (d < bd) { bd = d; best = c; }
  }
  return best;
}

/** 地图里双指捏合缩放 + 单指拖动平移（1–4 倍），双击还原。box = 包着 svg 的容器；返回 reset() */
export function panZoom(box, onTap) {
  const pts = new Map(); let k = 1, tx = 0, ty = 0, start = null, lastTap = 0, tap = null;
  const el = () => box.firstElementChild;
  const apply = () => { const r = box.getBoundingClientRect(), mx = r.width * (k - 1) / 2, my = r.height * (k - 1) / 2; tx = Math.max(-mx, Math.min(mx, tx)); ty = Math.max(-my, Math.min(my, ty)); const e = el(); if (e) { e.style.transform = `translate(${tx}px,${ty}px) scale(${k})`; e.style.transformOrigin = 'center center'; } box.classList.toggle('zoomed', k > 1.01); };
  const snap = () => { const a = [...pts.values()]; if (!a.length) return null; const cx = a.reduce((s, p) => s + p.x, 0) / a.length, cy = a.reduce((s, p) => s + p.y, 0) / a.length; const d = a.length > 1 ? Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y) : 0; return { cx, cy, d, k, tx, ty }; };
  box.addEventListener('pointerdown', e => {
    e.preventDefault(); try { box.setPointerCapture(e.pointerId); } catch (_) {} pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); start = snap();
    if (pts.size === 1) { tap = { t: performance.now(), x: e.clientX, y: e.clientY }; } else tap = null;
  });
  box.addEventListener('pointermove', e => {
    if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); const c = snap(); if (!c || !start) return;
    if (pts.size > 1 && start.d > 10) {
      const r = box.getBoundingClientRect(), ox = start.cx - (r.left + r.width / 2), oy = start.cy - (r.top + r.height / 2);
      const nk = Math.max(1, Math.min(4, start.k * c.d / start.d)), f = nk / start.k;
      k = nk; tx = ox - (ox - start.tx) * f + (c.cx - start.cx); ty = oy - (oy - start.ty) * f + (c.cy - start.cy);
    } else { tx = start.tx + c.cx - start.cx; ty = start.ty + c.cy - start.cy; }
    apply();
  });
  // 双击还原：两次干脆的单指轻点（没拖动、没捏合）
  const up = e => {
    if (tap && pts.size === 1 && performance.now() - tap.t < 280 && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < 12 && onTap && onTap(e.clientX, e.clientY)) lastTap = 0;   // 点到景点图标：打开小卡片（不算双击的第一下）
    else if (tap && pts.size === 1 && performance.now() - tap.t < 280 && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < 12) { const now = performance.now(); if (now - lastTap < 350) { k = 1; tx = ty = 0; apply(); lastTap = 0; } else lastTap = now; }
    tap = null; pts.delete(e.pointerId); start = snap();
  };
  box.addEventListener('pointerup', up); box.addEventListener('pointercancel', up);
  return { reset() { k = 1; tx = ty = 0; pts.clear(); apply(); }, set(nk, x = 0, y = 0) { k = nk; tx = x; ty = y; apply(); }, get scale() { return k; } };
}

/** 厦门地铁全网图（1 橙红 + 2 鹭岛绿，吕厝换乘；3 云天青，湖滨东路 / 火炬园换 1、体育中心 / 五缘湾换 2；4 红色，厦门北换 1、洪坑换 3）；和广州图同款交互 */
// 自动避让要算一阵（手机上一两百毫秒）：同一个「当前站 + 横竖屏」只算一次
const XM_SVG_CACHE = new Map();
export function xmNetworkSVG(here, { portrait = false } = {}) {
  const key = here + '|' + portrait;
  if (!XM_SVG_CACHE.has(key)) XM_SVG_CACHE.set(key, xmNetworkSVGBuild(here, portrait));
  return XM_SVG_CACHE.get(key);
}
function xmNetworkSVGBuild(here, portrait) {
  const W = portrait ? 720 : 1100, H = portrait ? 1100 : 720;
  // 简易坐标：1 号线竖排，2 号线横排，交于吕厝
  const L1 = XM_LINES[1].stations, L2 = XM_LINES[2].stations;
  const iLcu1 = L1.indexOf('lcu'), iLcu2 = L2.indexOf('lcu');
  const pos = {};
  const x0 = portrait ? 360 : 200, y0 = portrait ? 80 : 360, dx = portrait ? 0 : 28, dy = portrait ? 36 : 0;
  L1.forEach((c, i) => { pos[c] = [x0 + (i - iLcu1) * (portrait ? 0 : 28), y0 + (i - iLcu1) * (portrait ? 36 : 0)]; });
  L2.forEach((c, i) => {
    if (c === 'lcu') return;
    const [lx, ly] = pos.lcu;
    pos[c] = portrait ? [lx + (i - iLcu2) * 28, ly] : [lx, ly + (i - iLcu2) * 22];
  });
  const l3tail = new Set();
  // 3 号线（示意）：四个换乘站已经在 1 / 2 号线上有位置 → 中间的站在相邻两个换乘站之间等分；
  // 厦门火车站挂在湖滨东路旁边，五缘湾以东（过海到翔安）沿 1 号线的方向往外排
  if (XM_LINES[3]) {
    const L3 = XM_LINES[3].stations, hb = pos.hbd;
    pos[L3[0]] = portrait ? [hb[0] + 40, hb[1] + 20] : [hb[0] + 20, hb[1] + 40];
    const known = L3.map((c, i) => pos[c] ? i : -1).filter(i => i >= 0), last = known[known.length - 1];
    L3.forEach((c, i) => {
      if (pos[c]) return;
      if (i > last) { const [wx, wy] = pos[L3[last]], k = i - last; pos[c] = portrait ? [wx, wy + k * 30] : [wx + k * 30, wy]; l3tail.add(c); return; }
      const a = known.filter(j => j < i).pop(), b = known.find(j => j > i), t = (i - a) / (b - a), A = pos[L3[a]], B = pos[L3[b]];
      pos[c] = [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t];
    });
  }
  // 4 号线（示意）：保持厦门北 / 洪坑原位，其余站绕到上方 / 左侧，避免压住既有线及景点。
  if (XM_LINES[4]) {
    const A = pos.xmnb, B = pos.hkg;
    pos.jsrb = portrait ? [A[0] - 180, A[1] - 65] : [A[0] - 55, A[1] - 150];
    pos.hxi = portrait ? [A[0] - 90, A[1] - 35] : [A[0] - 25, A[1] - 85];
    ['gxn', 'bzhou', 'cch'].forEach((c, i) => {
      const t = (i + 1) / 4;
      pos[c] = portrait ? [A[0] - 160, A[1] + (B[1] - A[1]) * t] : [A[0] + (B[0] - A[0]) * t, A[1] - 110];
    });
    pos.qwu = portrait ? [B[0] + 105, B[1] - 35] : [B[0] + 160, B[1] - 65];
  }
  // 6 号线（示意）：鼎美 / 马銮中心（2 号线）、官任（1 号线）保持原位。
  // 横屏：角美段从鼎美往左一字排开；马銮中心 → 官任 斜线等分（避开 4 号线横段，不把站点压在红线上）；杏林湾 / 华侨大学挂在官任右下。
  // 竖屏：角美段从鼎美往下排（左下空白处）；马銮中心往上走一列，再往右穿过 4 号线，从左下进官任；
  //       杏林湾 / 华侨大学挂在官任右下。
  const l6lbl = {};
  if (XM_LINES[6]) {
    const L6 = XM_LINES[6].stations, iD = L6.indexOf('dme'), iM = L6.indexOf('mlz'), iG = L6.indexOf('grn');
    const D = pos.dme, M = pos.mlz, Gr = pos.grn;
    const mid = L6.slice(iM + 1, iG), tail = L6.slice(iG + 1);
    L6.slice(0, iD).forEach((c, i, a) => { const k = a.length - i; pos[c] = portrait ? [D[0], D[1] + 16 + 40 * k] : [D[0] - 46 * k, D[1]]; l6lbl[c] = portrait ? 'L' : 'U'; });
    if (portrait) {
      // 竖屏 1 号线圆点几乎挨着，从站间穿过一定压圆点 → 6 号线只在官任本站和 1 号线相交：
      // 杏滨往右、在官浔和丙洲正中间穿过 4 号线竖段，从左下进官任（官任 / 诚毅广场的景点图标挪到 1 号线右侧，见景点循环）
      const P = [[M[0], M[1] - 85], [M[0], M[1] - 168], [M[0], M[1] - 252], [Gr[0] - 257, Gr[1] + 57], [Gr[0] - 82, Gr[1] + 57]], LB = ['L', 'L', 'L', 'U', 'D'];
      mid.forEach((c, i) => { pos[c] = P[i]; l6lbl[c] = LB[i]; });
      tail.forEach((c, i) => { pos[c] = [Gr[0] + 34 * (i + 1), Gr[1] + 34 * (i + 1)]; l6lbl[c] = 'R'; });
    } else {
      // 西滨 / 碑头 / 杏滨：从马銮中心往左下缓斜，到官浔和丙洲正中间才穿过 4 号线横段（不压丙洲圆点）；内茂 / 董任陡一点落到官任。
      // 缓斜段站名写在左上（左下走向的线，左上方是空的；右下会撞 2 号线 / 丙洲站名），陡段写在左边。
      const xc = (pos.gxn[0] + pos.bzhou[0]) / 2, R = pos.gxn[1];
      const P = [[M[0] - 50, M[1] + 36], [M[0] - 110, M[1] + 76], [xc + 48, R - 55], [xc - 16, R + 40], [Gr[0] + 18, Gr[1] - 35]], LB = ['UL', 'UL', 'UL', 'L', 'L'];
      mid.forEach((c, i) => { pos[c] = P[i]; l6lbl[c] = LB[i]; });
      // 官任以后往正下方走两站（官任的景点图标相应往下挪，见下面景点循环）
      tail.forEach((c, i) => { pos[c] = [Gr[0], Gr[1] + 40 * (i + 1)]; l6lbl[c] = i ? 'D' : 'R'; });
    }
  }
  // 归一到画布边距
  const xs = Object.values(pos).map(p => p[0]), ys = Object.values(pos).map(p => p[1]);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const pad = 70, sx = (W - 2 * pad) / Math.max(1, maxX - minX), sy = (H - 2 * pad) / Math.max(1, maxY - minY);
  // 横屏宽度、竖屏高度原来只用了一半多（等比缩放被另一方向卡住）→ 空着的方向单独拉开（最多 2 倍），1 号线 / 2 号线一排站距跟着变大，站名不再挤成一串
  const sc = Math.min(sx, sy), scx = Math.min(sx, sc * 2), scy = Math.min(sy, sc * 2);
  const offX = (W - 2 * pad - (maxX - minX) * scx) / 2, offY = (H - 2 * pad - (maxY - minY) * scy) / 2;
  for (const c of Object.keys(pos)) pos[c] = [pad + offX + (pos[c][0] - minX) * scx, pad + offY + (pos[c][1] - minY) * scy];
  let s = `<svg class="netmap" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg">`;
  s += `<rect width="${W}" height="${H}" rx="28" fill="#FFFFFF"/>`;
  s += `<text x="${W/2}" y="36" text-anchor="middle" font-size="22" font-weight="800" fill="#1B2530">厦门地铁</text>`;
  s += `<text x="${W/2}" y="56" text-anchor="middle" font-size="13" fill="#6B7280">Xiamen Metro · 1号线 闽南红 · 2号线 鹭岛绿${XM_LINES[3] ? ' · 3号线 云天青' : ''}${XM_LINES[4] ? ' · 4号线 红色' : ''}${XM_LINES[6] ? ' · 6号线 紫色' : ''}</text>`;
  for (const [id, L] of Object.entries(XM_LINES)) {
    const pts = L.stations.map(c => pos[c]);
    s += `<polyline points="${pts.map(p => p[0] + ',' + p[1]).join(' ')}" fill="none" stroke="${L.color}" stroke-width="14" stroke-linecap="round" stroke-linejoin="round"/>`;
  }
  let l3alt = false;
  const want = [];
  for (const [c, [x, y]] of Object.entries(pos)) {
    const S = XM_STATIONS[c], both = S.lines.length > 1, hereOn = c === here;
    if (both) {
      s += `<circle data-st="${c}" cx="${x}" cy="${y}" r="11" fill="#fff" stroke="${XM_LINES[S.lines[0]].color}" stroke-width="5"/>`;
      s += `<circle cx="${x}" cy="${y}" r="5" fill="${XM_LINES[S.lines[1]].color}"/>`;
    } else {
      const lc = XM_LINES[S.lines[0]].color;
      s += `<circle data-st="${c}" cx="${x}" cy="${y}" r="8" fill="#fff" stroke="${lc}" stroke-width="5"/>`;
    }
    if (hereOn) s += `<circle cx="${x}" cy="${y}" r="16" fill="none" stroke="#FF5A4E" stroke-width="3"><animate attributeName="r" values="14;20;14" dur="1.6s" repeatCount="indefinite"/></circle>`;
    // 集美软件园北不截成‘集美软件’（会与 1 号线集美软件园混淆）。
    const label = c === 'jsrb' ? S.zh : (S.zh.length > 4 ? S.zh.slice(0, 4) : S.zh);
    let lx = x, ly = y + (portrait ? 18 : (S.lines[0] === 1 ? -14 : 18)), anc = 'middle';
    // 3 号线自己的站：五缘湾以东一字排开的上下交错，中间那段（夹在 1 / 2 号线之间）写在圆点右边，少压别的线
    if (S.lines[0] === 3) {
      if (l3tail.has(c)) { if (portrait) { lx = x + 14; ly = y + 4; anc = 'start'; } else ly = y + ((l3alt = !l3alt) ? -14 : 22); }
      else { lx = x + 13; ly = y + 4; anc = 'start'; }
    }
    if (S.lines[0] === 4) { if (portrait) { lx = x - 14; ly = y + 4; anc = 'end'; } else ly = y - 16; }
    // 厦门北站：横屏写到橙线下方空位，避免和岩内、天水路叠字，也不压到 4 号线红线；竖屏写到圆点右侧，避免被上下橙色站点圈挡住
    if (c === 'xmnb') {
      if (portrait) { lx = x + 16; ly = y + 4; anc = 'start'; }
      else { lx = x; ly = y + 24; anc = 'middle'; }
    }
    // 前浯：竖屏站名改到终点外侧，避免和东界相向伸展叠字
    if (c === 'qwu' && portrait) { lx = x + 14; ly = y + 4; anc = 'start'; }
    // 6 号线自己的站：按上面布局时记下的方位（L 左 / R 右 / U 上 / D 下）写站名，不压 6 号线本身
    const k6 = l6lbl[c];
    if (k6 === 'L') { lx = x - 13; ly = y + 4; anc = 'end'; }
    else if (k6 === 'R') { lx = x + 13; ly = y + 4; anc = 'start'; }
    else if (k6 === 'U') { lx = x; ly = y - 14; anc = 'middle'; }
    else if (k6 === 'D') { lx = x; ly = y + 22; anc = 'middle'; }
    else if (k6 === 'UL') { lx = x - 8; ly = y - 12; anc = 'end'; }
    // 鼎美 / 马銮中心（2 ↔ 6）：横屏 2 号线竖排，站名写到右侧（左边是 6 号线角美段 / 斜线）；
    // 竖屏 2 号线横排，鼎美下面是角美段、马銮中心上面是 6 号线竖列 → 鼎美写左上、马銮中心写右上
    if (XM_LINES[6] && (c === 'dme' || c === 'mlz')) {
      if (!portrait) { lx = x + 16; ly = y + 4; anc = 'start'; }
      else if (c === 'dme') { lx = x - 8; ly = y - 19; anc = 'end'; }
      else { lx = x + 10; ly = y - 19; anc = 'start'; }
    }
    // 官任（1 ↔ 6）：横屏 6 号线从右上斜进、往正下方出 → 站名写左上紧贴圆圈；竖屏从左下进、往右下出 → 站名写左上
    if (XM_LINES[6] && c === 'grn') {
      if (portrait) { lx = x - 24; ly = y - 2; anc = 'end'; }
      else { lx = x - 4; ly = y - 19; anc = 'end'; }   // 横屏贴着换乘大圆写在左上（右上是 6 号线斜进来；下面 6 号线往下走、左下离诚毅广场太近会被认成那站）
    }
    // 竖屏：董任 → 官任 这段紫线从左下方斜进，官任站名写在它左上方；诚毅广场站名也挪到圆点左边
    // （原来在圆点下方，会被官任圆点和紫线压住；右边是景点图标）。两者都避开上面「集美软件」站名（x 不超过圆点 − 24）
    if (XM_LINES[6] && portrait && c === 'cyg') { lx = x - 24; ly = y + 4; anc = 'end'; }
    // 横屏：董任写在圆点右边，左边会和 1 号线「诚毅广场」叠字；略抬高，离「杏锦路」远一点
    if (XM_LINES[6] && !portrait && c === 'dren') { lx = x + (hereOn ? 24 : 22); ly = y + 4; anc = 'start'; }   // 右上是 6 号线往内茂去的斜线，往右多让 8 像素；当前站时再让 2 像素躲开红圈
    // 上面这些是每站的「首选」方位；真正落笔前统一过一遍自动避让（见下面景点循环之后）
    want.push({ c, x, y, dx: lx - x, dy: ly - y, anc, label, fs: hereOn ? 13 : 10, fw: hereOn ? 800 : 600, hub: both });
  }
  // 景点小图标（和广州图一样可点开小卡片）：1 号线横排时放线下方，2 号线竖排时放线右侧；相邻两站错开
  const XR = 13, alt = {};
  // —— 自动避让（3 / 4 / 6 号线合进来以后，横屏 1 号线一排、竖屏 2 号线一排站距只剩 20 来像素，固定方位会字压字）——
  // 障碍物：所有车站圆点、所有线路（14 像素粗的折线段）、已放好的站名 / 景点图标；先按「当前站 → 换乘站 → 其他站」给站名挑位置，再放景点图标。
  // 每站 / 每个图标先试上面写好的首选方位（以前人工调过的位置照旧生效），压到东西才换候选方位。
  const boxes = [], segs = [];
  const tw = (t, fs) => [...t].reduce((w, ch) => w + (ch.charCodeAt(0) > 255 ? fs : 0.6 * fs), 0);
  const tbox = (x, y, t, fs, anc) => { const w = tw(t, fs), x0 = anc === 'middle' ? x - w / 2 : anc === 'end' ? x - w : x; return [x0 - 2, y - 0.9 * fs - 2, x0 + w + 2, y + 0.2 * fs + 2]; };
  // 竖排站名（anc = 'v'）：(x, y) 是第一个字的上沿中点，一字一行往下排
  const vbox = (x, y, t, fs) => [x - fs / 2 - 3, y - 2, x + fs / 2 + 3, y + [...t].length * fs + 2];
  const ov = (A, B) => Math.max(0, Math.min(A[2], B[2]) - Math.max(A[0], B[0])) * Math.max(0, Math.min(A[3], B[3]) - Math.max(A[1], B[1]));
  // 线段穿过矩形（矩形按线宽外扩）的长度：Liang–Barsky 裁剪
  const segIn = (B, [ax, ay, bx, by, hw]) => {
    const x0 = B[0] - hw, y0 = B[1] - hw, x1 = B[2] + hw, y1 = B[3] + hw, dx = bx - ax, dy = by - ay;
    if ((ax < x0 && bx < x0) || (ax > x1 && bx > x1) || (ay < y0 && by < y0) || (ay > y1 && by > y1)) return 0;
    let t0 = 0, t1 = 1;
    for (const [p, q] of [[-dx, ax - x0], [dx, x1 - ax], [-dy, ay - y0], [dy, y1 - ay]]) {
      if (p === 0) { if (q < 0) return 0; continue; }
      const r = q / p; if (p < 0) { if (r > t1) return 0; if (r > t0) t0 = r; } else { if (r < t0) return 0; if (r < t1) t1 = r; }
    }
    return (t1 - t0) * Math.hypot(dx, dy);
  };
  // 权重：字压字（站名 / 图标，boxes 第 5 项缺省 = 60）按面积最重；压圆点按压进去的深度；压线按穿过长度 × 30
  // 站名离哪个圆点最近，小朋友就会以为是哪一站：最近的圆点（字框到圆点圆心的距离）必须是自己这站，否则重罚
  const dotR = c => c === here ? 10 : 0;   // 当前站外面多一圈半径 20 的红圈（普通圆点半径约 10），看上去大一圈，扣掉这 10 像素   // 按圆点圆心算（按外沿算的话，竖屏 2 号线这种站距 17 像素的密排，紧贴自己圆点的字也会被判成离邻站更近）
  const rectD = (B, x, y) => Math.hypot(Math.max(B[0] - x, 0, x - B[2]), Math.max(B[1] - y, 0, y - B[3]));
  const stCodes = Object.keys(pos);
  const notMine = (B, c) => { const d0 = rectD(B, ...pos[c]) - dotR(c); return stCodes.some(o => o !== c && rectD(B, ...pos[o]) - dotR(o) <= d0 + 1); };
  const NEAR = 5000;   // 不带引线的站名：硬约束
  // 圆点（boxes 第 5 项 = 10）按真实圆形算：字框到圆心距离小于圆半径（含描边）才算压到
  const dotHit = (B, O) => { const r = (O[2] - O[0]) / 2 - 0.5, d = rectD(B, (O[0] + O[2]) / 2, (O[1] + O[3]) / 2); return d < r ? 200 + (r - d) * 100 : 0; };
  const cost = (bs, own) => bs.reduce((t, B) => t + boxes.reduce((u, O) => u + (O[4] === 10 ? dotHit(B, O) : ov(B, O) * (O[4] ?? 60)), 0) + segs.reduce((u, g) => u + (g[6] && g[6] === own ? 0 : segIn(B, g) * g[5]), 0)
    + (B[0] < 4 || B[2] > W - 4 || B[1] < 62 || B[3] > H - 4 ? 1e5 : 0), 0);
  for (const L of Object.values(XM_LINES)) for (let i = 1; i < L.stations.length; i++) { const [ax, ay] = pos[L.stations[i - 1]], [bx, by] = pos[L.stations[i]]; segs.push([ax, ay, bx, by, 7, 30]); }
  for (const [c, [x, y]] of Object.entries(pos)) { const r = c === here ? 21 : XM_STATIONS[c].lines.length > 1 ? 14 : 11; boxes.push([x - r, y - r, x + r, y + r, 10]); }   // 当前站外面有一圈跳动的红圈（半径到 20）
  const ICAND = [[0, 0], [0, 26], [0, -40], [-36, 0], [36, 0], [-40, 26], [40, 26], [-40, -30], [40, -30], [0, 52], [0, -64], [-70, 0], [70, 0], [-60, 40], [60, 40], [-60, -40], [60, -40]];
  for (const R of [24, 40, 56, 72, 90, 110, 130, 150, 180, 210, 240]) for (let k = 0; k < 24; k++) ICAND.push([Math.round(Math.cos(k * Math.PI / 12) * R), Math.round(Math.sin(k * Math.PI / 12) * R)]);
  // 站名候选方位（相对圆点；换乘站圆点大 3 像素，往外再推 3）：右、左、上、下、四个斜角，再远一圈
  const LCAND = [[14, 4, 'start'], [-14, 4, 'end'], [0, -15, 'middle'], [0, 23, 'middle'], [10, -11, 'start'], [-10, -11, 'end'], [10, 19, 'start'], [-10, 19, 'end'],
    [0, -27, 'middle'], [0, 35, 'middle'], [22, 4, 'start'], [-22, 4, 'end'], [14, -21, 'start'], [-14, -21, 'end'], [14, 29, 'start'], [-14, 29, 'end'], [0, -39, 'middle'], [0, 47, 'middle'],
    // 实在放不下（竖屏 2 号线横排一站只有 18 像素宽）：站名竖排写在圆点正下 / 正上方
    [0, 14, 'v'], [0, -14, 'v'], [0, 26, 'v'], [0, -26, 'v']];
  // 候选顺序按这站所在线段的走向排：横着走的一排（如横屏 1 号线）先试正上 / 正下，竖着走的先试左 / 右——
  // 斜角方位离圆点远一点就分不清是哪一站的字，排在后面
  const dirOf = c => {
    const nb = [];
    for (const L of Object.values(XM_LINES)) { const i = L.stations.indexOf(c); if (i < 0) continue; if (i > 0) nb.push(L.stations[i - 1]); if (i < L.stations.length - 1) nb.push(L.stations[i + 1]); }
    const [x, y] = pos[c], d = nb.map(n => { const ax = Math.abs(pos[n][0] - x), ay = Math.abs(pos[n][1] - y); return ay < 0.35 * ax ? 'H' : ax < 0.35 * ay ? 'V' : 'D'; });
    const gap = Math.min(...nb.map(n => Math.abs(pos[n][0] - x)));
    // 横排站距连「上下交错」都放不下（两站距 < 字宽，如竖屏 2 号线），竖排字排到最前
    if (d.every(k => k === 'H') && 2 * gap < 48) return 'Hv';   // 48 = 四字站名 + 边距；按整排算，短站名也跟着竖排，一排看着整齐
    return d.every(k => k === 'H') ? 'H' : d.every(k => k === 'V') ? 'V' : 'D';
  };
  const rank = { Hv: ([a, b, n]) => n === 'v' ? (Math.abs(b) < 20 ? 0 : 1) : a === 0 ? 2 : 5, H: ([a, b, n]) => n === 'v' ? 9 : a === 0 ? (Math.abs(b) < 30 ? 0 : 2) : b > 6 || b < -6 ? 3 : 5, V: ([a, b, n]) => n === 'v' ? 9 : b === 4 ? (Math.abs(a) < 20 ? 0 : 1) : 3, D: () => 0 };
  const pick = (w, fine) => {
    const r = w.c === here ? 9 : w.hub ? 3 : 0, big = w.fs > 10 ? 3 : 0, rk = rank[w.dir || (w.dir = dirOf(w.c))];
    const cand = LCAND.map((q, i) => [rk(q) * 100 + i, q]).sort((p, q) => p[0] - q[0]).map(([, [a, b, n]]) => [a + Math.sign(a) * r, b + Math.sign(b) * r + (b > 6 ? big : 0), n]);
    let best = null;
    for (const [dx0, dy0, anc] of [...(w.dir === 'Hv' ? [] : [[w.dx, w.dy, w.anc]]), ...cand])
      for (const [jx, jy] of fine ? [[0, 0], [0, 3], [0, -3], [3, 0], [-3, 0], [0, 6], [0, -6], [6, 0], [-6, 0]] : [[0, 0]]) {
        const tx = w.x + dx0 + jx, ty = w.y + dy0 + jy + (anc === 'v' && dy0 < 0 ? -[...w.label].length * w.fs : 0);
        const bx = anc === 'v' ? vbox(tx, ty, w.label, w.fs) : tbox(tx, ty, w.label, w.fs, anc), k = cost([bx], w.c) + (notMine(bx, w.c) ? NEAR : 0);
        if (!best || k < best.k - 0.5) best = { ...w, k, tx, ty, anc, bx }; if (k === 0) return best;
      }
    return best;
  };
  // 先放：当前站 → 换乘站 → 以前人工调过方位的站（董任写右边、诚毅广场、厦门北、前浯、鼎美、马銮中心）→ 其他站
  const PIN = new Set(['dren', 'cyg', 'xmnb', 'qwu', 'dme', 'mlz']);
  const order = want.slice().sort((p, q) => (q.c === here) - (p.c === here) || q.hub - p.hub || PIN.has(q.c) - PIN.has(p.c));
  const lab = order.map(w => { const b = pick(w, false); boxes.push(b.bx); return b; });
  // 第二遍：还压着别人的站名，拿掉自己再细挪（±3 / ±6 像素）找空位
  for (let pass = 0; pass < 3; pass++) for (let i = 0; i < lab.length; i++) {
    boxes.splice(boxes.indexOf(lab[i].bx), 1);
    if (cost([lab[i].bx], lab[i].c) + (notMine(lab[i].bx, lab[i].c) ? NEAR : 0) > 0) lab[i] = pick(lab[i], true);
    boxes.push(lab[i].bx);
  }
  // 第三遍（换乘核心区：吕厝一带 1 / 2 / 3 / 4 号线挤在一起）：附近实在没空位的站名，拉到稍远的空白处，用细灰线连回圆点
  let leads = '';
  for (let i = 0; i < lab.length; i++) {
    boxes.splice(boxes.indexOf(lab[i].bx), 1);
    const w = lab[i];
    // 竖屏杏林村：左边离董任太近、右边是华侨大学，贴着圆点写会夹在杏林村和园博苑中间分不清 → 和杏锦路一样拉引线
    const force = portrait && w.c === 'xlv';
    const cur = force ? Infinity : cost([w.bx], w.c) + (notMine(w.bx, w.c) ? NEAR : 0);
    if (cur > 0) {
      let best = null;
      for (const R of [20, 26, 34, 46, 58, 72, 88, 104, 122, 140]) {
        for (let k = 0; k < 24; k++) {
          const t = k * Math.PI / 12, ex = Math.cos(t) * R, ey = Math.sin(t) * R, anc = ex > 8 ? 'start' : ex < -8 ? 'end' : 'middle';
          const tx = w.x + ex, ty = w.y + ey + 4, bx = tbox(tx, ty, w.label, w.fs, anc);
          const lx = Math.max(bx[0], Math.min(w.x, bx[2])), ly = Math.max(bx[1], Math.min(w.y, bx[3]));
          // 细线压到别的站名 / 圆点 / 图标就扣分（自己这站的圆点不算）
          const lead = boxes.reduce((u, O) => u + (!(O[0] <= w.x && w.x <= O[2] && O[1] <= w.y && w.y <= O[3]) && segIn(O, [w.x, w.y, lx, ly, 0]) > 0.5 ? 60 : 0), 0);
          // 带引线的站名有细线连着自己的圆点，最近圆点规则降为软约束（仍优先满足），字压字照样重罚
          const kk = cost([bx], w.c) + (notMine(bx, w.c) ? 400 : 0) + Math.max(0, lead) + R * 0.05;
          if (!best || kk < best.kk) best = { ...w, kk, k: 0, tx, ty, anc, bx, lx, ly };
        }
        if (best.kk < R * 0.05 + 0.5) break;
      }
      if (best.kk < cur) { lab[i] = { ...best, lead: true }; segs.push([w.x, w.y, best.lx, best.ly, 1, 5]); leads += `<line x1="${+w.x.toFixed(1)}" y1="${+w.y.toFixed(1)}" x2="${+best.lx.toFixed(1)}" y2="${+best.ly.toFixed(1)}" stroke="#6B7280" stroke-width="1"/>`; }
    }
    boxes.push(lab[i].bx);
  }
  s += leads;
  // 景点图标最后放（站名优先贴着自己的圆点；图标带虚线，挪远一点也认得出是哪站的）
  let sa = '';
  for (const a of XM_ATTRACTIONS) {
    const [x, y] = pos[a.code], S = XM_STATIONS[a.code], onL1 = S.lines.includes(1);
    let ix, iy, anc = 'middle', tx, ty;
    if (a.code === 'lcu') { ix = portrait ? x - 50 : x - 40; iy = portrait ? y - 44 : y + 40; }
    else if (onL1) { if (portrait) { const k = (alt.p1 = !alt.p1) ? 1 : 2; ix = x - 40 * k; iy = y; } else { const k = (alt.l1 = !alt.l1) ? 1 : 2; ix = x; iy = y + 22 + 26 * k; } }
    else { if (portrait) { const k = (alt.p2 = !alt.p2) ? 1 : 2; ix = x + 8; iy = y - 30 - 40 * k; } else { const k = (alt.l2 = !alt.l2) ? 1 : 2; ix = x + 70 + 46 * (k - 1); iy = y; } }
    // 横屏时 2 号线「湿地公园」图标会压住 3 号线东段的「鼓锣」，往上挪开
    if (a.code === 'sdy' && !portrait) iy -= 42;
    // 横屏 6 号线杏林湾 / 华侨大学挂在官任正下方：官任景点图标挪到它们下面
    if (a.code === 'grn' && !portrait && XM_LINES[6]) iy = y + 22 + 26 * 5;
    // 竖屏 6 号线从左下进官任：诚毅广场 / 官任两个景点图标挪到 1 号线右侧（上下错开，不压杏林湾 / 华侨大学）
    if (portrait && XM_LINES[6] && (a.code === 'cyg' || a.code === 'grn')) { ix = x + 70; iy = a.code === 'cyg' ? y - 55 : y - 28; }
    // 首选位置压到线 / 圆点 / 站名 / 别的图标时，在它周围找空位（图标 + 图标名一起算）
    const ownLab = (lab.find(b => b.c === a.code) || {}).bx;
    let best = null;
    for (const [ox, oy] of ICAND) {
      if (best && 0.4 * Math.hypot(ox, oy) >= best.k) continue;   // 光距离分就已经比现有最好的差，不用算了
      const jx = ix + ox, jy = iy + oy, bs = [[jx - XR - 2, jy - XR - 2, jx + XR + 2, jy + XR + 2], tbox(jx, jy + XR + 12, a.name, 10, 'middle')];
      // 虚线压到站名 / 圆点也扣分（自己这站的圆点不算）；图标 / 图标名压东西按面积重罚
      const k = cost(bs) + boxes.reduce((u, O) => u + (!(O[0] <= x && x <= O[2] && O[1] <= y && y <= O[3]) && segIn(O, [x, y, jx, jy, 0]) > 0.5 ? (O[4] === 10 ? 3 : O === ownLab ? 80 : 12) : 0), 0) + 0.4 * Math.hypot(ox, oy);   // 穿过自己站名重罚；离首选位置越远越扣分
      if (!best || k < best.k - 0.5) best = { k, jx, jy, bs }; if (k === 0) break;   // 首选位置本身就空着才会是 0
    }
    ix = best.jx; iy = best.jy; boxes.push(...best.bs); segs.push([x, y, ix, iy, 1.5, 2, a.code]);
    tx = ix; ty = iy + XR + 12;
    sa += `<line x1="${x}" y1="${y}" x2="${ix}" y2="${iy}" stroke="#9AA3AD" stroke-width="2" stroke-dasharray="2 4"/>`;
    sa += `<g class="attr" data-attr="${a.id}" data-code="${a.code}"><circle cx="${ix}" cy="${iy}" r="${XR + 10}" fill="#fff" fill-opacity="0"/>${iconSVG(a.icon, ix, iy, XR, XM_LINES[S.lines[0]].color)}`;
    sa += `<text x="${tx}" y="${ty}" font-size="10" font-weight="700" fill="#34404F" text-anchor="${anc}" paint-order="stroke" stroke="#fff" stroke-width="4" stroke-linejoin="round">${a.name}</text></g>`;
  }
  for (const b of lab) s += `<text data-code="${b.c}"${b.lead ? ' data-lead="1"' : ''} x="${+b.tx.toFixed(1)}" y="${+b.ty.toFixed(1)}" ${b.anc === 'v' ? 'writing-mode="vertical-rl" text-anchor="start"' : `text-anchor="${b.anc}"`} font-size="${b.fs}" font-weight="${b.fw}" fill="#1B2530" paint-order="stroke" stroke="#fff" stroke-width="3" stroke-linejoin="round">${b.label}</text>`;
  s += sa;
  s += `</svg>`;
  return s;
}
/**
 * 福州地铁全网图（1 / 2 / 4 / 5 / 6 号线 + 滨海快线）：示意坐标（不是真实地理位置，只保持大致方位：1 号线南北贯穿、4 号线绕城、5 号线西边南下到福州火车南站、2 号线东西向、6 号线 / 滨海快线往东南）。
 * 站名和景点图标自动避让（fzNetworkSVG 里按候选方位挑不压别人的位置）。
 * FZ_ANCHOR = 换乘站 / 端点 / 拐点的格点坐标（x 东、y 南）；其余车站按站序在相邻锚点之间等分。站名、颜色来自 js/data/fz-lines.js。
 * 新线路：在 FZ_ANCHOR 里给它的端点和拐点加坐标即可。
 */
export const FZ_ANCHOR = {
  fzxf: [0, -13], fzfz: [0, -9.4], fzdjk: [0, -5], fznmd: [0, -3.6], fzscj: [0.6, 1], fzcm: [1.6, 6.5], fzfzn: [2.2, 9.5], fzap: [3.4, 10], fzsjk: [7.5, 10.6],
  fzbz: [-8, 2.4], fzht: [-6.6, -1.6], fzjns: [-5.6, -3.8], fzxm: [-2.4, -5], fzdmn: [3.2, -5], fzsjch: [4.4, -5], fzqy: [5.6, -3.2], fzgmg: [5.8, -1.6], fzhhgy: [5.2, 2.4], fzlp: [4.2, 6.6], fzlzwq: [-0.2, 7.4], fzdfj: [-2.2, 8],
  fzjxhy: [-9.4, -9.4], fznldx: [-8.6, -6], fzjs: [-5.6, 1.4], fzdl: [-4, 3.6], fzyx: [-3, 6.6], fzlzgz: [-1.4, 9.4], fzlj: [1, 9.8],
  // 第三批：2 号线（西边苏洋 → 金山 → 南门兜 → 前屿 → 东边洋里）
  fzsuy: [-12.4, -2.6], fzhw: [-8.2, 0.2], fzyl: [10, -3.4],
  // 6 号线（潘墩 → 林浦 → 梁厝 / 下洋 → 东去长乐万寿）
  fzpd: [3.2, 5], fzlc: [5, 10.2], fzxy: [6.3, 10.4], fzyq: [8.6, 9.2], fzwsh: [15, 8.2],
  // 滨海快线（福州火车站 → 东门 → 闽都 → 南公园 → 三叉街 → 帝封江 → 南下东去机场 / 文岭）
  fzmd: [2.2, -2.4], fzngy: [2.3, -0.6], fzscjb: [1.9, 1.5], fzxq: [-0.6, 12.6], fzjc: [13, 13.2], fzwl: [15, 12.4]
};
export function fzLayout() {
  const pos = {};
  for (const L of Object.values(FZ_LINES)) {
    const st = L.stations, idx = st.map((c, i) => FZ_ANCHOR[c] ? i : -1).filter(i => i >= 0);
    if (!idx.length) continue;
    st.forEach((c, i) => {
      if (pos[c]) return;
      if (FZ_ANCHOR[c]) { pos[c] = [...FZ_ANCHOR[c]]; return; }
      let a = idx.filter(k => k < i).pop(), b = idx.find(k => k > i);
      if (a === undefined) a = b; if (b === undefined) b = a;
      const t = a === b ? 0 : (i - a) / (b - a), A = FZ_ANCHOR[st[a]], B = FZ_ANCHOR[st[b]];
      pos[c] = [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t];
    });
  }
  return pos;
}
/** 景点图标相对车站的偏移（像素）：东街口/西门/南门兜/达道挤在一起，各放一边免得图标和字叠在一起 */
const FZ_ATTR_OFF = { fzxm: [-58, -32], fzdjk: [-24, -52], fznmd: [-50, 4], fzdd: [-50, 12] };
/** 这几站的站名换个位置（默认在点的右上方，这几处太挤）：[dx, dy, text-anchor] */
const FZ_LABEL_AT = { fzfhc: [0, 19, 'middle'], fzzy: [-9, 4, 'end'], fzjns: [-9, -2, 'end'], fzslyy: [8, 19, 'start'], fzlz: [3, 18, 'start'],
  fzlzgz: [-5, 15, 'end'], fzqj: [0, 18, 'middle'], fzlj: [-3, -10, 'middle'] };
export function fzNetworkSVG(here, { portrait = false } = {}) {
  const W = portrait ? 720 : 1100, H = portrait ? 1100 : 720;
  const raw = fzLayout(), pos = {};
  for (const [c, [x, y]] of Object.entries(raw)) pos[c] = [x, y];
  const xs = Object.values(pos).map(p => p[0]), ys = Object.values(pos).map(p => p[1]);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const pad = 70, sc = Math.min((W - 2 * pad) / Math.max(1, maxX - minX), (H - 2 * pad - 40) / Math.max(1, maxY - minY));
  const ox = (W - (maxX - minX) * sc) / 2, oy = 40 + (H - 40 - (maxY - minY) * sc) / 2;
  for (const c of Object.keys(pos)) pos[c] = [ox + (pos[c][0] - minX) * sc, oy + (pos[c][1] - minY) * sc];
  const lines = Object.values(FZ_LINES);
  let s = `<svg class="netmap" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg">`;
  s += `<rect width="${W}" height="${H}" rx="28" fill="#FFFFFF"/>`;
  s += `<text x="${W / 2}" y="34" text-anchor="middle" font-size="22" font-weight="800" fill="#1B2530">福州地铁</text>`;
  s += `<text x="${W / 2}" y="54" text-anchor="middle" font-size="13" fill="#6B7280">Fuzhou Metro · ${lines.map(L => L.zh).join(' · ')}</text>`;
  for (const L of lines) s += `<polyline class="fzline" data-line="${L.id}" points="${L.stations.map(c => pos[c].map(v => v.toFixed(1)).join(',')).join(' ')}" fill="none" stroke="${L.color}" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"/>`;
  // 出站换乘（水部↔闽都、1 号线三叉街↔滨海快线三叉街）：两站之间画灰色虚线
  for (const [c, S] of Object.entries(FZ_STATIONS)) if (S.twin && c < S.twin && pos[c] && pos[S.twin]) s += `<line class="ox" x1="${pos[c][0].toFixed(1)}" y1="${pos[c][1].toFixed(1)}" x2="${pos[S.twin][0].toFixed(1)}" y2="${pos[S.twin][1].toFixed(1)}" stroke="#6B7280" stroke-width="3" stroke-dasharray="3 3"/>`;
  for (const [c, [x, y]] of Object.entries(pos)) {
    const S = FZ_STATIONS[c], hub = S.lines.length > 1;
    if (hub) s += `<circle cx="${x}" cy="${y}" r="9" fill="#fff" stroke="#1B2530" stroke-width="3.5"/>`;
    else s += `<circle cx="${x}" cy="${y}" r="5.5" fill="#fff" stroke="${FZ_LINES[S.lines[0]].color}" stroke-width="3.5"/>`;
    if (c === here) s += `<circle cx="${x}" cy="${y}" r="15" fill="none" stroke="#FF5A4E" stroke-width="3"><animate attributeName="r" values="13;19;13" dur="1.6s" repeatCount="indefinite"/></circle>`;
  }
  // 站名 / 景点自动避让（第三批：6 条线 102 站挤在一张图上，固定“右上方”会一个压一个）：
  // 先放所有站点圆点当障碍，再放景点图标（候选方位里挑不压东西的），最后按“当前站 → 换乘站 → 其他站”的顺序给站名挑位置。
  const boxes = [], fsOf = c => c === here ? 14 : FZ_STATIONS[c].lines.length > 1 ? 11 : 9.5;
  const tw = (t, fs) => [...t].reduce((w, ch) => w + (ch.charCodeAt(0) > 255 ? fs : ch === ' ' ? 0.3 * fs : 0.55 * fs), 0);
  const tbox = (x, y, t, fs, anc) => { const w = tw(t, fs), x0 = anc === 'middle' ? x - w / 2 : anc === 'end' ? x - w : x; return [x0 - 1.5, y - 0.92 * fs - 1.5, x0 + w + 1.5, y + 0.25 * fs + 1.5]; };
  const ov = (A, B) => Math.max(0, Math.min(A[2], B[2]) - Math.max(A[0], B[0])) * Math.max(0, Math.min(A[3], B[3]) - Math.max(A[1], B[1]));
  const cost = (bs) => bs.reduce((t, B) => t + boxes.reduce((u, O) => u + ov(B, O), 0) + (B[0] < 4 || B[2] > W - 4 || B[1] < 62 || B[3] > H - 4 ? 1e4 : 0), 0);
  for (const [c, [x, y]] of Object.entries(pos)) { const r = FZ_STATIONS[c].lines.length > 1 ? 10 : 7; boxes.push([x - r, y - r, x + r, y + r]); }
  const ICAND = [[-22, 20], [22, 20], [-30, -6], [30, -6], [0, 30], [0, -34], [-40, 26], [40, 26], [-44, -20], [44, -20], [-56, 4], [56, 4]];
  let sa = '';
  for (const a of FZ_ATTRACTIONS) { const p = pos[a.code]; if (!p) continue;
    let best = null;
    for (const [dx, dy] of [FZ_ATTR_OFF[a.code] || ICAND[0], ...ICAND]) { const ix = p[0] + dx, iy = p[1] + dy, bs = [[ix - 15, iy - 15, ix + 15, iy + 15], tbox(ix, iy + 25, a.name, 10, 'middle')], k = cost(bs);
      if (!best || k < best.k - 0.5) best = { k, ix, iy, bs }; if (k === 0) break; }
    const { ix, iy } = best; boxes.push(...best.bs);
    sa += `<line x1="${p[0]}" y1="${p[1]}" x2="${ix}" y2="${iy}" stroke="#9AA3AD" stroke-width="2" stroke-dasharray="2 4"/>`;
    sa += `<g class="attr" data-attr="${a.id}" data-code="${a.code}">${iconSVG(a.icon, ix, iy, 13, FZ_LINES[FZ_STATIONS[a.code].lines[0]].color)}`;
    sa += `<text x="${ix}" y="${iy + 25}" font-size="10" font-weight="700" fill="#34404F" text-anchor="middle" paint-order="stroke" stroke="#fff" stroke-width="4" stroke-linejoin="round">${a.name}</text></g>`; }
  const LCAND = [[9, -7, 'start'], [9, 4, 'start'], [-9, 4, 'end'], [-9, -7, 'end'], [0, -11, 'middle'], [0, 17, 'middle'], [10, 13, 'start'], [-10, 13, 'end'], [12, -14, 'start'], [-12, -14, 'end'], [0, 26, 'middle'], [0, -20, 'middle'],
    [16, -2, 'start'], [-16, -2, 'end'], [14, 20, 'start'], [-14, 20, 'end'], [14, -20, 'start'], [-14, -20, 'end'], [0, 34, 'middle'], [0, -28, 'middle']];
  const order = Object.keys(pos).sort((p, q) => (q === here) - (p === here) || FZ_STATIONS[q].lines.length - FZ_STATIONS[p].lines.length);
  const lab = [];
  const pick = (c, extra) => {
    const [x, y] = pos[c], hub = FZ_STATIONS[c].lines.length > 1, fs = fsOf(c), S = FZ_STATIONS[c], label = S.zh.length > 5 ? S.zh.slice(0, 5) : S.zh, r = hub ? 2 : 0;
    let best = null;
    for (const [dx0, dy0, anc] of [...(FZ_LABEL_AT[c] ? [FZ_LABEL_AT[c]] : []), ...LCAND]) for (const [jx, jy] of extra ? [[0, 0], [0, 3], [0, -3], [3, 0], [-3, 0], [3, 3], [-3, -3], [3, -3], [-3, 3], [0, 6], [0, -6]] : [[0, 0]]) {
      const dx = dx0 + jx, dy = dy0 + jy, tx = x + dx + Math.sign(dx0) * r, ty = y + dy + (dy0 < 0 ? -r : dy0 > 6 ? r : 0), bx = tbox(tx, ty, label, fs, anc), k = cost([bx]);
      if (!best || k < best.k - 0.5) best = { c, k, tx, ty, anc, bx, fs, hub, label }; if (k === 0) return best; }
    return best;
  };
  for (const c of order) { const b = pick(c, false); boxes.push(b.bx); lab.push(b); }
  // 第二遍：还压着别人的站名，拿掉自己再细挪（±3 / ±6 像素）找空位
  for (let pass = 0; pass < 2; pass++) for (let i = 0; i < lab.length; i++) {
    const bi = boxes.indexOf(lab[i].bx); boxes.splice(bi, 1);
    if (cost([lab[i].bx]) > 0) lab[i] = pick(lab[i].c, true);
    boxes.push(lab[i].bx);
  }
  for (const b of lab) s += `<text class="st" data-code="${b.c}" x="${b.tx.toFixed(1)}" y="${b.ty.toFixed(1)}" text-anchor="${b.anc}" font-size="${b.fs}" font-weight="${b.c === here || b.hub ? 800 : 600}" fill="#1B2530" paint-order="stroke" stroke="#fff" stroke-width="3" stroke-linejoin="round">${b.label}</text>`;
  s += sa;
  s += `</svg>`;
  return s;
}
