#!/usr/bin/env python3
# Consolidated vivo ABBA (A = Phase 2 candidate, B = Phase 3): python3 consab.py <A1> <B1> <B2> <A2>  (phone-pass.mjs outputs: cp then pn)
import json, sys, statistics as st
legs = [json.load(open(f)) for f in sys.argv[1:5]]
A, B = [legs[0], legs[3]], [legs[1], legs[2]]
run = lambda leg, act: next(r['result'] for r in leg['runs'] if r['act'] == act)
own = lambda c: next((x for x in c.get('renderers', []) if x['id'] == c['renderer']), {})
m = lambda xs: st.mean([x for x in xs if x is not None]) if any(x is not None for x in xs) else float('nan')
print('quality A', legs[0]['device'].get('quality', {}).get('mode'), '| B', legs[1]['device'].get('quality', {}).get('mode'))
print('\n### Checkpoints quick (own renderer): drawn fps · p95 frame interval · CPU submit p50 · draw calls, A -> B\n')
print('| checkpoint | drawn fps | p95 ms | CPU submit p50 ms | draw calls |\n|---|---|---|---|---|')
cps = lambda leg: {c['id']: c for c in run(leg, 'cp')['results'] if not c.get('skipped')}
ids = list(cps(legs[0]).keys()); car = []
for i in ids:
    g = lambda grp, f: m([f(own(cps(l)[i])) for l in grp if i in cps(l)])
    row = [(g(A, lambda r: r.get('drawFps')), g(B, lambda r: r.get('drawFps'))), (g(A, lambda r: (r.get('drawIntervalMs') or {}).get('p95')), g(B, lambda r: (r.get('drawIntervalMs') or {}).get('p95'))),
           (g(A, lambda r: (r.get('cpuSubmitMs') or {}).get('p50')), g(B, lambda r: (r.get('cpuSubmitMs') or {}).get('p50'))), (g(A, lambda r: r.get('drawCalls')), g(B, lambda r: r.get('drawCalls')))]
    if cps(legs[0])[i]['renderer'] == 'car': car.append(row)
    print(f'| {i} | ' + ' | '.join(f'{a:.1f} → **{b:.1f}**' if k < 3 else f'{a:.0f} → **{b:.0f}**' for k, (a, b) in enumerate(row)) + ' |')
print('| **car checkpoints, mean** | ' + ' | '.join(f'{st.mean(r[k][0] for r in car):.1f} → **{st.mean(r[k][1] for r in car):.1f}**' for k in range(4)) + ' |')
print('\nper leg, car checkpoints mean drawn fps:', [round(st.mean(own(c).get('drawFps') or 0 for c in cps(l).values() if c['renderer'] == 'car'), 1) for l in legs])
print('\n### Normal pass (fresh load, whole story), A -> B\n')
P = lambda leg: run(leg, 'pass-normal')
def row(name, f, fmt='{:.1f}'):
    a, b = m([f(P(l)) for l in A]), m([f(P(l)) for l in B]); print(f'| {name} | {fmt.format(a)} → **{fmt.format(b)}** |')
print('| measure | A → B |\n|---|---|')
row('fps (all frames)', lambda r: r['overall']['fps']); row('frame p50 ms', lambda r: r['overall']['frameMs']['p50']); row('frame p95 ms', lambda r: r['overall']['frameMs']['p95'])
row('frame p99 ms', lambda r: r['overall']['frameMs']['p99']); row('frame max ms', lambda r: r['overall']['frameMs']['max'], '{:.0f}'); row('dropped %', lambda r: r['overall']['droppedPct'])
row('frames over 50 ms', lambda r: r['overall']['longFrames']['over50'], '{:.0f}'); row('frames over 100 ms', lambda r: r['overall']['longFrames']['over100'], '{:.0f}')
row('long animation frames', lambda r: r['overall']['longAnimationFrames']['count'], '{:.0f}'); row('LoAF blocking ms', lambda r: r['overall']['longAnimationFrames']['blockingMs'], '{:.0f}')
row('main thread p50 ms', lambda r: r['overall']['appMainThreadMs']['p50']); row('story behind scroll ms (sync)', lambda r: r['storyBehindScrollMs'] or 0, '{:.0f}')
row('pass duration s', lambda r: r['durationMs'] / 1000); row('hitches', lambda r: len(r['hitches']), '{:.0f}')
for sc in ['earth', 'desert', 'car']:
    f = lambda r, k: next((s for s in r['perScene'] if s['scene'] == sc), None)
    row(f'{sc}: fps', lambda r: (f(r, 0) or {}).get('fps')); row(f'{sc}: frame p95 ms', lambda r: ((f(r, 0) or {}).get('frameMs') or {}).get('p95'))
for h in ['earth→desert', 'desert→car']:
    g = lambda r: next((x for x in r['handoffs'] if x['id'] == h), None)
    row(f'hand-off {h}: frame max ms', lambda r: ((g(r) or {}).get('frameMs') or {}).get('max'), '{:.0f}'); row(f'hand-off {h}: frames over 100 ms', lambda r: ((g(r) or {}).get('longFrames') or {}).get('over100'), '{:.0f}')
print('\nper leg pass fps:', [P(l)['overall']['fps'] for l in legs], '| per leg frame p95:', [P(l)['overall']['frameMs']['p95'] for l in legs])
