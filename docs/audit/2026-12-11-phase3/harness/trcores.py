#!/usr/bin/env python3
# ARS-122 hand-off: per frame of a traced pass, the page's frame-callback wall and CPU time next to the core its main thread (and the GPU
# process's main thread) was on, aligned through the 'ho-sync <phone ms>' mark; window edges from the 'ho-win-*' marks.
# usage: python3 trcores.py tr_D5   (reads tr_D5.trace.json.gz and tr_D5.json)
import json, gzip, sys, bisect, statistics as st
pre = sys.argv[1]
t = json.load(gzip.open(pre + '.trace.json.gz')); ev = t['traceEvents'] if isinstance(t, dict) else t
meta = json.load(open(pre + '.json'))
th = {(e['pid'], e['tid']): e['args']['name'] for e in ev if e.get('ph') == 'M' and e['name'] == 'thread_name'}
marks = {}
for e in ev:
    n = e.get('name', '')
    if n.startswith('ho-') and e.get('ph') in ('R', 'I', 'n', 'b', 'i'): k, v = n.split(' '); marks.setdefault(k, (e['ts'], int(v)))
if 'ho-sync' not in marks: sys.exit('no sync mark: ' + str(sorted({e.get('name') for e in ev if str(e.get('name', '')).startswith('ho')})))
sync_ts, sync_ms = marks['ho-sync']
to_ts = lambda phone_s: sync_ts + (phone_s * 1000 - sync_ms) * 1000
# samples: "<phone s> <f little> <f big> file:(name):core:ticks ..."
samples = []   # (ts, fLittle, fBig, {name+pid: core})
for line in meta['freq'].splitlines():
    p = line.split()
    if not p or p[0] == 'files': continue
    try: ts = to_ts(float(p[0]))
    except ValueError: continue
    cores = {}
    for x in p[3:]:
        f, name, core, ticks = x.rsplit(':', 3); cores[(name.strip('()'), f.split('/')[2])] = (int(core), int(ticks))
    samples.append((ts, int(p[1]), int(p[2]), cores))
samples.sort(key=lambda s: s[0]); sts = [s[0] for s in samples]
# our renderer = the CrRendererMain whose ticks grow most
grow = {}
for k in samples[0][3]:
    if k in samples[-1][3]: grow[k] = samples[-1][3][k][1] - samples[0][3][k][1]
rkey = max((k for k in grow if k[0] == 'CrRendererMain'), key=lambda k: grow[k]); gkey = next(k for k in grow if k[0] == 'CrGpuMain')
X = [e for e in ev if e.get('ph') == 'X' and 'dur' in e]
rpid = int(rkey[1]); main = [e for e in X if th.get((e['pid'], e['tid'])) == 'CrRendererMain']
from collections import Counter
mp = Counter(e['pid'] for e in main).most_common(1)[0][0]
raf = sorted([e for e in main if e['pid'] == mp and e['name'] == 'FrameRequestCallbackCollection::ExecuteFrameCallbacks'], key=lambda e: e['ts'])
def near(ts):
    i = bisect.bisect_left(sts, ts); c = [j for j in (i - 1, i) if 0 <= j < len(samples)]
    j = min(c, key=lambda j: abs(sts[j] - ts)); return samples[j] if abs(sts[j] - ts) < 120000 else None
w0, b0, w1 = (marks.get(k, (None,))[0] for k in ('ho-win-start', 'ho-boundary', 'ho-win-end'))
h = next(x for x in meta['result']['handoffs'] if x['id'] == 'desert→car'); d = next(x for x in h['renderers'] if x['id'] == 'desert')
print(f"{pre}: bench window {h['fps']} fps, desert cpu p50 {d['cpuSubmitMs']['p50']} ms; renderer pid {rpid}; samples {len(samples)}")
print('  t vs boundary (ms) | gap | callbacks wall / cpu | page core | gpu core | MHz little / big')
rows = []; prev = None
for e in raf:
    s = near(e['ts'] + e['dur'] / 2)
    rc = s[3].get(rkey, (None,))[0] if s else None; gc = s[3].get(gkey, (None,))[0] if s else None
    inwin = w0 is not None and w1 is not None and w0 <= e['ts'] <= w1
    rows.append((e, rc, inwin, prev))
    tag = 'W' if inwin else ' '
    print(f"{tag} {(e['ts'] - b0) / 1000 if b0 else 0:8.0f} {((e['ts'] - prev['ts']) / 1000 if prev else 0):5.0f} {e['dur'] / 1000:6.1f} / {e.get('tdur', 0) / 1000:5.1f} | {rc if rc is not None else '-':>3} {'BIG' if rc is not None and rc >= 6 else '   '} | {gc if gc is not None else '-':>3} | {s[1] // 1000 if s else '-'} / {s[2] // 1000 if s else '-'}")
    prev = e
def summ(sel, label):
    big = [e['tdur'] / 1000 for e, rc, w, p in sel if rc is not None and rc >= 6]; lit = [e['tdur'] / 1000 for e, rc, w, p in sel if rc is not None and rc < 6]
    print(f"  {label}: frames on big cores {len(big)} (callback cpu median {st.median(big) if big else float('nan'):.1f} ms), on little {len(lit)} ({st.median(lit) if lit else float('nan'):.1f} ms)")
summ([r for r in rows if r[2]], 'window'); summ(rows, 'whole trace')
