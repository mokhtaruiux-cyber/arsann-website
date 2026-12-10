// Phase 0 (ARS-119): print Markdown tables from diagnostics result files (phone uploads or desktop runs).
// node scripts/perf/phase0-table.mjs <file.json> [...]
import fs from 'node:fs'; import path from 'node:path';
const f2 = v => v == null || Number.isNaN(v) ? '–' : typeof v === 'number' ? (Number.isInteger(v) ? String(v) : v.toFixed(1)) : String(v);
const own = c => (c.renderers ?? []).find(r => r.id === c.renderer) ?? {};
const hidden = c => (c.renderers ?? []).reduce((a, r) => a + (r.framesDrawnHidden ?? 0), 0);
function checkpoints(list) {
  console.log('| checkpoint | fps | frame p50 | p95 | p99 | max | dropped % | >50 ms | main p95 | draw cpu p95 | GPU p50 | calls | tris (M) | buffer | hidden draws | LoAF blocking ms | shader links |');
  console.log('|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|');
  for (const c of list) {
    if (c.skipped) { console.log(`| ${c.id} | skipped: ${c.skipped} |`); continue; }
    const r = own(c); const flag = c.valid === false || c.pageHiddenMs ? ` ⚠ paused ${c.pageHiddenMs ?? ''} ms` : c.frames === 0 ? ' ⚠ no frames' : '';
    console.log(`| ${c.id}${flag} | ${f2(c.fps)} | ${f2(c.frameMs?.p50)} | ${f2(c.frameMs?.p95)} | ${f2(c.frameMs?.p99)} | ${f2(c.frameMs?.max)} | ${f2(c.droppedPct)} | ${f2(c.longFrames?.over50)} | ${f2(c.appMainThreadMs?.p95)} | ${f2(r.cpuSubmitMs?.p95)} | ${r.gpuMs?.source === 'timer-query' ? f2(r.gpuMs.p50) : 'n/a'} | ${f2(r.drawCalls)} | ${f2((r.triangles ?? 0) / 1e6)} | ${r.drawingBuffer ?? '–'} @${r.pixelRatio ?? '–'} | ${hidden(c)} | ${f2(c.longAnimationFrames?.blockingMs)} | ${f2(c.programsLinked)} |`);
  }
}
function matrix(m) {
  const ids = m.runs[0].checkpoints.map(c => c.id);
  console.log(`| config (frame mean ms, Δ% vs first baseline) | ${ids.join(' | ')} |`); console.log(`|---|${ids.map(() => '---').join('|')}|`);
  for (const k of m.comparison) console.log(`| ${k.config || 'baseline'} | ${ids.map(id => { const c = k.checkpoints.find(x => x.id === id); return !c || c.invalid ? '⚠' : `${f2(c.frameMean)} (${c.deltaFramePct == null ? '–' : (c.deltaFramePct > 0 ? '+' : '') + c.deltaFramePct}%)`; }).join(' | ')} |`);
  console.log(); console.log(`| config (draw-submit cpu p95 ms of the checkpoint renderer) | ${ids.join(' | ')} |`); console.log(`|---|${ids.map(() => '---').join('|')}|`);
  for (const r of m.runs) console.log(`| ${r.config || 'baseline'} | ${ids.map(id => { const c = r.checkpoints.find(x => x.id === id); return c ? f2(own(c).cpuSubmitMs?.p95) : '–'; }).join(' | ')} |`);
}
for (const file of process.argv.slice(2)) {
  const d = JSON.parse(fs.readFileSync(file, 'utf8')); console.log(`\n### ${path.basename(file)}\n`);
  if (d.device) console.log(`${d.device.gpu} · ${d.device.viewport} @${d.device.dpr} · ${d.device.cores} cores · refresh ${d.device.refreshIntervalMs} ms · timer query ${d.device.timerQuery} · parallel compile ${d.device.parallelCompile}\n`);
  const results = [...(d.results ?? []), ...(d.run ? [d.run] : [])];
  if (d.inProgress?.items?.length) results.push({ kind: `${d.inProgress.kind} (in progress: ${d.inProgress.status})`, results: d.inProgress.items });
  if (d.matrixInProgress) results.push({ kind: `matrix ${d.matrixInProgress.done}/${d.matrixInProgress.of}`, comparison: d.matrixInProgress.comparison, runs: d.matrixInProgress.runs });
  for (const r of results) {
    console.log(`**${r.kind ?? 'run'}** ${r.config ? `· ${r.config}` : ''}\n`);
    if (r.results) checkpoints(r.results);
    if (r.comparison && r.runs?.length) matrix(r);
    if (r.overall) { console.log(`overall: fps ${f2(r.overall.fps)}, p95 ${f2(r.overall.frameMs.p95)} ms, dropped ${f2(r.overall.droppedPct)} %, story behind scroll ${r.storyBehindScrollMs} ms`); for (const s of r.perScene ?? []) console.log(`- ${s.scene}: fps ${f2(s.fps)}, p95 ${f2(s.frameMs.p95)}, max ${f2(s.frameMs.max)}, dropped ${f2(s.droppedPct)} %`); for (const h of r.handoffs ?? []) console.log(`- hand-off ${h.id}: max ${f2(h.frameMs.max)} ms, p95 ${f2(h.frameMs.p95)}`); console.log(`- hitches >50 ms: ${r.hitches?.length ?? 0}`); }
    if (r.windows) { console.log(`soak ${r.checkpoint}: first minute ${r.firstMinuteFps} fps → last minute ${r.lastMinuteFps} fps (${r.degradationPct} %)`); }
    console.log();
  }
  if (d.errors?.length) console.log('errors:', d.errors.map(e => String(typeof e === 'string' ? e : e.text ?? '').split('\n')[0]).join(' | '));
}
