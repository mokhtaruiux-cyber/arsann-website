// node analyze.mjs results/<name>.json  -> compact summary
import fs from 'node:fs';
const R = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const S = [700, 260, 450, 700]; const T = S.reduce((a, b) => a + b); const cut = [S[0] / T, (S[0] + S[1]) / T, (S[0] + S[1] + S[2]) / T];
const band = P => P < cut[0] ? 'S1 earth' : P < cut[1] ? 'S2 dive' : P < cut[2] ? 'S3 heritage' : 'S4 car';
const q = (a, p) => a.length ? a.slice().sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * p))] : 0;
const stat = fr => { const d = fr.map(f => f.dt); const ctxs = {}; fr.forEach(f => Object.entries(f.dr).forEach(([k, v]) => { if (v > 0) { (ctxs[k] ||= { frames: 0, draws: 0, tris: 0 }); ctxs[k].frames++; ctxs[k].draws += v; ctxs[k].tris += f.tr[k] || 0; } }));
  for (const k in ctxs) { const c = ctxs[k]; ctxs[k] = { activeFrames: c.frames, drawsPerFrame: Math.round(c.draws / c.frames), trisPerFrame: Math.round(c.tris / c.frames) }; }
  return { n: d.length, avg: +(d.reduce((a, b) => a + b, 0) / Math.max(1, d.length)).toFixed(1), p50: +q(d, .5).toFixed(1), p95: +q(d, .95).toFixed(1), p99: +q(d, .99).toFixed(1), max: +Math.max(0, ...d).toFixed(1), over25: d.filter(x => x > 25).length, over34: d.filter(x => x > 34).length, over50: d.filter(x => x > 50).length, rafPerFrame: +(fr.reduce((a, f) => a + f.raf, 0) / Math.max(1, fr.length)).toFixed(2), ctxs, unpinnedFrames: fr.filter(f => f.sy > 0 && f.top !== 0).length, maxDrift: Math.min(0, ...fr.map(f => f.top)) }; };
const out = { url: R.url, profile: R.profile, readyWallMs: R.readyWallMs, errors: [...new Set(R.errors)].slice(0, 12) };
const A = R.afterLoad; out.load = { ttfb: A.ttfb, fcp: A.fcp, lcp: A.lcp, domInteractive: A.domInteractive, loadEvent: A.loadEvent, marks: A.marks, kbBeforeEarthReady: A.bytesBeforeEarthReady, reqBeforeEarthReady: A.requestsBeforeEarthReady, cls: +A.cls.reduce((s, c) => s + c.v, 0).toFixed(4), clsEntries: A.cls.slice(0, 6), heights: A.heights, reconTimings: A.reconTimings, recon: A.recon && { calls: A.recon.calls, triangles: A.recon.triangles, geometries: A.recon.geometries, textures: A.recon.textures, programs: A.recon.programs, gpu: A.recon.gpu, tier: A.recon.tier, quality: A.recon.quality }, contexts: A.contexts.map(c => ({ id: c.id, at: c.at, cls: c.cls, aa: c.attrs?.antialias })), gpuMemMB: A.gpuMem, shader: { links: A.shader.links, stalls: A.shader.stalls.length, stallMs: Math.round(A.shader.stalls.reduce((s, x) => s + x.ms, 0)) }, commits: A.commits, longTasksDuringLoad: A.longTasks.map(l => l.ms), viewport: A.viewport, metrics: A.metrics };
out.phases = {};
for (const [k, ph] of Object.entries(R.phases)) {
  const byBand = {}; for (const f of ph.frames) (byBand[band(f.P)] ||= []).push(f);
  out.phases[k] = { wallMs: ph.wallMs, all: stat(ph.frames), bands: Object.fromEntries(Object.entries(byBand).map(([b, fr]) => [b, (({ n, avg, p95, p99, max, over34, ctxs }) => ({ n, avg, p95, p99, max, over34, ctxs }))(stat(fr))])), longTasks: ph.lt.map(l => `${l.ms}ms@P${(l.sy / Math.max(1, ph.max)).toFixed(2)}`), loafTop: ph.loaf.filter(l => l.ms > 50).sort((a, b) => b.ms - a.ms).slice(0, 5), shaderStalls: ph.stalls.length ? { n: ph.stalls.length, ms: Math.round(ph.stalls.reduce((s, x) => s + x.ms, 0)), worst: ph.stalls.sort((a, b) => b.ms - a.ms).slice(0, 4) } : null, reactCommits: ph.commits, gpuMemMB: ph.gpuMem, layoutsDelta: ph.m1.layouts - ph.m0.layouts, styleDelta: ph.m1.styleRecalcs - ph.m0.styleRecalcs, layoutMsDelta: ph.m1.layoutMs - ph.m0.layoutMs, styleMsDelta: ph.m1.styleMs - ph.m0.styleMs, scriptMsDelta: ph.m1.scriptMs - ph.m0.scriptMs, heapMB: [ph.m0.heapMB, ph.m1.heapMB] };
}
out.memory = R.memory;
const big = R.afterLoad.resources.filter(r => r.kb > 40).sort((a, b) => a.s - b.s).map(r => `${r.s}-${r.e}ms ${r.kb}KB ${r.n}`);
out.waterfall = big; out.totalTransferKB = R.afterLoad.resources.reduce((s, r) => s + r.kb, 0);
out.rafKinds = Object.entries(R.rafKindsTotal).sort((a, b) => b[1] - a[1]).slice(0, 8);
console.log(JSON.stringify(out, null, 1));
