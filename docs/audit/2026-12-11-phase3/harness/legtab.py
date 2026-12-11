#!/usr/bin/env python3
# per-leg table of normal passes: python3 legtab.py <prefix> <legs...>   (reads <prefix><leg>.json from phone-pass.mjs)
import json, sys
pre, legs = sys.argv[1], sys.argv[2:]
sc = ['earth', 'landing', 'horse', 'car', 'paid', 'hardware', 'ticketless', 'ev']
print('| leg | fps | >50 ms | main p50 | ' + ' | '.join(sc) + ' | car main p50 | window fps | window desert cpu | longest |')
print('|' + '---|' * (len(sc) + 8))
for n in legs:
    d = json.load(open(f'{pre}{n}.json')); p = next(r['result'] for r in d['runs'] if r['act'] == 'pass-normal')
    o = p['overall']; s = {x['scene']: x for x in p['perScene']}; h = next(x for x in p['handoffs'] if x['id'] == 'desert→car')
    de = next(x for x in h['renderers'] if x['id'] == 'desert')
    worst = max(x['frameMs'].get('max') or 0 for x in p['perScene'])
    print(f"| {n} | {o['fps']} | {o['longFrames']['over50']} | {o['appMainThreadMs']['p50']} | " + ' | '.join(str(s[k]['fps']) for k in sc) + f" | {s['car']['appMainThreadMs']['p50']} | {h['fps']} | {de['cpuSubmitMs']['p50']} | {round(worst)}{' PAUSED' if worst > 5000 else ''} |")
