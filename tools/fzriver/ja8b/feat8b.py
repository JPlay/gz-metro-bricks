"""Hand-measured 8B features (game m, scJ 1:4 CRS), each read on a zoomed 1-2 m grid crop of the Esri z19 mosaic.
Crops: /workspace/fzriver/8b/{fb_w,fb_n,fb_s,fb_nb,pav,t_cx,p_*,j_*}.jpg. Confidence: high = edges visible, med = +-1.5 m, low = guessed."""
# Seams with the built 8A water (e-net, main 140d580): 8A water edges at the seam are read from e_mask.json.
SEAM_W_X = 956.0        # 8B owns x < 956 (rebuilds 8A's x 922..956 corner); 8A keeps x >= 956
SEAM_W_BLEND = 10.0     # 8B channel edges blend linearly to 8A's over x 946..956
SEAM_N_Z = -24.5        # 8A built water stops at z ~ -25 (north cap wall); 8B owns z > -24.5 for x > 956
SEAM_N_BLEND = 6.0      # 8B shore blends to 8A's over z -24.5..-18.5
POND_CAP_Z = -3.0       # 化工河 stub north of 茶香路 ends here (cap wall), PLAN-8 §6
CULVERT_CAP_Z = 84.0    # north outlet ends at the 化工路 culvert

FOOTBRIDGES = {   # centreline end points on the banks, deck width (game m = real m / 4 in this CRS)
    'FB-W': dict(zh='西汊斜向步行桥（北岸↔西岸，近茶香路）', a=(805.5, -32.0), b=(814.8, -27.3), w=1.6, conf='high', on_loop=True),
    'FB-N': dict(zh='北岸↔岛北步行桥', a=(845.0, -19.5), b=(845.0, -29.0), w=1.4, conf='high', on_loop=False),
    'FB-S': dict(zh='长洲↔南岸步行桥', a=(857.7, -68.5), b=(857.7, -77.8), w=1.8, conf='high', on_loop=False),
    'FB-NB': dict(zh='北湾出水口拱形步行桥', a=(1068.0, 69.7), mid=(1077.6, 68.6), b=(1087.2, 71.6), w=1.6, conf='med', on_loop=True),
}
CHAXIANG = dict(zh='茶香路桥（车行，跨化工河入湖口）', centre=(801.3, -13.0), axis_deg_from_east=1.2,
                deck_z=(-17.5, -8.5), water_span_x=(796.0, 806.5), conf='high',
                note='deck ≈ 9 game m wide (≈36 m real road incl. sidewalks); water under it 10.5 game m (≈42 m real); OSM ways 1119196208/1309990764 agree within ~1 m')
PAVILION = dict(zh='岛上亭（深灰歇山/攒尖顶，带影）', centre=(825.5, -42.0), size=(4.0, 4.0), conf='med',
                note='roof footprint incl. eave ≈ 4×4 game m (16 m real); second roof (廊/茶室) at (836,-32.5) ≈ 4×3')
OTHER = {
    'amphitheater': dict(zh='北岸弧形看台/舞台', bbox=(886, -34, 904, -22), conf='high'),
    'boat_jetty': dict(zh='北岸小游船栈桥（看台东）', a=(907.5, -30.5), b=(908.5, -35.5), w=1.6, conf='med'),
    'float_dock': dict(zh='游船航道浮台（T 形）', bbox=(897, -41.5, 905.5, -37.5), conf='med'),
    'pier1': dict(zh='1号码头（花瓣形环状浮码头，摩天轮北）', centre=(1046.0, 17.0), r=12.0, kiosk=(1051.0, 16.0), gangway_from=(1034.5, 21.0), conf='med'),
    'culvert': dict(zh='北湾出水口 → 化工路涵洞（封口）', x=(1073.0, 1076.5), z=CULVERT_CAP_Z, conf='med'),
    'pond_cap': dict(zh='化工河短接头封口（茶香路桥北）', x=(794.0, 807.5), z=POND_CAP_Z, conf='proposal'),
}
FERRIS = dict(zh='晋安湖摩天轮（远景剪影，1-draw，不点灯）', base_centre=(1027.0, -12.0), plaza_r=17.0,
              plane_bearing_deg=40.0, height_real_m=120.0, cabins=48, conf='low (position med, orientation low)',
              note='circular plaza visible (centre ±2 m); wheel lattice smeared by off-nadir lean so the plane azimuth (≈NE–SW) is a guess; '
                   'height >120 m / 48 cabins per 福州新闻网 2025-09-16 & fzja.gov.cn 2023-08-14; 8A note had 26.08872,119.34015 ≈ game (1023.5,-7.3)')

