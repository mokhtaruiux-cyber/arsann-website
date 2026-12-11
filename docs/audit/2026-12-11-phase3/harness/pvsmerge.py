#!/usr/bin/env python3
# Merge PVS tables of variants of the same car world into one (ARS-122): union of ids, each variant's version listed.
# python3 pvsmerge.py <out.json> <a.json> <b.json> ...
import json, sys
out, *ins = sys.argv[1:]; T = [json.load(open(p)) for p in ins]
for t in T[1:]: assert (t['step'], t['from'], t['samples']) == (T[0]['step'], T[0]['from'], T[0]['samples']), 'tables differ in sampling'
runs = {}; diff = 0
for t in T:
    for i, r in zip(t['ids'], t['runs']):
        if i in runs and runs[i] != r:
            diff += 1; n = t['samples']; bits = [0] * n
            for rr in (runs[i], r):
                for k in range(0, len(rr), 2):
                    for s in range(rr[k], rr[k + 1] + 1): bits[s] = 1
            m = []; s = 0
            while s < n:
                if bits[s]:
                    e = s
                    while e + 1 < n and bits[e + 1]: e += 1
                    m += [s, e]; s = e + 1
                else: s += 1
            runs[i] = m
        else: runs[i] = r
ids = sorted(runs)
res = {**{k: v for k, v in T[0].items() if k not in ('ids', 'runs', 'version', 'versions', 'ms')}, 'version': T[0]['version'], 'versions': [t['version'] for t in T], 'ids': ids, 'runs': [runs[i] for i in ids]}
json.dump(res, open(out, 'w'), separators=(',', ':'))
print(f"merged {len(ins)} tables: {len(ids)} ids ({sum(len(t['ids']) for t in T)} in all), {diff} shared ids with different runs (or-ed), versions {res['versions']}")
