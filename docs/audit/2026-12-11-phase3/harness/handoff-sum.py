#!/usr/bin/env python3
# ARS-122 §5.3: hand-off window table from handoff-bisect.sh outputs: python3 handoff-sum.py <folder> <legs...>
# A leg whose longest frame is over 5 s held a paused page (screen or tab), not a rendering cost: it is marked and must be run again.
import json, os, sys
d0, legs = sys.argv[1], sys.argv[2:]
print('| leg | fps | car fps | hand-off fps | hand-off max ms | hand-off main p50 ms | desert cpu p50 ms | desert frames | car cpu p50 ms | car frames | longest frame ms |')
print('|' + '---|' * 11)
for n in legs:
    f = os.path.join(d0, f'ho_{n}.json')
    if not os.path.exists(f): continue
    p = next(r['result'] for r in json.load(open(f))['runs'] if r['act'] == 'pass-normal')
    h = next(x for x in p['handoffs'] if x['id'] == 'desert→car'); r = {x['id']: x for x in h['renderers']}; sc = {s['scene']: s for s in p['perScene']}
    worst = max(s['frameMs'].get('max') or 0 for s in p['perScene'])
    cpu = lambda k: (r.get(k, {}).get('cpuSubmitMs') or {}).get('p50')
    row = [n, p['overall']['fps'], sc['car']['fps'], h['fps'], h['frameMs']['max'], h['appMainThreadMs']['p50'], cpu('desert'), r.get('desert', {}).get('framesDrawn'), cpu('car'), r.get('car', {}).get('framesDrawn'), str(round(worst)) + (' PAUSED' if worst > 5000 else '')]
    print('| ' + ' | '.join(str(round(x, 1)) if isinstance(x, float) else str(x) for x in row) + ' |')