# Lake-loop path (环湖步道, outer loop) hand-traced on the visible paved path; splices into the 8A loop:
#   west: from 8A loop vertex 12 (957.81,-29.67) west along the north bank, over FB-W, down the west bank,
#         east along the south bank to 8A loop vertex 0 (928.09,-87.4)  -> replaces 8A closure vertices 0..12
#   north: from 8A loop vertex 22 (1041.26,-22.02) round the north basin over FB-NB to vertex 29 (1107.06,-21.9)
#         -> replaces 8A closure vertices 22..29 (the straight z=-20 cap segment)
LOOP_W = [(957.81, -29.67), (950.0, -30.5), (942.0, -30.0), (936.0, -30.0), (930.0, -30.5), (925.0, -31.8), (920.0, -32.5),
          (912.0, -31.0), (906.0, -29.0), (903.0, -27.0), (898.0, -24.0), (890.0, -22.5), (884.0, -21.0), (876.0, -20.0),
          (866.0, -19.5), (856.0, -19.5), (846.0, -20.0), (838.0, -20.0), (830.0, -20.5), (824.0, -21.5), (819.0, -23.0),
          (816.0, -25.0), (814.8, -27.3), (805.5, -32.0), (800.5, -33.5), (801.0, -37.0), (800.0, -42.0), (797.5, -48.0),
          (796.5, -55.0), (796.5, -62.0), (798.5, -67.0), (802.0, -72.0), (807.0, -76.0), (812.0, -80.0), (816.0, -82.5),
          (822.0, -85.0), (830.0, -86.5), (840.0, -86.0), (846.0, -85.0), (852.0, -84.0), (858.0, -82.5), (864.0, -81.0),
          (870.0, -79.5), (878.0, -78.5), (884.0, -79.0), (892.0, -81.0), (898.0, -84.0), (903.0, -87.5), (908.0, -91.0),
          (914.0, -92.5), (920.0, -91.5), (926.0, -89.0), (928.09, -87.4)]
LOOP_N = [(1041.26, -22.02), (1043.0, -15.0), (1042.0, -7.0), (1039.5, 0.0), (1036.0, 5.0), (1032.0, 9.0), (1030.0, 14.0),
          (1029.5, 20.0), (1030.0, 26.0), (1031.5, 32.0), (1033.5, 38.0), (1035.5, 46.0), (1038.0, 54.0), (1043.0, 61.0),
          (1050.0, 65.5), (1058.0, 67.5), (1064.0, 70.0), (1068.0, 69.7), (1072.8, 68.9), (1077.6, 68.6), (1082.4, 69.6),
          (1087.2, 71.6), (1090.5, 72.0), (1095.0, 69.0), (1098.0, 63.0), (1098.0, 56.0), (1096.5, 48.0), (1097.5, 42.0), (1097.5, 36.0),
          (1096.0, 28.0), (1093.0, 20.0), (1090.0, 12.0), (1088.0, 4.0), (1088.5, -4.0), (1091.0, -11.0), (1096.0, -16.0),
          (1101.0, -19.5), (1107.06, -21.9)]
BRIDGE_SPANS = [('FB-W', 22, 23), ('FB-NB', 17, 21)]   # LOOP_W idx 22..23 / LOOP_N idx 17..21 are on decks (over water by design)
