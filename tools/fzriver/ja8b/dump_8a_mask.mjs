// Dump built e-net water/land classification on a 1 m game grid over the 8B area (for overlay + join check).
import * as R from '../../../js/data/fz-river.js';
import fs from 'node:fs';
R.useNet('e');
const [x0, z0, x1, z1] = [770, -130, 1170, 100], st = 1;
const rows = [];
for (let z = z1; z >= z0; z -= st) { let s = ''; for (let x = x0; x <= x1; x += st) s += R.isWater(x, z) ? 'W' : (R.isLand(x, z) ? 'L' : '.'); rows.push(s); }
fs.writeFileSync(process.argv[2], JSON.stringify({ x0, z0, x1, z1, st, rows }));
console.log('ok', rows.length, rows[0].length);
