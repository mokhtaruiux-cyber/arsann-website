// Markdown comparison of full runs: node scripts/perf/summarize.mjs <run.json> [run.json …]
import fs from 'node:fs'; import path from 'node:path';
const q = (a, p) => a.length ? a.slice().sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * p))] : 0;
const rows = process.argv.slice(2).map(f => {
  const R = JSON.parse(fs.readFileSync(f, 'utf8')); const A = R.afterLoad; const ph = R.phases;
  const fr = k => (ph[k]?.frames ?? []).map(x => x.dt); const fw = fr('forward'), rv = fr('reverse');
  const links = k => (ph[k]?.linkLog ?? []).length; const stall = k => Math.round((ph[k]?.stalls ?? []).reduce((s, x) => s + x.ms, 0)); const lt = k => (ph[k]?.lt ?? []).map(x => x.ms);
  const gm = R.memory?.gpuAfter ?? A.gpuMem; const gpu = Object.entries(gm).filter(([k]) => k !== 'liveTextures').reduce((s, [, v]) => s + v, 0);
  return { run: path.basename(f, '.json'), loaderGone: A.marks.loaderGone, earthReady: A.marks.earthReady, netKbToEarth: A.resources.filter(r => r.e <= A.marks.earthReady).reduce((s, r) => s + r.kb, 0), tier: A.recon?.tier,
    fwdP95: +q(fw, .95).toFixed(1), fwdP99: +q(fw, .99).toFixed(1), fwdMax: Math.round(Math.max(0, ...fw)), fwdOver50: fw.filter(x => x > 50).length, fwdLongTasks: lt('forward').join('/') || '-',
    revMax: Math.round(Math.max(0, ...rv)), linksFwd: links('forward'), stallMsFwd: stall('forward'), uploadWorstFwd: Math.round(Math.max(0, ...(ph.forward?.upload?.worst ?? []).map(x => x.ms))),
    rapidMax: Math.round(Math.max(0, ...fr('rapid'))), jumpMax: Math.round(Math.max(0, ...fr('jump'))), gpuMB: Math.round(gpu), heapGrowthMB: R.memory ? +(R.memory.after.heapMB - R.memory.before.heapMB).toFixed(1) : null,
    commitsFwd: ph.forward?.commits ?? null, errors: [...new Set(R.errors)].filter(e => !/THREE\.Clock|preloaded using link preload/.test(e)).length };
});
const cols = Object.keys(rows[0]);
console.log('| ' + cols.join(' | ') + ' |\n|' + cols.map(() => '---').join('|') + '|\n' + rows.map(r => '| ' + cols.map(c => r[c]).join(' | ') + ' |').join('\n'));
