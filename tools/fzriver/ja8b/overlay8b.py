"""Final 8B overlays -> /workspace/fzriver/shots8b/overlay/. 8B = yellow shore / orange loop / green bridges;
8A (built, main 140d580) = cyan water edge / white loop / red caps. Run with /workspace/.geovenv/bin/python."""
import json, math, numpy as np
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
from skimage import measure
from gridcrop import crop, FONT
from geo8b import *
OUT = Path('/workspace/fzriver/shots8b/overlay'); OUT.mkdir(parents=True, exist_ok=True)
D = json.load(open(Path(__file__).parent / 'trace8b.json'))
A8 = json.load(open('/workspace/fzriver/8b/a8a_lines.json'))
E = json.load(open('/workspace/fzriver/8b/e_mask.json'))
WA = np.array([[c == 'W' for c in r] for r in E['rows']]).astype(float)
A8_EDGE = [[(E['x0'] + j - 1, E['z1'] - (i - 1)) for i, j in c] for c in measure.find_contours(np.pad(WA, 1), 0.5) if len(c) > 8]
F = D['features']
YEL, ORA, GRN, CYA, WHT, RED, MAG = (255, 225, 0), (255, 140, 0), (60, 255, 60), (0, 220, 255), (255, 255, 255), (255, 40, 40), (255, 60, 230)
def fnt(s): return ImageFont.truetype(FONT, s)
def dashed(d, pts, fill, w, on=10, off=6):
    for a, b in zip(pts, pts[1:]):
        L = math.dist(a, b); n = max(1, int(L // (on + off)) + 1)
        for k in range(n):
            t0, t1 = k * (on + off) / L, min(1, (k * (on + off) + on) / L)
            if t0 >= 1: break
            d.line([(a[0] + (b[0] - a[0]) * t0, a[1] + (b[1] - a[1]) * t0), (a[0] + (b[0] - a[0]) * t1, a[1] + (b[1] - a[1]) * t1)], fill=fill, width=w)
def label(d, xy, text, fs, fill=WHT, anchor='la'):
    d.text(xy, text, font=fnt(fs), fill=fill, stroke_width=max(2, fs // 7), stroke_fill=(0, 0, 0), anchor=anchor)
def render(name, x0, z0, x1, z1, sc, title, labels, lw=2, fs=15, extra=None, leg_pos='br'):
    im, T = crop(x0, z0, x1, z1, sc)
    ov = Image.new('RGBA', im.size, (0, 0, 0, 0)); do = ImageDraw.Draw(ov)
    for p in D['water_8b']: do.polygon([T(*q) for q in p['outer_game']], fill=(255, 225, 0, 38))
    im = Image.alpha_composite(im.convert('RGBA'), ov).convert('RGB'); d = ImageDraw.Draw(im)
    for c in A8_EDGE: d.line([T(*q) for q in c], fill=CYA, width=lw)                      # 8A built water edge
    L8 = A8['loop']; dashed(d, [T(*q) for q in L8 + [L8[0]]], WHT, max(1, lw - 1), 7, 5)   # 8A loop
    for c in A8['caps']: d.line([T(*c[0]), T(*c[1])], fill=RED, width=lw + 1)              # 8A caps
    for p in D['water_8b']:
        d.line([T(*q) for q in p['outer_game']], fill=YEL, width=lw)
        for h in p['holes_game']: d.line([T(*q) for q in h], fill=MAG, width=lw)
    s = D['seams']; dashed(d, [T(s['west']['x'], -100), T(s['west']['x'], -25)], RED, lw, 5, 4)
    dashed(d, [T(1030, s['north']['z']), T(1112, s['north']['z'])], RED, lw, 5, 4)
    for seg in ('west', 'north'): d.line([T(*q) for q in D['lake_loop'][seg]['game']], fill=ORA, width=lw + 1)
    for k, f in F.items():
        if f['kind'] == 'footbridge': d.line([T(*q) for q in f['game']], fill=GRN, width=lw + 2)
    c = F['chaxiang_bridge']; (za, zb), (xa, xb) = c['deck_z'], c['water_span_x']
    d.polygon([T(xa - 3, za), T(xb + 3, za), T(xb + 3, zb), T(xa - 3, zb)], outline=MAG, width=lw)
    pv = F['pavilion']; (cx, cz), (sx, sz) = pv['centre'], pv['size']
    d.rectangle([T(cx - sx / 2, cz + sz / 2), T(cx + sx / 2, cz - sz / 2)], outline=MAG, width=lw)
    fr = F['ferris']; (fx, fz) = fr['base_centre']; r = fr['plaza_r']
    a, b = T(fx - r, fz + r), T(fx + r, fz - r); d.ellipse([a, b], outline=MAG, width=lw)
    th = math.radians(90 - fr['plane_bearing_deg']); hw = 14.0                       # wheel ~110 m real dia -> 1:4 plan trace 27.5 m
    dashed(d, [T(fx - hw * math.cos(th), fz - hw * math.sin(th)), T(fx + hw * math.cos(th), fz + hw * math.sin(th))], MAG, lw + 1, 6, 3)
    p1 = F['pier1']; (px_, pz_), pr = p1['centre'], p1['r']
    d.ellipse([T(px_ - pr, pz_ + pr), T(px_ + pr, pz_ - pr)], outline=GRN, width=max(1, lw - 1))
    for txt, (gx, gz), col in labels:
        p = T(gx, gz); label(d, p, txt, fs, col)
    if extra: extra(d, T)
    # scale bar (bottom-left): game m and real m
    W_, H_ = im.size; pxg = abs(T(x0 + 1, z0)[0] - T(x0, z0)[0])
    for n in (5, 10, 20, 25, 50, 100):
        if n * pxg > W_ * 0.14: break
    bx, by = 16, H_ - 22; st = f'{n} 游戏 m = {n * 4} m 实地 (1:4)'
    d.rectangle([bx - 6, by - 34, bx + max(n * pxg, d.textlength(st, font=fnt(14))) + 8, by + 8], fill=(0, 0, 0))
    for k in range(4):
        d.rectangle([bx + k * n * pxg / 4, by - 6, bx + (k + 1) * n * pxg / 4, by + 2], fill=WHT if k % 2 == 0 else (90, 90, 90))
    label(d, (bx, by - 30), st, 14)
    # north arrow + title + legend
    d.polygon([(W_ - 30, 12), (W_ - 38, 36), (W_ - 22, 36)], fill=WHT, outline=(0, 0, 0)); label(d, (W_ - 30, 38), 'N', 14, anchor='ma')
    tw = d.textlength(title, font=fnt(17)); d.rectangle([0, 0, tw + 16, 28], fill=(0, 0, 0)); label(d, (8, 3), title, 17)
    leg = [(YEL, '8B 岸线（新描）'), (ORA, '8B 环湖步道'), (GRN, '8B 步行桥 / 1号码头'), (MAG, '茶香路桥 / 亭 / 摩天轮'),
           (CYA, '8A 已建水边 (140d580)'), (WHT, '8A 环湖步道（虚线）'), (RED, '8A 封口 / 8B 接缝（虚线）')]
    lx, ly = W_ - 214, (H_ - 18 * len(leg) - 12) if leg_pos == 'br' else 56
    d.rectangle([lx - 8, ly - 6, W_ - 4, ly + 18 * len(leg) + 4], fill=(0, 0, 0))
    for i, (col, t) in enumerate(leg):
        d.line([(lx, ly + 9 + 18 * i), (lx + 24, ly + 9 + 18 * i)], fill=col, width=4); label(d, (lx + 30, ly + 18 * i), t, 13)
    im.save(OUT / name, quality=90); print(OUT / name, im.size)
render('8b_overview.jpg', 770, -112, 1128, 92, 0.26, '晋安湖 8B 描线总览（北岸 + 西岸 + 西岛 + 茶香路桥 + 摩天轮）— 黄=8B 青=8A',
       [('茶香路桥', (780, -1), MAG), ('西岛(实为长洲西端半岛)', (812, -50), WHT), ('亭', (821, -36), MAG), ('FB-N', (848, -12), GRN),
        ('FB-S', (862, -70), GRN), ('FB-W', (788, -28), GRN), ('看台', (884, -14), WHT), ('西接缝 x=956', (958, -105), RED),
        ('北接缝 z=-24.5', (1060, -32), RED), ('摩天轮(剪影)', (990, 8), MAG), ('1号码头', (1050, 36), GRN), ('FB-NB', (1060, 80), GRN),
        ('涵洞封口', (1080, 90), WHT), ('8A 范围', (1000, -60), CYA)], lw=2, fs=14)
render('8b_island.jpg', 790, -94, 875, -12, 0.78, '西岛/长洲西端 特写：岸线、3 座步行桥、亭（岛心小塘填为陆地）',
       [('FB-W 10.4×1.6', (806, -21), GRN), ('FB-N 9.5×1.4', (847, -16), GRN), ('FB-S 9.3×1.8', (860, -90), GRN), ('亭 ~4×4', (818, -38), MAG),
        ('岛心小塘→陆地', (821, -63), WHT), ('与长洲陆连（无水口）', (826, -64), WHT), ('环湖步道', (791, -60), ORA), ('茶香路桥 ↑', (793, -15), MAG)], lw=3, fs=16)
render('8b_chaxiang.jpg', 778, -40, 832, 6, 1.15, '茶香路桥 特写：桥面 z -17.5..-8.5，水面跨 x 796–806.5，轴线≈东西 (+1.2°)',
       [('茶香路桥', (782, -6), MAG), ('化工河短接头(封口 z=-3)', (779, 4), WHT), ('FB-W', (812, -33), GRN), ('西汊', (807, -38), YEL), ('环湖步道', (788, -38), ORA)], lw=3, fs=17)
render('8b_join_west.jpg', 912, -100, 978, -14, 0.82, '西接缝：8B 接 8A（x=956）；8A 西角 x922–956 按实岸重建',
       [('8A 环湖步道顶点12', (960, -27), WHT), ('8A 顶点0', (930, -95), WHT), ('8A 水面误占陆地（长洲尖/北岸/南岸）', (914, -18), CYA),
        ('长洲（连续陆地）', (925, -70), WHT)], lw=3, fs=15, leg_pos='tr')
render('8b_join_north.jpg', 1018, -42, 1122, 4, 0.7, '北接缝：8B 接 8A（z=-24.5，东/西各 6 m 渐变）',
       [('8A 顶点22 →', (1022, -21), WHT), ('← 8A 顶点29', (1108, -21), WHT), ('8A 东岸比实岸多 1–3 m 水（z<-25，属 8A，可不改）', (1040, -33), CYA), ('摩天轮广场', (1020, -2), MAG)], lw=3, fs=15, leg_pos='tr')
render('8b_north_ferris.jpg', 996, -36, 1118, 92, 0.42, '北湾 + 摩天轮 + 1号码头 + 出水口拱桥 FB-NB',
       [('摩天轮(1-draw 剪影, 不点灯)', (998, -30), MAG), ('1号码头(花瓣形环状浮码头)', (1040, 40), GRN), ('FB-NB 19.7 m', (1056, 78), GRN),
        ('化工路涵洞封口 z=84', (1060, 90), WHT), ('环湖步道', (1100, 30), ORA)], lw=2, fs=15)
render('8b_seam_w_zoom.jpg', 936, -90, 966, -30, 1.5, '西接缝放大自查：x=946→956 渐变到 8A 水边（北汊/长洲/南汊）', [('渐变段', (947, -33), RED)], lw=3, fs=15, leg_pos='tr')
render('8b_seam_n_zoom.jpg', 1036, -30, 1112, -12, 1.1, '北接缝放大自查：z=-24.5→-18.5 渐变', [], lw=3, fs=15, leg_pos='tr')
