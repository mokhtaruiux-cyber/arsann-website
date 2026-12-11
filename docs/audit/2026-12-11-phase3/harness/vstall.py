#!/usr/bin/env python3
# vivo stall probe summary: python3 vstall.py <run.json>...  (phone-links.mjs output: {links:[...], gaps:[...]} or similar)
import json, sys
def load(f):
    d = json.load(open(f))
    return (d.get('links') or d.get('L') or []), (d.get('gaps') or [])
for f in sys.argv[1:]:
    L, G = load(f)
    des = [l for l in L if 's03' in (l.get('canvas') or '')]
    car = [l for l in L if 's04' in (l.get('canvas') or '') or 'car' in (l.get('canvas') or '')]
    land = [l for l in des if 0.15 <= (l.get('useP') or 0) < 0.175]
    shadow = [l for l in car if 'shadowMap' in (l.get('stack') or '') or 'renderShadow' in (l.get('stack') or '')]
    pmrem = [l for l in car if 'fromEquirectangular' in (l.get('stack') or '') and 'compile' in (l.get('stack') or '')]
    bl = lambda xs: round(sum(x.get('blockMs') or 0 for x in xs))
    reg = lambda lo, hi: [g for g in G if g.get('P') is not None and lo <= g['P'] < hi]
    gl, gh, go = reg(0.145, 0.175), reg(0.29, 0.37), [g for g in G if g.get('P') is not None and not (0.145 <= g['P'] < 0.175 or 0.29 <= g['P'] < 0.37)]
    mx = lambda xs: round(max([g['d'] for g in xs] or [0]))
    print(f"{f.split('/')[-1]:14s} desert progs {len(des):3d} | landing first-uses {len(land):2d} ({bl(land)} ms) | car progs {len(car):3d} | in shadow pass {len(shadow)} ({bl(shadow)} ms) | sky conv in compile {len(pmrem)}"
          f" | gaps>100ms landing {len(gl)} (max {mx(gl)}) hand-off {len(gh)} (max {mx(gh)}) other {len(go)} (max {mx(go)})")
