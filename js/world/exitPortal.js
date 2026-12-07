/*
 * 无缝出口（厦门 + 福州共用）：站厅北墙开口 → 出口通道楼梯一路往 +z 爬到地面 → 出口亭里的楼梯井洞口（不再有封墙 / 白光板 / 传送）。
 *
 * 坐标（车站局部：root 在 N.O，z 不偏）：
 *   出口通道中心 x = e.x，净宽 ±XP.HW；楼梯脚 z = XP.Z0（站厅北墙内皮，y = 站厅地面 -6.5），楼梯顶 z = XP.ZT（y = XP.YT，亭内地面）
 *   出口亭原点（街区局部 0,0 = 亭口中心）在世界 (N.O.x + e.x, XP.KZ)：街区 root（或内河 root + K）对齐到这里
 *   亭里的楼梯井洞口（街区局部）：x ±XP.HW，z XP.HZ0 .. XP.HZ1（HZ1 = 楼梯顶那条边；HZ0 = 亭后墙）
 * 街区 kit 在 finish 时按洞口挖掉地面带（Kit.punch → clipHole.js）；车站这边的通道两侧墙 / 斜顶 / 洞口后沿横梁把剖面全包住。
 */
import { hex } from '../core/geo.js';
import { FoodAtlas } from '../game/food-art.js';
const B = window.BABYLON;
export const XP = {
  HW: 1.95,        // 通道 / 洞口半净宽
  WT: 0.3,         // 通道侧墙厚
  Z0: -7.7,        // 楼梯脚（站厅北墙内皮）
  ZT: 4.3,         // 楼梯顶（亭内地面那条边）
  YC: -6.5,        // 站厅地面
  YT: 0.06,        // 亭内地面面高（楼梯顶和它齐平）
  HZ0: -6.3,       // 洞口后沿（亭局部）
  HZ1: -0.8,       // 洞口前沿 = 楼梯顶（亭局部）
  CH: 3.3,         // 通道净高（沿楼梯面量）
};
XP.KZ = XP.ZT - XP.HZ1;                 // 亭原点的世界 z（车站局部）= 5.1
XP.SLOPE = (XP.YT - XP.YC) / (XP.ZT - XP.Z0);
/** 楼梯面高度（车站局部 z） */
export const stairY = z => XP.YC + (Math.min(XP.ZT, Math.max(XP.Z0, z)) - XP.Z0) * XP.SLOPE;
/** 出口亭原点（世界） */
export const kioskOrigin = (N, e) => ({ x: N.O.x + e.x, z: XP.KZ });
/** 洞口矩形（街区局部，亭原点 ox, oz） */
export const holeRect = (ox = 0, oz = 0) => [ox - XP.HW, ox + XP.HW, oz + XP.HZ0, oz + XP.HZ1];
/** 世界坐标 p 在不在这个出口亭的楼梯井竖直投影里（亭原点 O 世界） */
export const inHole = (O, p, m = 0) => Math.abs(p.x - O.x) < XP.HW + m && p.z - O.z > XP.HZ0 - m && p.z - O.z < XP.HZ1 + m;

/**
 * 出口亭（街区一侧）：玻璃侧墙 + 后墙、金属顶 + 线路色檐口 + 门楣站名牌、亭前玻璃雨棚；中间是敞开的楼梯井（栏杆围着两侧），
 * 楼梯顶在洞口前沿接亭内地面。S = 街区（kit / atlas，atlas.quad 已按 xmStreet 约定翻过角度）；ox, oz = 亭原点（街区局部）
 * o = { lc 线路色, sign 门楣牌 paint, floorG 地面桶, floorCol }
 */
