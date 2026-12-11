#!/usr/bin/env python3
# top-down call tree (inclusive ms, averaged over legs) in story window P0-P1 for profiles hwp_<leg>; children over MIN ms, depth-limited
import json, sys, re, os, collections
S = os.environ.get('RUNS', '.'); P0, P1 = float(sys.argv[1]), float(sys.argv[2]); legs = sys.argv[3].split(','); MIN = float(sys.argv[4]) if len(sys.argv) > 4 else 25; DEP = int(sys.argv[5]) if len(sys.argv) > 5 else 9
tree = collections.defaultdict(float)
for leg in legs:
    d = json.load(open(f'{S}/hwp_{leg}.json')); sp = float(re.search(r'profiler on at P ([\d.]+)', open(f'{S}/hwp_{leg}.log').read()).group(1))
    p = d['profile']; nodes = {n['id']: n for n in p['nodes']}; parent = {}
    for n in p['nodes']:
        for c in n.get('children', []): parent[c] = n['id']
    def name(i):
        cf = nodes[i]['callFrame']; u = cf['url'].split('/')[-1]
        return f"{cf['functionName'] or '(anon)'} {u[:6]}:{cf['lineNumber'] + 1}:{cf['columnNumber'] + 1}" if u else (cf['functionName'] or '(anon)')
    t = p['startTime']; ts = []
    for dt in p['timeDeltas']: t += dt; ts.append(t)
    for i, (s, tt) in enumerate(zip(p['samples'], ts)):
        P = sp + (tt - p['startTime']) / 1e6 / 90
        if not (P0 <= P <= P1): continue
        dt = (ts[i + 1] - tt) / 1000 if i + 1 < len(ts) else 0; path = []; k = s
        while k is not None: path.append(name(k)); k = parent.get(k)
        path.reverse()
        for j in range(1, min(len(path), DEP) + 1): tree[tuple(path[:j])] += dt / len(legs)
def show(prefix, depth):
    kids = sorted([k for k in tree if len(k) == len(prefix) + 1 and k[:len(prefix)] == prefix], key=lambda k: -tree[k])
    for k in kids:
        if tree[k] < MIN: continue
        print('  ' * depth + f'{tree[k]:6.0f}  {k[-1]}'); show(k, depth + 1)
show((), 0)
