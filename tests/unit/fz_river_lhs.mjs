// 罗汉山 B 出口（1 号线）→ 琴亭湖南岸东段出口亭（亭口朝湖）（e 网 3B 湖岸步道上）：数据 / 亭位 / 亭口 / 离湖岸 / 不挡房树灯 / 已建出口不动
import * as R from '../../js/data/fz-river.js';
import { FZ_EXITS, FZ_EXIT_TABLE } from '../../js/data/fz-exits.js';
import { FZ_STATIONS, FZ_LINES } from '../../js/data/fz-lines.js';
import fs from 'node:fs';
const fails = [];
function ok(n, v, info) { console.log(`${v ? 'PASS' : 'FAIL'} ${n}${!v && info !== undefined ? ' ' + JSON.stringify(info) : ''}`); if (!v) fails.push(n); }
const X = FZ_EXITS.fzlhs;
ok('fzlhs on line 1 between 秀山 and 福州火车站', (() => { const s = FZ_LINES[1].stations, i = s.indexOf('fzlhs'); return i > 0 && s[i - 1] === 'fzxs' && s[i + 1] === 'fzfz'; })() && FZ_STATIONS.fzlhs.zh === '罗汉山');
ok('exit B → 厦坊路 / 琴亭湖公园, attr fzriver, verified:false', X && X.n === 'B' && X.line === 1 && X.road === '厦坊路' && X.attr === 'fzriver' && X.verified === false && X.to[0] === '琴亭湖公园' && X.toEn[0] === 'Qinting Lake Park', X);
ok('exit table rows A1 / A3 / B / C1 / C2 (官网 2023-02), B mentions 琴亭湖', (FZ_EXIT_TABLE.fzlhs || []).map(r => r[0]).join() === 'A1,A3,B,C1,C2' && FZ_EXIT_TABLE.fzlhs[2][1].includes('琴亭湖'), FZ_EXIT_TABLE.fzlhs);
ok('kiosk → net e', R.netOfKiosk('fzlhs') === 'e');
R.useNet('e');
const K = R.KIOSKS.fzlhs, L = R.FZR.b3.lake, ring = []; for (let i = 0; i < L.ring.length; i += 2) ring.push([L.ring[i], L.ring[i + 1]]);
ok('kiosk exists, exit B, no pier', K && K.n === 'B' && K.pier === null, K);
const dSeg = (px, pz, [ax, az], [bx, bz]) => { const vx = bx - ax, vz = bz - az, t = Math.max(0, Math.min(1, ((px - ax) * vx + (pz - az) * vz) / (vx * vx + vz * vz))); return Math.hypot(px - ax - vx * t, pz - az - vz * t); };
const dLake = (x, z) => Math.min(...ring.map((p, i) => dSeg(x, z, p, ring[(i + 1) % ring.length])));
ok('kiosk on the south shore of 琴亭湖, east part, mouth (+z) facing the lake 3–9 m away', K && K.x > L.c[0] + 80 && K.z < L.c[1] && dLake(K.x, K.z) > 3 && dLake(K.x, K.z) < 9 && R.isWater(K.x, K.z + 9) && !R.isWater(K.x, K.z + 3), { K, d: K && dLake(K.x, K.z) });
ok('kiosk footprint (±2.9, -6.8..0.7) + mouth (+z 3 m) on flat dry land', [[-2.9, -6.8], [2.9, -6.8], [-2.9, 0.7], [2.9, 0.7], [0, -3], [0, 1.5], [0, 3], [-1.5, 2], [1.5, 2]].every(([dx, dz]) => R.isLand(K.x + dx, K.z + dz) && !R.isWater(K.x + dx, K.z + dz)));
// 房子是转过的长方形（t = 长边方向，f = 朝向）：亭子框外扩 2 m 里按 0.5 m 网格取点，落进任何一栋就算挡
const inHouse = h => { for (let x = K.x - 4.9; x <= K.x + 4.9; x += 0.5) for (let z = K.z - 8.8; z <= K.z + 5; z += 0.5) { const dx = x - h.x, dz = z - h.z, u = dx * h.t[0] + dz * h.t[1], v = dx * h.f[0] + dz * h.f[1]; if (Math.abs(u) < h.w / 2 && Math.abs(v) < h.d / 2) return true; } return false; };
ok('no tree / house / lamp / bench in the kiosk box or its +z mouth', !R.FZR.trees.some(t => t[5] !== 'gone' && Math.abs(t[0] - K.x) < 5 && t[1] > K.z - 8 && t[1] < K.z + 5) && !R.FZR.houses.some(h => !h.gone && inHouse(h)) && !R.FZR.b3.lamps.some(l => [[l[0], l[1]], [l[4], l[5]]].some(([x, z]) => Math.abs(x - K.x) < 4 && z > K.z - 8 && z < K.z + 4)));
ok('other kiosks unchanged (斗门 C / 东门 C / 光明港 D / 鳌峰洲 A)', JSON.stringify(['fzdm', 'fzdmn', 'fzgmg', 'fzafz'].map(c => R.KIOSKS[c])) === JSON.stringify([{ code: 'fzdm', n: 'C', x: 360.34, z: 332.55, pier: 'wq' }, { code: 'fzdmn', n: 'C', x: 475.03, z: 11.68, pier: 'dmn' }, { code: 'fzgmg', n: 'D', x: 1094.04, z: -747.95, pier: 'gmg' }, { code: 'fzafz', n: 'A', x: 1066.13, z: -751.66, pier: 'gmg' }]));
ok('walk only: routes B + D unchanged, no new piers', Object.keys(R.ROUTES).join() === 'B,D' && R.PIERS.length === 7);
const T = R.FZR.b3.ting, S = R.FZR.b3.signs.find(s => s.id === 'qth');
ok('琴亭 / 琴亭湖 sign reachable distances (straight ≤ 160 m)', Math.hypot(T.x - K.x, T.z - K.z) < 160 && Math.hypot(S.x - K.x, S.z - K.z) < 160, [Math.hypot(T.x - K.x, T.z - K.z), Math.hypot(S.x - K.x, S.z - K.z)]);
const fsrc = fs.readFileSync(new URL('../../js/world/fzRiver.js', import.meta.url), 'utf8');
ok('kiosk sign names 罗汉山', /fzlhs: '罗汉山'/.test(fsrc));
console.log(fails.length ? `FAIL ${fails.length}` : 'ALL PASS');
process.exit(fails.length ? 1 : 0);
