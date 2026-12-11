#!/usr/bin/env python3
# phone-carlinks.mjs runs: car programs, where they linked / were first used, and the frame gaps around the hand-off and the mirror swap
import json, sys
for f in sys.argv[1:]:
    d = json.load(open(f)); L = d['links']; G = [g for g in d['gaps'] if g.get('P') is not None]
    car = [l for l in L if 's04' in (l.get('canvas') or '') or 'car' in (l.get('canvas') or '')]
    t0 = d.get('t0') or 0
    first = [l for l in car if l.get('blockMs') is not None]
    big = sorted(first, key=lambda l: -(l['blockMs'] or 0))[:4]
    sh = [l for l in car if (l.get('name') or '') in ('MeshDepthMaterial', 'MeshDistanceMaterial') or 'depth' in (l.get('name') or '').lower()]
    pm = [l for l in car if 'PMREMEquirect' in (l.get('name') or '') and (l.get('P') or 0) > 0.29]
    late = [g for g in G if g['P'] >= 0.29]
    print(f"{f.split('/')[-1]:12s} car progs {len(car):3d}, blocked at first use {round(sum(l['blockMs'] or 0 for l in first))} ms (worst {[(l.get('name'), round(l['blockMs'])) for l in big]}),"
          f" depth programs {len(sh)}, sky conversions after P 0.29 {len(pm)} | gaps>100ms from P 0.29: {len(late)}, sum {round(sum(g['d'] for g in late))} ms, max {round(max([g['d'] for g in late] or [0]))}, >250ms {sum(1 for g in late if g['d'] > 250)}")
# desert-side frames while the car warms (P 0.17-0.29): did the warm-up add stalls there?
print('desert frames P 0.17-0.29 (car warm-up running):')
for f in sys.argv[1:]:
    d = json.load(open(f)); G = [g for g in d['gaps'] if g.get('P') is not None and 0.17 <= g['P'] < 0.29]
    print(f"  {f.split('/')[-1]:12s} gaps>100ms {len(G)}, sum {round(sum(g['d'] for g in G))} ms, max {round(max([g['d'] for g in G] or [0]))}")
