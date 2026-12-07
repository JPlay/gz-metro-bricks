/*
 * 无缝出口：在地面上挖楼梯井洞口（Kit.punch）。
 *   clipGeo：把落在洞口矩形（局部 x0..x1 × z0..z1）里、且整体在 y0..y1 地面带里的三角形切掉（跨边的三角形按边切开，属性线性插值），
 *   洞外的部分原样保留；碰撞方块按矩形减法拆成几块；自定义碰撞网格（福州内河 fzrLand）同样切三角形。
 * 纯数值，Node 单测直接跑（tests/unit/seamless_exits.mjs）。
 */
const STR = { p: 3, n: 3, c: 4, u: 2, b: 1 };
/** src = { p, n?, c?, u?, b?, i }（Geo 同构）；holes = [{ r:[x0,x1,z0,z1], y0, y1 }]；返回同构的新对象（不改 src） */
export function clipGeo(src, holes) {
  const keys = Object.keys(STR).filter(k => src[k] && src[k].length);
  const out = { i: [] }; for (const k of keys) out[k] = [];
  const nv = src.p.length / 3, map = new Int32Array(nv).fill(-1);
  const copyV = v => { let w = map[v]; if (w >= 0) return w; w = out.p.length / 3; map[v] = w; for (const k of keys) { const s = STR[k]; for (let j = 0; j < s; j++) out[k].push(src[k][v * s + j]); } return w; };
  const vtx = v => { const o = {}; for (const k of keys) { const s = STR[k]; o[k] = src[k].slice(v * s, v * s + s); } return o; };
  const lerpV = (a, b, t) => { const o = {}; for (const k of keys) o[k] = k === 'b' ? a[k].slice() : a[k].map((x, j) => x + (b[k][j] - x) * t); return o; };
  const pushV = o => { const w = out.p.length / 3; for (const k of keys) for (const x of o[k]) out[k].push(x); return w; };
  /** 半平面切多边形：d(v) > 0 的一侧 = out[0]，其余 out[1] */
  const split = (poly, d) => {
    const A = [], Bq = [];
    for (let j = 0; j < poly.length; j++) {
      const a = poly[j], b = poly[(j + 1) % poly.length], da = d(a), db = d(b);
      if (da > 0) A.push(a); else Bq.push(a);
      if ((da > 0) !== (db > 0) && da !== db) { const t = da / (da - db), m = lerpV(a, b, t); A.push(m); Bq.push(m); }
    }
    return [A, Bq];
  };
  const area2 = poly => { let s = 0; for (let j = 1; j + 1 < poly.length; j++) { const a = poly[0].p, b = poly[j].p, c = poly[j + 1].p; const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2]; s += Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx); } return s; };
  const emit = poly => { if (poly.length < 3 || area2(poly) < 1e-7) return; const ids = poly.map(pushV); for (let j = 1; j + 1 < ids.length; j++) out.i.push(ids[0], ids[j], ids[j + 1]); };
  const P = src.p, I = src.i;
  for (let t = 0; t < I.length; t += 3) {
    const tri = [I[t], I[t + 1], I[t + 2]];
    let hit = null;
    const xs = tri.map(v => P[v * 3]), ys = tri.map(v => P[v * 3 + 1]), zs = tri.map(v => P[v * 3 + 2]);
    const bx0 = Math.min(...xs), bx1 = Math.max(...xs), by0 = Math.min(...ys), by1 = Math.max(...ys), bz0 = Math.min(...zs), bz1 = Math.max(...zs);
    const yIn = (h, lo, hi) => h.cut ? hi > h.y0 + 1e-6 && lo < h.y1 - 1e-6 : lo >= h.y0 && hi <= h.y1;
    for (const h of holes) { const [x0, x1, z0, z1] = h.r; if (bx1 > x0 + 1e-6 && bx0 < x1 - 1e-6 && bz1 > z0 + 1e-6 && bz0 < z1 - 1e-6 && yIn(h, by0, by1)) { hit = h; break; } }
    if (!hit) { for (const v of tri) out.i.push(copyV(v)); continue; }
    // 多个洞：逐个洞切（切下来的洞外碎块再拿去和别的洞比）
    let pieces = [tri.map(vtx)];
    for (const h of holes) {
      const [x0, x1, z0, z1] = h.r, next = [];
      for (const poly of pieces) {
        const px = poly.map(o => o.p[0]), pz = poly.map(o => o.p[2]), py = poly.map(o => o.p[1]);
        if (!(Math.max(...px) > x0 + 1e-6 && Math.min(...px) < x1 - 1e-6 && Math.max(...pz) > z0 + 1e-6 && Math.min(...pz) < z1 - 1e-6 && yIn(h, Math.min(...py), Math.max(...py)))) { next.push(poly); continue; }
        let rest = poly;
        const planes = [o => x0 - o.p[0], o => o.p[0] - x1, o => z0 - o.p[2], o => o.p[2] - z1];
        if (h.cut) planes.push(o => h.y0 - o.p[1], o => o.p[1] - h.y1);   // cut：真三维方块（地下通道占的体积），上下也切
        for (const d of planes) {
          const [outP, inP] = split(rest, d); if (outP.length >= 3) next.push(outP); rest = inP; if (rest.length < 3) break;
        }
      }
      pieces = next;
    }
    for (const poly of pieces) emit(poly);
  }
  return out;
}
/** 轴对齐方块减去洞口矩形：返回剩下的方块 [x0,x1,y0,y1,z0,z1]（洞不碰到 / y 不在地面带里 → 原样） */
export function splitBox(b, holes) {
  let boxes = [b];
  for (const h of holes) {
    const [x0, x1, z0, z1] = h.r, next = [];
    for (let q of boxes) {
      const yHit = h.cut ? q[3] > h.y0 + 1e-6 && q[2] < h.y1 - 1e-6 : q[2] >= h.y0 - 1e-6 && q[3] <= h.y1 + 1e-6;
      if (!(q[1] > x0 + 1e-6 && q[0] < x1 - 1e-6 && q[5] > z0 + 1e-6 && q[4] < z1 - 1e-6 && yHit)) { next.push(q); continue; }
      if (h.cut) {   // 上下伸出方块的部分原样留下，中间那段再做 x / z 减法
        if (q[2] < h.y0) next.push([q[0], q[1], q[2], h.y0, q[4], q[5]]);
        if (q[3] > h.y1) next.push([q[0], q[1], h.y1, q[3], q[4], q[5]]);
        q = [q[0], q[1], Math.max(q[2], h.y0), Math.min(q[3], h.y1), q[4], q[5]];
      }
      const hx0 = Math.max(x0, q[0]), hx1 = Math.min(x1, q[1]), hz0 = Math.max(z0, q[4]), hz1 = Math.min(z1, q[5]);
      if (hz0 > q[4]) next.push([q[0], q[1], q[2], q[3], q[4], hz0]);
      if (hz1 < q[5]) next.push([q[0], q[1], q[2], q[3], hz1, q[5]]);
      if (hx0 > q[0]) next.push([q[0], hx0, q[2], q[3], hz0, hz1]);
      if (hx1 < q[1]) next.push([hx1, q[1], q[2], q[3], hz0, hz1]);
    }
    boxes = next;
  }
  return boxes.filter(q => q[1] - q[0] > 1e-4 && q[5] - q[4] > 1e-4);
}
/** 合并几份 Geo 同构数据（mouth 子集跨组合并成每桶一个网格） */
export function mergeInto(dst, src) {
  const base = dst.p.length / 3;
  for (const k of ['p', 'n', 'c', 'u']) for (const x of src[k]) dst[k].push(x);
  if (src.b) { dst.b = dst.b || []; for (const x of src.b) dst.b.push(x); }
  for (const x of src.i) dst.i.push(x + base);
  return dst;
}
