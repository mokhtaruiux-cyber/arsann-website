#!/usr/bin/env python3
# ARS-122: normal-pass legs side by side: python3 legsum.py <prefix> L1,L2,...   (files <prefix>_<leg>.json)
import json, sys, os
S = os.environ.get('RUNS', '.'); pre = sys.argv[1]; legs = sys.argv[2].split(',')
rows = {}
for n in legs:
    f = f'{S}/{pre}_{n}.json'
    if not os.path.exists(f) or not os.path.getsize(f): continue
    d = json.load(open(f)); p = next(r['result'] for r in d['runs'] if r['act'] == 'pass-normal'); o = p['overall']; sc = {s['scene']: s for s in p['perScene']}
    h = next(x for x in p['handoffs'] if x['id'] == 'desert→car'); hr = {x['id']: x for x in h['renderers']}
    r = {'fps': o['fps'], 'p95': o['frameMs']['p95'], 'o50': o['longFrames']['over50'], 'o100': o['longFrames']['over100'], 'main': o['appMainThreadMs']['p50'], 'sync': o.get('scrollSyncMs', {}).get('p95') if isinstance(o.get('scrollSyncMs'), dict) else o.get('scrollSyncMs')}
    for k in ['earth', 'landing', 'horse', 'car', 'paid', 'hardware', 'ticketless', 'ev']:
        if k in sc: r[f'{k} fps'] = sc[k]['fps']; r[f'{k} p95'] = sc[k]['frameMs']['p95']
    r.update({'ho fps': h['fps'], 'ho max': h['frameMs']['max'], 'ho desert cpu': hr['desert']['cpuSubmitMs']['p50'], 'ho car cpu': hr['car']['cpuSubmitMs']['p50'], 'ho car draws': hr['car']['drawCalls'], 'ho car Mtri': round(hr['car']['triangles'] / 1e6, 2)})
    rows[n] = r
keys = list(next(iter(rows.values())).keys())
print('| measure | ' + ' | '.join(rows) + ' |'); print('|---|' + '---|' * len(rows))
for k in keys: print(f'| {k} | ' + ' | '.join(str(rows[n].get(k)) for n in rows) + ' |')
