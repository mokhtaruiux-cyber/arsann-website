// Before/after report over repeated serial runs (master plan §21.5). Medians with [min–max] across repetitions, cold and warm kept apart.
// node scripts/perf/bench-report.mjs <benchDir>      (expects <benchDir>/full/<BUILD>_r<rep>_<profile>_<cold|warm>.json and <benchDir>/prep/<BUILD>_r<rep>_cpu<n>.jsonl)
// Measurement scopes, reconciled:
//   fwdMax       worst frame of the whole forward pass (any cause)
//   seam*Max     worst frame inside a scene-boundary window of the forward pass (story fraction P = scrollY / max):
//                Earth→Dive 0.31–0.37, Dive→Heritage 0.43–0.49, Heritage→Car 0.66–0.72
//   linksFwd     programs linked during the pass (asynchronous compileAsync links included) — linksVisible: only while the desert is visible (prep)
//   stallMsFwd   blocking part of shader preparation (getProgramParameter & co. > 2 ms)
//   uploadWorst  worst single texture upload call during the pass
//   prep.*       the desert preparation check: mount = while the Earth is on screen; visible = desert on screen
import fs from 'node:fs'; import path from 'node:path';
const dir = process.argv[2]; const med = a => { const s = a.filter(x => x != null && !Number.isNaN(x)).sort((x, y) => x - y); return s.length ? s[Math.floor((s.length - 1) / 2)] : null; };
const fmt = a => { const v = a.filter(x => x != null); if (!v.length) return '–'; const m = med(v); return v.length > 1 && Math.min(...v) !== Math.max(...v) ? `${m} [${Math.min(...v)}–${Math.max(...v)}]` : `${m}`; };
const SEAMS = { seamEarthDive: [0.31, 0.37], seamDiveHeritage: [0.43, 0.49], seamHeritageCar: [0.66, 0.72] };
const full = {};
for (const f of fs.readdirSync(path.join(dir, 'full')).filter(x => x.endsWith('.json'))) {
  const m = /^(\w+?)_r(\d+)_(\w+?)_(cold|warm)\.json$/.exec(f); if (!m) continue; const [, build, , prof, temp] = m;
  const R = JSON.parse(fs.readFileSync(path.join(dir, 'full', f), 'utf8')); const A = R.afterLoad, ph = R.phases, fw = ph.forward?.frames ?? [];
  const gm = R.memory?.gpuAfter ?? A.gpuMem; const gpu = Object.entries(gm).filter(([k]) => k !== 'liveTextures').reduce((s, [, v]) => s + v, 0);
  const row = { loaderGone: A.marks.loaderGone, earthReady: A.marks.earthReady, fwdP99: +((s => s[Math.min(s.length - 1, Math.floor(s.length * .99))])(fw.map(x => x.dt).sort((a, b) => a - b)) ?? 0).toFixed(1),
    fwdMax: Math.round(Math.max(0, ...fw.map(x => x.dt))), fwdOver50: fw.filter(x => x.dt > 50).length,
    ...Object.fromEntries(Object.entries(SEAMS).map(([k, [a, b]]) => [k, Math.round(Math.max(0, ...fw.filter(x => x.P >= a && x.P <= b).map(x => x.dt)))])),
    fwdLongestTask: Math.round(Math.max(0, ...(ph.forward?.lt ?? []).map(x => x.ms))), linksFwd: (ph.forward?.linkLog ?? []).length, stallMsFwd: Math.round((ph.forward?.stalls ?? []).reduce((s, x) => s + x.ms, 0)),
    uploadWorst: Math.round(Math.max(0, ...(ph.forward?.upload?.worst ?? []).map(x => x.ms))), revMax: Math.round(Math.max(0, ...(ph.reverse?.frames ?? []).map(x => x.dt))),
    rapidMax: Math.round(Math.max(0, ...(ph.rapid?.frames ?? []).map(x => x.dt))), jumpMax: Math.round(Math.max(0, ...(ph.jump?.frames ?? []).map(x => x.dt))), gpuMB: Math.round(gpu),
    heapGrowthMB: R.memory ? +(R.memory.after.heapMB - R.memory.before.heapMB).toFixed(1) : null, netKB: A.resources.reduce((s, r) => s + r.kb, 0),
    errors: [...new Set(R.errors)].filter(e => !/THREE\.Clock|preloaded using link preload/.test(e)).length };
  const k = `${prof} ${temp}`; ((full[k] ||= {})[build] ||= []).push(row);
}
const builds = [...new Set(Object.values(full).flatMap(o => Object.keys(o)))].sort().reverse();   // BEFORE, AFTER
for (const [k, byBuild] of Object.entries(full).sort()) {
  const cols = Object.keys(Object.values(byBuild)[0][0]);
  console.log(`\n#### ${k} (n = ${builds.map(b => `${b} ${byBuild[b]?.length ?? 0}`).join(', ')})\n\n| metric | ${builds.join(' | ')} |\n|---|${builds.map(() => '---').join('|')}|`);
  for (const c of cols) console.log(`| ${c} | ${builds.map(b => fmt((byBuild[b] ?? []).map(r => r[c]))).join(' | ')} |`);
}
const prep = {};
const pd = path.join(dir, 'prep'); if (fs.existsSync(pd)) for (const f of fs.readdirSync(pd).filter(x => x.endsWith('.jsonl') && !x.startsWith('checks_'))) {   // checks_* = the harness's own append log (duplicate)
  const m = /^(\w+?)_r(\d+)_cpu(\d+)\.jsonl$/.exec(f); if (!m) continue; const [, build, , cpu] = m;
  for (const line of fs.readFileSync(path.join(pd, f), 'utf8').split('\n')) { let r; try { r = JSON.parse(line); } catch { continue; } if (r.check !== 'prep') continue;
    const st = r.stages ?? {}; const v = x => (x == null ? null : typeof x === 'number' ? x : x.max);
    const row = { mountWorstFrame: r.mount.worstFrame, mountLongestTask: Math.max(0, ...r.mount.longTasks.map(t => t.ms)), mountTasksOver50: r.mount.longTasks.length,
      visibleWorstFrame: r.visible.worstFrame, visibleLongestTask: Math.max(0, ...r.visible.longTasks), linksVisible: r.visible.links.length, stallMsVisible: r.visible.stallMs,
      firstDesertDraw: v(st['draw#1']) ?? v(Object.entries(st).find(([n]) => n.startsWith('draw#1'))?.[1]), desertTexMB: r.gpuMB?.tex1 ?? null };
    const k = `vw${r.viewport} cpu${cpu}`; ((prep[k] ||= {})[build] ||= []).push(row); }
}
for (const [k, byBuild] of Object.entries(prep).sort()) {
  const cols = Object.keys(Object.values(byBuild)[0][0]);
  console.log(`\n#### prep ${k} (n = ${builds.map(b => `${b} ${byBuild[b]?.length ?? 0}`).join(', ')})\n\n| metric | ${builds.join(' | ')} |\n|---|${builds.map(() => '---').join('|')}|`);
  for (const c of cols) console.log(`| ${c} | ${builds.map(b => fmt((byBuild[b] ?? []).map(r => r[c]))).join(' | ')} |`);
}
