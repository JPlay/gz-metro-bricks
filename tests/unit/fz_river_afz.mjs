// 鳌峰洲 A 出口（4 号线）→ 光明港南岸出口亭（e 网，前横南路桥南头东边）→ 光明港码头：数据 / 亭位 / 洞口 / 到码头距离 / 不挡房树 / 已建出口不动
import * as R from '../../js/data/fz-river.js';
import { FZ_EXITS, FZ_EXIT_TABLE } from '../../js/data/fz-exits.js';
import { FZ_STATIONS, FZ_LINES } from '../../js/data/fz-lines.js';
import fs from 'node:fs';
const fails = [];
function ok(n, v, info) { console.log(`${v ? 'PASS' : 'FAIL'} ${n}${!v && info !== undefined ? ' ' + JSON.stringify(info) : ''}`); if (!v) fails.push(n); }
const X = FZ_EXITS.fzafz;
ok('fzafz on line 4 between 光明港 and 花海公园', (() => { const s = FZ_LINES[4].stations, i = s.indexOf('fzafz'); return i > 0 && s[i - 1] === 'fzgmg' && s[i + 1] === 'fzhhgy'; })() && FZ_STATIONS.fzafz.zh === '鳌峰洲');
ok('exit A → 前横南路 / 光明港 / 光明港码头, attr fzriver, verified:false', X && X.n === 'A' && X.line === 4 && X.road === '前横南路' && X.attr === 'fzriver' && X.verified === false && X.to.join() === '光明港,光明港码头' && X.toEn.join() === 'Guangminggang River,Guangminggang Pier', X);
ok('exit table rows A / B / C1 / D (官网 2024-02)', (FZ_EXIT_TABLE.fzafz || []).map(r => r[0]).join() === 'A,B,C1,D' && FZ_EXIT_TABLE.fzafz[0][1].includes('光明港码头'), FZ_EXIT_TABLE.fzafz);
ok('kiosk → net e', R.netOfKiosk('fzafz') === 'e');
R.useNet('e');
const K = R.KIOSKS.fzafz, P = R.PIER.gmg, KG = R.KIOSKS.fzgmg, B3 = R.BRIDGES.find(b => b.id === 'gm3');
ok('kiosk exists, pier gmg, exit A', K && K.n === 'A' && K.pier === 'gmg', K);
ok('kiosk on the south bank, east of 前横南路 (gm3) road stub, west of 光明港 D kiosk', K && K.z < P.z - 10 && K.x > B3.x + B3.w / 2 + 5 && K.x < KG.x - 15, { K, gm3: [B3.x, B3.w], KG });
ok('kiosk → 光明港码头 straight ≤ 40 m (path cap 120 m)', Math.hypot(K.x - P.x, K.z - P.z) <= 40, Math.hypot(K.x - P.x, K.z - P.z));
ok('kiosk mouth (+z, 3 m) on flat dry land, not water', [[0, 1.5], [0, 3], [-1.5, 2], [1.5, 2]].every(([dx, dz]) => R.isLand(K.x + dx, K.z + dz) && !R.isWater(K.x + dx, K.z + dz)));
ok('no tree / house within the kiosk box or its +z mouth', !R.FZR.trees.some(t => Math.abs(t[0] - K.x) < 6 && t[1] > K.z - 8 && t[1] < K.z + 6) && !R.FZR.houses.some(h => !h.gone && Math.abs(h.x - K.x) < 6 + h.w / 2 && Math.abs(h.z - K.z) < 8 + h.d / 2));
ok('1B kiosks unchanged (斗门 C / 东门 C / 光明港 D)', JSON.stringify(['fzdm', 'fzdmn', 'fzgmg'].map(c => R.KIOSKS[c])) === JSON.stringify([{ code: 'fzdm', n: 'C', x: 360.34, z: 332.55, pier: 'wq' }, { code: 'fzdmn', n: 'C', x: 475.03, z: 11.68, pier: 'dmn' }, { code: 'fzgmg', n: 'D', x: 1094.04, z: -747.95, pier: 'gmg' }]));
ok('walk only: routes B + D unchanged, no new piers', Object.keys(R.ROUTES).join() === 'B,D' && R.PIERS.length === 7);
const fsrc = fs.readFileSync(new URL('../../js/world/fzRiver.js', import.meta.url), 'utf8');
ok('kiosk sign names 鳌峰洲', /fzafz: '鳌峰洲'/.test(fsrc));
console.log(fails.length ? `FAIL ${fails.length}` : 'ALL PASS');
process.exit(fails.length ? 1 : 0);
