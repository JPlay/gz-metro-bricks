# Manual corrections to the colour mask (game m polygons), each from a zoomed review (see /workspace/fzriver/8b/STATE.md).
# ADD = water the colour test cannot see (under deck / footbridges / moored boats / floating docks).
# REMOVE = water that 8B must not build (island pond: PLAN-8 §6 "岛心小塘不做、填实为陆地").
ADD = [
    [(796.0, -18.6), (806.6, -18.6), (806.6, -7.6), (796.0, -7.6)],              # under 茶香路桥 deck: west-arm channel <-> pond north of the road
    [(806.0, -22.0), (811.0, -22.0), (814.6, -27.4), (807.2, -32.4), (806.0, -31.0)],  # under FB-W (west channel footbridge)
    [(843.0, -22.4), (847.6, -22.4), (847.6, -28.6), (843.0, -28.6)],            # under FB-N (north bank -> island)
    [(855.4, -69.4), (860.0, -69.4), (860.0, -76.6), (855.4, -76.6)],            # under FB-S (strip -> south bank)
    [(1068.5, 68.6), (1087.0, 69.8), (1085.0, 74.0), (1069.0, 73.6)],            # under FB-NB (arched footbridge over the north outlet)
    [(1038.5, 8.0), (1058.0, 8.0), (1058.0, 36.0), (1038.5, 36.0)],              # 1号码头 + pedal-boat ring stand on water
    [(896.0, -37.0), (906.0, -37.0), (906.0, -42.0), (896.0, -42.0)],            # floating T-dock in the boating course
    [(906.0, -34.0), (915.0, -34.0), (915.0, -37.0), (906.0, -37.0)],            # buoy loop by the small boat jetty
]
REMOVE = [
    [(821.0, -46.0), (844.0, -46.0), (844.0, -61.0), (821.0, -61.0)],            # island pond -> land
]
