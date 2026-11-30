# 晋安湖 8B — STEP 1 描线（只描线，不建模）

- 底图：与 8A 相同，Esri World Imagery z19 拼图 `/workspace/fzriver/8a/sat_esri_z19.jpg`（+ `.json` 地理参数）。
- 坐标：与 8A 相同（东街口原点，scJ 1:4 以凤坂河南口锚定），见 `geo8b.py`。游戏 1 m = 实地 4 m（平面）。
- 产物：`trace8b.json`（8B 水面多边形 game/wgs84、接缝、8A 西角差异、桥/亭/码头/摩天轮、环湖步道拼接、自检结果）。
- 叠图：`/workspace/fzriver/shots8b/overlay/*.jpg`（黄=8B 岸线，橙=8B 环湖步道，绿=步行桥，品红=茶香路桥/亭/摩天轮；青=8A 已建水边 main 140d580，白虚线=8A 步道，红=8A 封口/8B 接缝）。

## 流程（`/workspace/.geovenv/bin/python`）
1. `seg8b.py` 颜色分割水面 → `/workspace/fzriver/8b/seg_raw.png`
2. `trace8b.py` 连通域 + 填小洞 + `corr8b.py` 手工增删（桥下/船/浮台补水，岛心小塘填陆）→ `trace8b_work.json`
3. `build8b.py`（参数见 `feat8b.py`）→ `trace8b.json`；`check8b.py` 桥端在岸、桥面盖满水面 → ALL_OK
4. `overlay8b.py` → 叠图。8A 已建水面由 `dump_8a_mask.mjs`（`R.useNet('e')`，1 m 网格）导出 `e_mask.json`。
`inputs/` 存了 2–4 步所需中间件副本。

## 结论
- 接缝：西 x=956（8B 接管 8A 的 x922–956 西角，按实岸重建；x946→956 三条水边线性渐变到 8A 水边），北 z=-24.5（8A 水面在 z≈-25 封口；东西两端 6 m 渐变）。
- “西岛”实为长洲西端：岛与长洲陆地相连（z -62..-69, x 840–855），长洲东端在 8A 入湖分流半岛处与南岸相连 → 无封闭岛、无落水缝。
- 环湖步道：西段 339.8 游戏 m（1359 m 实地，经 FB-W），北段 247.8 游戏 m（991 m 实地，经 FB-NB）；替换 8A 临时封口段 171.2 m；全环 ≈1329.6 游戏 m（≈5.3 km 实地）。
