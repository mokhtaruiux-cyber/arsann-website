// Summarize a lifecycle trace (lifecycle.mjs): node lifesum.mjs <trace.json> [--all]
// Prints the timeline of gate messages, readiness, contexts and scene lines against story position; repeated requests; frame times per
// stretch of the story (Earth, dive/desert, horse walk, car world) split into "while something was still loading" and "after".
import fs from 'node:fs';
const R = JSON.parse(fs.readFileSync(process.argv[2], 'utf8')); const all = process.argv.includes('--all');
const sp = R.splits ?? []; const name = P => P == null ? '?' : P < sp[0] ? 'earth' : P < sp[1] ? 'dive' : P < sp[2] ? 'desert-walk' : 'car-world';
const s = t => (t / 1000).toFixed(1).padStart(6) + ' s';
console.log(`${R.url}  profile ${R.profile} cpu ${R.cpu}x net ${R.net} netinfo ${R.netinfo ?? '-'}  pattern ${R.pattern}  ${R.seconds?.toFixed(0)} s, reached P=${R.steps?.at(-1)?.P}`);
console.log(`splits ${sp.map(x => x.toFixed(4)).join(' ')}   contexts ${R.ctxN}   program links ${R.links}`);
if (R.device) { const d = R.device, g = d.gpu ?? {}; console.log(`device ${d.model} · Android ${d.android} · ${d.chrome}\n  screen ${d.screen} @${d.dpr} viewport ${d.viewport} · ${d.cores} cores · ${d.memoryGB} GB · display ${d.rafHz} Hz (rAF ${d.rafMedianMs} ms) · net ${JSON.stringify(d.connection)}\n  GPU ${g.renderer} (${g.vendor}) maxTex ${g.maxTex} MSAA ${g.maxSamples} · parallel compile ${d.parallelCompile} · multi-draw ${d.multiDraw}`); }
if (R.siteProfile) { const q = R.siteProfile; console.log(`site profile (stored before this pass): tier ${q.tier} · score ${q.score} ms/MP/pass · refresh ${q.refreshHz} Hz · ${q.renderer} · measured ${q.at}`); }
console.log('\n-- timeline');
for (const e of R.ev) {
  if (e.k === 'longtask' && !all && e.ms < 200) continue; if (e.k === 'link-stall' && !all && e.ms < 50) continue;
  const d = Object.entries(e).filter(([k]) => !['t', 'P', 'k'].includes(k)).map(([k, v]) => `${k}=${v}`).join(' ');
  console.log(`${s(e.t)}  P=${String(e.P ?? '-').padEnd(8)} ${name(e.P).padEnd(11)} ${e.k.padEnd(11)} ${d}`);
}
const holds = R.ev.filter(e => e.k === 'hold-on' || e.k === 'hold-off');
let on = null, total = 0; const spans = [];
for (const e of holds) { if (e.k === 'hold-on') on = e; else if (on) { spans.push([on.t, e.t - on.t, on.P]); total += e.t - on.t; on = null; } }
console.log(`\n-- gate message: shown ${spans.length + (on ? 1 : 0)} times, ${s(total)} in all; spans (start, length, P): ${spans.map(([t, d, P]) => `${(t / 1000).toFixed(1)}+${(d / 1000).toFixed(1)}@${P}`).join('  ')}${on ? `  still on since ${(on.t / 1000).toFixed(1)}` : ''}`);
const byPath = new Map(); for (const r of R.resources) { const k = r.path.split('?')[0]; const a = byPath.get(k) ?? []; a.push(r); byPath.set(k, a); }
const rep = [...byPath].filter(([, a]) => a.length > 1);
console.log(`\n-- requests: ${R.resources.length}, ${(R.resources.reduce((a, r) => a + (r.transfer || 0), 0) / 1048576).toFixed(1)} MB over the network; same file asked more than once: ${rep.length}`);
for (const [k, a] of rep.slice(0, 20)) console.log(`   ${k}  x${a.length}  ${a.map(r => `${(r.start / 1000).toFixed(1)}s:${r.transfer ? (r.transfer / 1024).toFixed(0) + 'K' : 'cache'}`).join(' ')}`);
const big = R.resources.filter(r => (r.body || 0) > 200e3).sort((a, b) => a.start - b.start);
console.log('   big files (start → end, size):'); for (const r of big) console.log(`   ${s(r.start)} → ${s(r.end)}  ${((r.body || 0) / 1048576).toFixed(2)} MB  ${r.transfer ? '' : '(cache)'} ${r.path.split('?')[0]}`);
// frame times per stretch, before and after the last big download ended
const lastLoad = Math.max(0, ...big.map(r => r.end));
const pvsOn = R.ev.find(e => e.k === 'console' && /^\[pvs\] on/.test(e.s))?.t ?? Infinity;
const st = {}; for (const [t, dt, P] of R.frames) { const n = name(P); const k = n === 'car-world' ? `car-world ${t < pvsOn ? 'no table' : 'table on'}${t < lastLoad ? ', loading' : ''}` : `${n} ${t < lastLoad ? 'loading' : 'loaded'}`; (st[k] ??= []).push(dt); }
console.log(`\n-- frame intervals (ms) by stretch; "loading" = before the last big download ended (${s(lastLoad)})`);
for (const [k, a] of Object.entries(st)) { a.sort((x, y) => x - y); const q = f => a[Math.min(a.length - 1, Math.floor(f * a.length))];
  console.log(`   ${k.padEnd(20)} n=${String(a.length).padStart(5)}  median ${q(0.5)}  p95 ${q(0.95)}  max ${a.at(-1)}  >50ms ${a.filter(x => x > 50).length}  >100ms ${a.filter(x => x > 100).length}`); }
