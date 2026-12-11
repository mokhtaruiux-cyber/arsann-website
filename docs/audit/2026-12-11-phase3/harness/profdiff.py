#!/usr/bin/env python3
# ARS-122: inclusive / self main-thread time per function in story window P0-P1, profiles B* vs O* (same build, ?p3= only differs); biggest differences
# python3 profdiff.py P0 P1 B1,B2 O1,O2   (files hwp_<leg>.json + .log with "profiler on at P x")
import json, sys, re, os, collections
S = os.environ.get('RUNS', '.'); P0, P1 = float(sys.argv[1]), float(sys.argv[2])
def prof(leg):
    d = json.load(open(f'{S}/hwp_{leg}.json')); sp = float(re.search(r'profiler on at P ([\d.]+)', open(f'{S}/hwp_{leg}.log').read()).group(1))
    p = d['profile']; nodes = {n['id']: n for n in p['nodes']}; parent = {}
    for n in p['nodes']:
        for c in n.get('children', []): parent[c] = n['id']
    def name(i):
        cf = nodes[i]['callFrame']; u = cf['url'].split('/')[-1]
        return f"{cf['functionName'] or '(anon)'} {u}:{cf['lineNumber'] + 1}:{cf['columnNumber'] + 1}" if u else (cf['functionName'] or '(anon)')
    t = p['startTime']; ts = []
    for dt in p['timeDeltas']: t += dt; ts.append(t)
    inc = collections.Counter(); slf = collections.Counter(); tot = 0
    for i, (s, tt) in enumerate(zip(p['samples'], ts)):
        P = sp + (tt - p['startTime']) / 1e6 / 90
        if not (P0 <= P <= P1): continue
        dt = (ts[i + 1] - tt) / 1000 if i + 1 < len(ts) else 0; tot += dt; slf[name(s)] += dt; seen = set(); k = s
        while k is not None:
            nm = name(k)
            if nm not in seen: inc[nm] += dt; seen.add(nm)
            k = parent.get(k)
    return inc, slf, tot
def avg(legs):
    r = [prof(l) for l in legs]; inc = collections.Counter(); slf = collections.Counter()
    for a, b, _ in r: inc.update(a); slf.update(b)
    n = len(r); return {k: v / n for k, v in inc.items()}, {k: v / n for k, v in slf.items()}, sum(x[2] for x in r) / n
bi, bs, bt = avg(sys.argv[3].split(',')); oi, os_, ot = avg(sys.argv[4].split(','))
print(f'window P {P0}-{P1}: sampled B {bt:.0f} ms, O {ot:.0f} ms; idle B {bs.get("(idle)",0):.0f}, O {os_.get("(idle)",0):.0f}; program B {bs.get("(program)",0):.0f}, O {os_.get("(program)",0):.0f}')
for lab, X, Y in (('inclusive', bi, oi), ('self', bs, os_)):
    keys = set(X) | set(Y); d = sorted(keys, key=lambda k: -(X.get(k, 0) - Y.get(k, 0)))
    print(f' {lab}: B - O (top 25 more in B)'); [print(f'  {X.get(k,0) - Y.get(k,0):+7.1f}  B {X.get(k,0):6.1f}  O {Y.get(k,0):6.1f}  {k[:110]}') for k in d[:25]]