export function buildKiosk(S, ox, oz, o) {
  const k = S.kit, P = k.solid, M = k.metal, G = k.glass, NO = { ao: false }, HW = XP.HW, Y = XP.YT;
  const sl = (g, x0, x1, y0, y1, z0, z1, c, oo = NO) => g.slab(x0 + ox, x1 + ox, y0, y1, z0 + oz, z1 + oz, c, oo);
  const cs = (x0, x1, y0, y1, z0, z1) => k.colSlab(x0 + ox, x1 + ox, y0, y1, z0 + oz, z1 + oz);
  const FG = o.floorG || P, FC = o.floorCol || hex('#B9B5AD'), FRAME = hex('#5C646C'), GL = hex('#D6EEF8');
  // 亭内地面：洞口四周一圈（前面楼梯顶那块平台 + 两侧窄条 + 后墙脚）
  sl(FG, -2.6, 2.6, 0, Y, XP.HZ1, 0.4, FC); cs(-2.6, 2.6, -0.3, Y, XP.HZ1, 0.4);
  for (const s of [-1, 1]) { const a = Math.min(s * HW, s * 2.6), b = Math.max(s * HW, s * 2.6); sl(FG, a, b, 0, Y, -6.4, XP.HZ1, FC); cs(a, b, -0.3, Y, -6.4, XP.HZ1); }
  sl(FG, -HW, HW, 0, Y, -6.4, XP.HZ0, FC);
  // 洞口两侧：玻璃栏板 + 不锈钢扶手（不让人从侧面掉进楼梯井）；洞口前沿的踏步口铺一道黄色警示边
  for (const s of [-1, 1]) { k.rail(s * (HW + 0.04) + ox, XP.HZ0 + oz, s * (HW + 0.04) + ox, XP.HZ1 - 0.05 + oz, Y); }
  sl(P, -HW, HW, Y, Y + 0.004, XP.HZ1 - 0.06, XP.HZ1, hex('#E8B92E'));
  // 玻璃侧墙 / 后墙 + 立柱
  for (const s of [-1, 1]) {
    sl(G, s * 2.5 - 0.02, s * 2.5 + 0.02, Y, 2.9, -6.3, -0.2, GL); cs(s * 2.5 - 0.1, s * 2.5 + 0.1, 0, 3, -6.4, 0.2);
    sl(M, s * 2.5 - 0.08, s * 2.5 + 0.08, 0, 3.1, 0.1, 0.3, FRAME); sl(M, s * 2.5 - 0.08, s * 2.5 + 0.08, 0, 3.1, -6.4, -6.2, FRAME);
    sl(M, s * 2.5 - 0.06, s * 2.5 + 0.06, 0, 3.0, -3.3, -3.18, FRAME);
  }
  sl(G, -2.5, 2.5, Y, 2.9, -6.34, -6.3, GL); cs(-2.6, 2.6, 0, 3, -6.6, -6.3);
  // 顶：金属顶板 + 线路色檐口 + 门楣深色底板；顶板下一道灯带（照楼梯井口）；顶板也挡第三人称镜头（不钻出亭顶）
  sl(M, -2.9, 2.9, 3.0, 3.25, -6.8, 0.7, hex('#6E767E')); cs(-2.9, 2.9, 3.0, 3.25, -6.8, 0.7);
  sl(k.g('band'), -2.92, 2.92, 2.75, 3.0, 0.62, 0.72, hex(o.lc));
  sl(M, -2.7, 2.7, 3.25, 3.86, 0.6, 0.7, hex('#20272E'));
  sl(k.glow, -1.2, 1.2, 2.96, 3.0, -5.6, -1.4, hex('#FFF6E4'));
  // 亭口玻璃雨棚（往外挑 1.6 m，钢框）
  sl(G, -2.8, 2.8, 3.02, 3.06, 0.7, 2.3, hex('#BFDCEB'));
  sl(M, -2.9, 2.9, 2.96, 3.06, 2.25, 2.35, FRAME); for (const s of [-1, 1]) sl(M, s * 2.8 - 0.05, s * 2.8 + 0.05, 2.96, 3.06, 0.7, 2.35, FRAME);
  // 门楣站名牌（朝外）+ 亭里朝楼梯井的一块（上楼的人迎面看到：站名 + 出口号）
  const A = S.atlas, uv = A.draw(5.4, 0.62, o.sign);
  A.quad(ox, 3.55, oz + 0.72, 5.4, 0.62, Math.PI, uv);
  sl(P, -1.86, 1.86, 2.38, 2.84, -0.3, -0.26, hex('#20272E'));
  A.quad(ox, 2.61, oz - 0.31, 3.6, 0.413, 0, A.draw(3.6, 0.413, o.sign));
  for (const s of [-1.5, 1.5]) M.tube([ox + s, 2.84, oz - 0.28], [ox + s, 3.0, oz - 0.28], 0.025, hex('#9AA1A8'), 6);
  k.shade.shadeBlob(ox, oz - 2.8, 3.4, 4.2, 0.07, 0.25);
  k.punch(...holeRect(ox, oz));
  // 地下出口通道占的体积（洞口后沿往车站一侧直到站厅北墙，地面以下）：街区在这里的地下几何 / 碰撞一并挖掉（内河岸墙、驳岸基础等），走楼梯时不会穿模或被挡
  k.carve(ox - XP.HW - XP.WT - 0.05, ox + XP.HW + XP.WT + 0.05, -30, -0.36, oz + (XP.Z0 - XP.KZ) - 0.6, oz + XP.HZ1);
  (S.kioskSigns || (S.kioskSigns = [])).push({ ox, oz, paint: o.sign, key: o.key || null });
}
/** mouth 视图（从地下顺楼梯往上看）用的亭内吊牌：单独一小张贴图，挂在 mouth 节点下（街区整体关掉时也看得到） */
export function mouthSign(scene, parent, ox, oz, paint) {
  const A = new FoodAtlas(scene, 512);
  A.quad(ox, 2.61, oz - 0.31, 3.6, 0.413, Math.PI, A.draw(3.6, 0.413, paint));
  A.quad(ox, 3.55, oz + 0.72, 5.4, 0.62, 0, A.draw(5.4, 0.62, paint));
  const m = A.finish(parent, 'mouthSign'); m.metadata = { mouth: true }; return A;
}
/** mouth 子集测试：亭原点 (ox, oz) 周围半径 r（街区局部，按三角形包围盒中心） */
export const nearTest = (ox, oz, r) => (x0, y0, z0, x1, y1, z1) => { const cx = (x0 + x1) / 2 - ox, cz = (z0 + z1) / 2 - oz; return cx * cx + cz * cz < r * r && y0 > -0.6; };   // 只要地面以上的（岸墙 / 水面这类伸到地下的不进：从地下顺洞口往上本来看不见，也免得穿进站厅顶）

