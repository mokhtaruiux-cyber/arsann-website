#!/usr/bin/env python3
# Merge visibility tables (public/data/pvs-car.json format) of car-world variants into one file (ARS-124).
# Extends ../../2026-12-11-phase3/harness/pvsmerge.py: the inputs may cover films of different lengths, as long as they sample
# the film the same way (same `step` and `from`), so sample index s means the same film frame in every input.
#   python3 pvsmerge.py <out.json> <in1.json> <in2.json> ...
# - ids: union of all inputs; an id present in several inputs gets the OR of its ranges (a piece can only be drawn in more
#   samples than before, never fewer);
# - samples: the longest input's;
# - versions: every input's version keys, including the `versions` list of an already merged input, so a scene that matches
#   any input's variant (for example the released world without the new scene) still finds its data;
# - version: the first input's.
import json, sys

out, *ins = sys.argv[1:]
T = [json.load(open(p)) for p in ins]
for t in T[1:]:
    assert (t['step'], t['from']) == (T[0]['step'], T[0]['from']), 'tables sample the film differently (step or from)'
n = max(t['samples'] for t in T)


def ranges_or(a, b):
    bits = bytearray(n)
    for rr in (a, b):
        for k in range(0, len(rr), 2):
            for s in range(rr[k], rr[k + 1] + 1): bits[s] = 1
    m, s = [], 0
    while s < n:
        if bits[s]:
            e = s
            while e + 1 < n and bits[e + 1]: e += 1
            m += [s, e]; s = e + 1
        else: s += 1
    return m


runs, diff = {}, 0
for t in T:
    for i, r in zip(t['ids'], t['runs']):
        if i in runs and runs[i] != r: diff += 1; runs[i] = ranges_or(runs[i], r)
        else: runs[i] = r
versions = []
for t in T:
    for v in (t.get('versions') or [t['version']]):
        if v not in versions: versions.append(v)
ids = sorted(runs)
keep = {k: v for k, v in T[0].items() if k not in ('ids', 'runs', 'version', 'versions', 'ms', 'samples')}
res = {**keep, 'samples': n, 'version': T[0]['version'], 'versions': versions, 'ids': ids, 'runs': [runs[i] for i in ids]}
json.dump(res, open(out, 'w'), separators=(',', ':'))
print(f"merged {len(ins)} tables: samples {n}, {len(ids)} ids ({sum(len(t['ids']) for t in T)} in all), {diff} shared ids with different runs (or-ed), versions {versions}")
