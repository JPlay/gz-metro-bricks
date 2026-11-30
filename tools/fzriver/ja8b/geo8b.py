"""8B trace helpers: same CRS / imagery as 8A (tools/fzriver/ja8a, /workspace/fzriver/8a/trace_shore.py).
real m: P(lat,lon) from 东街口; game m = fb south mouth game + (real - mouth real)/4 (scJ 1:4)."""
import json, math
from pathlib import Path
LAT0, LON0 = 26.0890606, 119.2945129
K = 4.0
MR = (4484.3, -2856.1)       # fb south mouth, real m
AG = (1003.94, -711.88)      # fb south mouth, game m
SAT = Path('/workspace/fzriver/8a/sat_esri_z19.jpg')
META = json.loads(Path('/workspace/fzriver/8a/sat_esri_z19.json').read_text())
G = META['geo']
CX = 111320 * math.cos(math.radians(LAT0)); CZ = 110574
def P(lat, lon): return ((lon - LON0) * CX, (lat - LAT0) * CZ)
def Pinv(x, z): return (LAT0 + z / CZ, LON0 + x / CX)
def r2g(x, z): return (AG[0] + (x - MR[0]) / K, AG[1] + (z - MR[1]) / K)
def g2r(x, z): return (MR[0] + (x - AG[0]) * K, MR[1] + (z - AG[1]) * K)
def ll2px(lat, lon): return ((lon - G['lon_w']) / G['A'], (lat - G['lat_n']) / G['E'])
def px2ll(px, py): return (G['lat_n'] + py * G['E'], G['lon_w'] + px * G['A'])
def g2px(x, z): return ll2px(*Pinv(*g2r(x, z)))
def px2g(px, py): return r2g(*P(*px2ll(px, py)))
def g2ll(x, z): return Pinv(*g2r(x, z))
def ll2g(lat, lon): return r2g(*P(lat, lon))
PXM = 1 / (G['A'] * CX)      # px per real metre (x)