/**
 * 车站一侧的出口通道（XmStation 用）：北墙开口 → 楼梯 → 洞口。k = 车站 kit，e = 出口，th = 主题，lc = 线路色
 */
export function buildLane(st, e, y, signPaint) {
  const k = st.kit, Pv = k.solid, X = e.x, HW = XP.HW, WT = XP.WT, x0 = X - HW, x1 = X + HW, W = hex('#E9E4DA'), CEIL = hex('#F4F2EE'), NO = { ao: false };
  const th = st.th, lc = hex(st.N.LINES[e.line].color);
  // 北墙门洞下的一小段地面（站厅地面到 z -8 为止）
  k.floorWithHoles(x0, x1, -8, XP.Z0, y - 0.3, y, hex(th.floor), [], true, 'floor');
  k.stairs('z', XP.Z0, y, XP.ZT, XP.YT, x0, x1, y, '#D6D1C7', { nosing: '#8E857A', rails: false, flushEnd: true });
  // 两侧墙：从站厅地面一直到地面下 2 cm（洞口段就是楼梯井的井壁，和亭里地面下沿严丝合缝）
  const yTop = -0.02;
  for (const [a, b] of [[x0 - WT, x0], [x1, x1 + WT]]) { Pv.slab(a, b, y, yTop, XP.Z0, XP.ZT + 0.3, W, NO); k.colSlab(a, b, y, yTop, XP.Z0, XP.ZT + 0.3); }
  // 墙裙线路色带（顺楼梯斜着走）+ 扶手
  const len = Math.hypot(XP.ZT - XP.Z0, XP.YT - y), ang = Math.atan2(XP.YT - y, XP.ZT - XP.Z0), zm = (XP.Z0 + XP.ZT) / 2, ym = (y + XP.YT) / 2;
  for (const s of [-1, 1]) {
    const xw = X + s * (HW - 0.01);
    k.g('band').box(xw, ym + 1.25, zm, 0.02, 0.12, len, lc, 0, -ang, 0, 1, NO);
    k.metal.tube([X + s * (HW - 0.08), y + 0.92, XP.Z0], [X + s * (HW - 0.08), XP.YT + 0.92, XP.ZT], 0.035, hex('#B9C0C8'), 8);
  }
  // 斜顶（沿楼梯面 +CH），到地面下 5 cm 变平顶，一直盖到洞口后沿（亭局部 HZ0）
  const zHole = XP.KZ + XP.HZ0, yFlat = -0.05, zFlat = XP.Z0 + (yFlat - XP.CH - y) / XP.SLOPE;
  const sLen = Math.hypot(zFlat - XP.Z0, yFlat - (y + XP.CH)), sz = (XP.Z0 + zFlat) / 2, sy = (y + XP.CH + yFlat) / 2;
  Pv.box(X, sy + 0.15, sz, 2 * (HW + WT), 0.3, sLen, CEIL, 0, -ang, 0, 1, NO);
  k.col(X, sy + 0.15, sz, 2 * (HW + WT), 0.3, sLen, { rx: -ang });
  Pv.slab(x0 - WT, x1 + WT, -0.35, yTop, zFlat - 0.4, zHole, CEIL, NO); k.colSlab(x0 - WT, x1 + WT, -0.35, yTop, zFlat - 0.4, zHole);
  // 洞口后沿横梁：楼梯井那头的剖面（地面带 -0.65..0）
  Pv.slab(x0 - WT, x1 + WT, -0.7, yTop, zHole - 0.3, zHole, W, NO);
  // 斜顶灯带
  for (let z = XP.Z0 + 1.2; z < zFlat - 0.6; z += 2.6) { const yy = stairY(z) + XP.CH - 0.01; k.glow.box(X, yy, z + 0.8, 0.5, 0.04, 1.6, hex('#FFF6E0'), 0, -ang, 0, 1, NO); }
  k.glow.slab(X - 0.25, X + 0.25, -0.09, -0.05, zFlat - 0.3, zHole - 0.4, hex('#FFF6E0'), NO);
  // 北墙门洞上的门楣 + 出口牌（黄底，面向站厅）+ 线路色条
  Pv.slab(x0 - WT, x1 + WT, y + XP.CH, y + 3.5, -8, XP.Z0, W, NO);
  st.atlas.quad(X, y + 2.88, -8.32, 4.2, 0.85, Math.PI, st.atlas.draw(4.2, 0.85, signPaint));
  Pv.slab(X - 2.12, X + 2.12, y + 2.43, y + 3.33, -8.3, -8.26, hex('#1B2530'), NO);
  for (const s of [-1.8, 1.8]) k.metal.tube([X + s, y + 3.3, -8.29], [X + s, y + 3.5, -8.29], 0.03, hex('#9AA1A8'), 6);
  k.g('band').slab(x0 - WT, x1 + WT, y + 3.33, y + 3.47, -8.06, -8.0, lc, NO);
}
