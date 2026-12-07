// 无缝出口：地面挖洞（clipHole）纯数值 + 出口通道布局数据（福州 / 厦门所有出口不和站台楼梯井、彼此打架）
import { clipGeo, splitBox } from '../../js/world/clipHole.js';
import { FZ_EXITS } from '../../js/data/fz-exits.js';
import { XM_PLAIN_EXITS } from '../../js/data/xm-exits.js';
import { NIGHT } from '../../js/game/night.js';
import { readFileSync } from 'node:fs';
const fails = [];
function ok(n, v, info) { console.log(`${v ? 'PASS' : 'FAIL'} ${n}${!v && info !== undefined ? ' ' + JSON.stringify(info) : ''}`); if (!v) fails.push(n); }
// ---- clipGeo：10×10 地面一块（两个三角形）挖掉中间 2×4 的洞
const quad = (x0, x1, z0, z1, y = 0) => ({ p: [x0, y, z0, x1, y, z0, x1, y, z1, x0, y, z1], n: [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], c: [1, 0, 0, 1, 0, 1, 0, 1, 0, 0, 1, 1, 1, 1, 1, 1], u: [0, 0, 1, 0, 1, 1, 0, 1], i: [0, 2, 1, 0, 3, 2] });
const area = g => { let s = 0; for (let t = 0; t < g.i.length; t += 3) { const [a, b, c] = [g.i[t], g.i[t + 1], g.i[t + 2]].map(v => [g.p[v * 3], g.p[v * 3 + 2]]); s += Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / 2; } return s; };
const H = [{ r: [-1, 1, -2, 2], y0: -1, y1: 0.45 }];
const g = clipGeo(quad(-5, 5, -5, 5), H);
ok('clip: area = 100 − 8', Math.abs(area(g) - 92) < 1e-6, area(g));
let inside = false; for (let t = 0; t < g.i.length; t += 3) { const v = [g.i[t], g.i[t + 1], g.i[t + 2]]; const cx = v.reduce((s, k) => s + g.p[k * 3], 0) / 3, cz = v.reduce((s, k) => s + g.p[k * 3 + 2], 0) / 3; if (Math.abs(cx) < 1 && Math.abs(cz) < 2) inside = true; }
ok('clip: no triangle centroid inside the hole', !inside);
ok('clip: attributes kept in step', g.n.length === g.p.length && g.c.length / 4 === g.p.length / 3 && g.u.length / 2 === g.p.length / 3);
ok('clip: normals stay up', g.n.every((v, k) => k % 3 === 1 ? Math.abs(v - 1) < 1e-9 : Math.abs(v) < 1e-9));
const hi = clipGeo(quad(-5, 5, -5, 5, 3), H);
ok('clip: geometry above the ground band (canopy / roof) untouched', area(hi) === 100 && hi.i.length === 6);
const far = clipGeo(quad(10, 12, 10, 12), H);
ok('clip: geometry away from the hole untouched', far.i.length === 6 && area(far) === 4);
const wall = { p: [-3, -1, 0, 3, -1, 0, 3, 2, 0, -3, 2, 0], n: [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], i: [0, 1, 2, 0, 2, 3] };
ok('clip: vertical walls crossing the band are not punched', clipGeo(wall, H).i.length === 6);
// ---- splitBox：地面碰撞板挖洞
const bx = splitBox([-5, 5, -0.2, 0, -5, 5], H);
const bArea = bx.reduce((s, q) => s + (q[1] - q[0]) * (q[5] - q[4]), 0);
ok('splitBox: 4 pieces, area 92, none overlaps the hole', bx.length === 4 && Math.abs(bArea - 92) < 1e-9 && bx.every(q => q[1] <= -1 + 1e-9 || q[0] >= 1 - 1e-9 || q[5] <= -2 + 1e-9 || q[4] >= 2 - 1e-9), bx);
ok('splitBox: tall boxes (walls) not split', splitBox([-5, 5, -0.2, 3, -5, 5], H).length === 1);
// ---- carve（地下通道体积）：一面从 0 伸到 −3.4 的岸墙穿过通道 → 通道里的那段（y < −0.36）切掉，上面一截和通道外的原样
const CUT = [{ r: [-2.3, 2.3, -12, -1], y0: -30, y1: -0.36, cut: true }];
const wallZ = { p: [-6, 0, -5, 6, 0, -5, 6, -3.4, -5, -6, -3.4, -5], n: [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], i: [0, 2, 1, 0, 3, 2] };
const wc = clipGeo(wallZ, CUT);
const wArea = g => { let s = 0; for (let t = 0; t < g.i.length; t += 3) { const [a, b, c] = [g.i[t], g.i[t + 1], g.i[t + 2]].map(v => [g.p[v * 3], g.p[v * 3 + 1]]); s += Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / 2; } return s; };
ok('carve: wall area minus 4.6 × 3.04 inside the lane volume', Math.abs(wArea(wc) - (12 * 3.4 - 4.6 * 3.04)) < 1e-6, wArea(wc));
let wIn = false; for (let t = 0; t < wc.i.length; t += 3) { const v = [wc.i[t], wc.i[t + 1], wc.i[t + 2]]; const cx = v.reduce((s, k) => s + wc.p[k * 3], 0) / 3, cy = v.reduce((s, k) => s + wc.p[k * 3 + 1], 0) / 3; if (Math.abs(cx) < 2.3 && cy < -0.36) wIn = true; }
ok('carve: nothing left inside the lane volume', !wIn);
ok('carve: ground surface (y 0) untouched', clipGeo(quad(-5, 5, -10, -2, 0), CUT).i.length === 6);
const cb = splitBox([-6, 6, -3.4, 0.5, -5.2, -4.8], CUT);
ok('carve splitBox: top slab kept full length, lane part removed below −0.36', cb.some(q => q[2] === -0.36 && q[3] === 0.5 && q[0] === -6 && q[1] === 6) && cb.every(q => !(q[0] < 2.3 - 1e-9 && q[1] > -2.3 + 1e-9 && q[2] < -0.36 - 1e-9)), cb);
// ---- 出口通道布局：楼梯顶 ZT=4.3 在站厅北墙外，通道 x±(1.95+0.3)；站台上行楼梯井 x −20…−9.1
const HW = 1.95, WT = 0.3, SW = [-20, -9.1];
const lanesOf = e => [e, ...(e.more || [])].filter(x => x && x.attr !== 'rail');
for (const [code, e] of Object.entries(FZ_EXITS)) {
  const L = lanesOf(e).map(x => x.x).sort((a, b) => a - b);
  ok(`fz ${code}: lanes clear of platform stairwell`, L.every(x => x - HW - WT > SW[1] + 0.3 || x + HW + WT < SW[0]), L);
  ok(`fz ${code}: lanes don't overlap`, L.every((x, k) => k === 0 || x - L[k - 1] > 2 * (HW + WT) + 2), L);
}
ok('fz 南门兜 G1 (x 10) + B (x −2)', (() => { const L = lanesOf(FZ_EXITS.fznmd); return L.length === 2 && L.some(x => x.n === 'G1' && x.x === 10) && L.some(x => x.n === 'B' && x.x === -2); })(), lanesOf(FZ_EXITS.fznmd).map(x => [x.n, x.x]));
for (const [code, e] of Object.entries(XM_PLAIN_EXITS)) ok(`xm ${code}: lane clear of platform stairwell`, e.x - HW - WT > SW[1] + 0.3, e.x);
// ---- 夜景 sky 档：亭口玻璃要压暗（克隆材质，不加权，白天 / 街上共用玻璃不动）
ok('NIGHT.tint.glass is a dark blue, darker than daytime glass albedo', Array.isArray(NIGHT.tint.glass) && NIGHT.tint.glass[0] < 0.3 && NIGHT.tint.glass[2] > NIGHT.tint.glass[0]);
ok('NIGHT.glassEnv is reduced so mouth glass does not pick up a bright IBL', NIGHT.glassEnv > 0 && NIGHT.glassEnv < 0.5);
const srcNight = readFileSync(new URL('../../js/world/fzNight.js', import.meta.url), 'utf8');
ok('fzNight mouth path tints glass (alpha < 1 was previously skipped)', srcNight.includes("base === 'glass'") && srcNight.includes('NIGHT.glassEnv'));

console.log(fails.length ? `\n${fails.length} FAIL` : '\nALL PASS');
process.exit(fails.length ? 1 : 0);
