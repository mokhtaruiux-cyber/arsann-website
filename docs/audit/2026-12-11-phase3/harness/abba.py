#!/usr/bin/env python3
# ABBA table from w0phone runs: python3 abba.py <A1.json> <B1.json> <B2.json> <A2.json>  (A = switches off, B = on)
import json, sys, statistics as st
runs = [json.load(open(p)) for p in sys.argv[1:5]]
def rows(r): return {k: v for k, v in r.items() if isinstance(v, dict) and 'carMs' in v}
legs = [rows(r) for r in runs]
keys = [('carMs', 'car ms'), ('carP50', 'car p50'), ('drawMainMs', 'main draws ms'), ('walkSortMs', 'walk+sort ms'), ('umwMs', 'matrices ms'), ('shadowMs', 'shadow ms'), ('ownJsMs', 'own JS ms')]
chapters = list(legs[0].keys())
print('| chapter | ' + ' | '.join(k[1] + ' A → B' for k in keys) + ' | program switches A → B |')
print('|---' * (len(keys) + 2) + '|')
tot = {k: [0, 0] for k, _ in keys}
for c in chapters:
    cells = []
    for k, _ in keys:
        a = st.mean([legs[0][c][k], legs[3][c][k]]); b = st.mean([legs[1][c][k], legs[2][c][k]]); tot[k][0] += a; tot[k][1] += b
        cells.append(f'{a:.1f} → **{b:.1f}**')
    pa = st.mean([legs[0][c]['byKind']['prog']['n'], legs[3][c]['byKind']['prog']['n']]); pb = st.mean([legs[1][c]['byKind']['prog']['n'], legs[2][c]['byKind']['prog']['n']])
    print(f'| {c} | ' + ' | '.join(cells) + f' | {pa:.0f} → {pb:.0f} |')
n = len(chapters)
print('| **mean** | ' + ' | '.join(f'{tot[k][0] / n:.1f} → **{tot[k][1] / n:.1f}**' for k, _ in keys) + ' | |')
print('\nper leg car ms:', [round(st.mean([l[c]['carMs'] for c in chapters]), 1) for l in legs])
