// Phase 0 desktop runner (ARS-119): drives the diagnostics panel's benchmark API (window.__perfBench) in Chrome on this Mac.
// Needs a diagnostics build: PERF=1 scripts/perf/build.sh <label>
//
// node scripts/perf/phase0-desktop.mjs <buildDir> <task> [--view desk|desk1x|phone|phonel] [--perf "noshadows,res=0.5"] [--uncapped] [--headed] [--out DIR]
//   task: smoke | checkpoints | all-checkpoints | pass-normal | pass-fast | pass-reverse | soak:<minutes> | matrix:quick | matrix:full | overhead
//         | visual (needs STUDIO=1 PERF=1 build: frozen ambient clock, one PNG per checkpoint; --lang en|ar)
//   --uncapped  vsync and the frame-rate limit off: frame time then shows the real cost instead of being held at the display rate
// Results: <out>/phase0_<task>_<view>_<config>.json (default out: perf-results/desktop)
import { chromium } from '@playwright/test';
import { spawn } from 'node:child_process';
import fs from 'node:fs'; import path from 'node:path'; import net from 'node:net';

const args = process.argv.slice(2); const flag = (n, d = null) => { const i = args.indexOf('--' + n); return i < 0 ? d : (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true); };
const [buildDir, task = 'smoke'] = args.filter((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1].startsWith('--') && !['--uncapped', '--headed'].includes(args[i - 1])));
const view = flag('view', 'desk'); const cfg = flag('perf', ''); const OUT = path.resolve(flag('out', 'perf-results/desktop')); fs.mkdirSync(OUT, { recursive: true });
const VIEWS = { desk: { viewport: { width: 1512, height: 982 }, deviceScaleFactor: 2 }, desk1x: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
  phone: { viewport: { width: 393, height: 851 }, deviceScaleFactor: 2.75, isMobile: true, hasTouch: true },
  phonel: { viewport: { width: 851, height: 393 }, deviceScaleFactor: 2.75, isMobile: true, hasTouch: true } };   // ARS-121: phone in landscape
const here = path.dirname(new URL(import.meta.url).pathname);
const port = await new Promise(r => { const s = net.createServer(); s.listen(0, () => { const p = s.address().port; s.close(() => r(p)); }); });
const server = spawn('node', [path.join(here, 'serve.mjs'), path.resolve(buildDir), String(port)], { env: { ...process.env, PERF_UPLOAD_DIR: path.join(OUT, 'uploads') }, stdio: 'ignore' });
await new Promise(r => setTimeout(r, 600));
const launchArgs = ['--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu-rasterization', '--enable-precise-memory-info', ...(flag('uncapped') ? ['--disable-gpu-vsync', '--disable-frame-rate-limit'] : [])];
const browser = await chromium.launch({ channel: 'chrome', headless: !flag('headed'), args: launchArgs });
const ctx = await browser.newContext(VIEWS[view]);
await ctx.addInitScript(() => { try { localStorage.setItem('studio-open', '0'); } catch { /* ignore */ } Object.defineProperty(navigator, 'connection', { configurable: true, get: () => ({ effectiveType: '4g', downlink: 10, rtt: 50, saveData: false, addEventListener() {}, removeEventListener() {} }) }); });
const page = await ctx.newPage(); const errors = [];
page.on('pageerror', e => errors.push('pageerror: ' + e.message)); page.on('console', m => { if (['error', 'warning'].includes(m.type())) errors.push(m.type() + ': ' + m.text().slice(0, 240)); });
const lang = flag('lang', 'en'); const base = `http://localhost:${port}/arsann-website/${lang}/`;
const open = async (perf, hud = '1') => {
  const q = new URLSearchParams(); if (hud) q.set('hud', hud); if (perf) q.set('perf', perf); if (flag('p1')) q.set('p1', flag('p1')); if (flag('p3')) q.set('p3', flag('p3')); if (flag('p12')) q.set('p12', flag('p12'));   // 2026-12-21: e.g. --p12 -materials (the world without the materials library)   // ARS-120 Phase 1 / ARS-122 Phase 3 switches
  if (flag('quality')) q.set('quality', flag('quality')); if (flag('profile')) q.set('profile', flag('profile')); if (flag('qaa')) q.set('qaa', flag('qaa'));   // ARS-121 presets
  await page.goto(base + '?' + q, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction(() => !document.querySelector('.arsann-loader') && document.querySelector('.s01-canvas')?.dataset.ready === 'true', null, { timeout: 120000 });
  if (hud === '1') await page.waitForFunction(() => window.__perfBench, null, { timeout: 30000 });
  await page.waitForTimeout(2500);
};
const save = (name, data) => { const f = path.join(OUT, `phase0_${name}_${view}${flag('uncapped') ? '_uncapped' : ''}_${(cfg || 'baseline').replace(/[^a-z0-9.=-]+/gi, '_')}${flag('p1') ? '_p1' + String(flag('p1')).replace(/[^a-z0-9]+/gi, '_') : ''}${flag('quality') ? '_q' + flag('quality') : ''}${flag('qaa') ? '_aa' + flag('qaa') : ''}${flag('tag') ? '_' + flag('tag') : ''}.json`); fs.writeFileSync(f, JSON.stringify(data, null, 1)); console.log('saved', path.relative(process.cwd(), f)); };
const info = async () => page.evaluate(() => ({ device: window.__perfCollector.device(), snapshot: window.__perfCollector.snapshot() }));
const T0 = Date.now();
try {
  if (task === 'smoke') {
    await open(cfg);
    const r = await page.evaluate(() => window.__perfBench.checkpoints(['earth-cities', 'horse-close', 'car-overview'], { measureMs: 2500 }));
    await page.screenshot({ path: path.join(OUT, `smoke_${view}.png`) });
    save('smoke', { ...(await info()), run: r, errors });
  } else if (task === 'checkpoints' || task === 'all-checkpoints') {
    await open(cfg);
    const ids = task === 'checkpoints' ? undefined : await page.evaluate(() => window.__perfBench.CHECKPOINTS.map(c => c.id));
    const r = await page.evaluate(i => window.__perfBench.checkpoints(i), ids);
    save(task, { ...(await info()), run: r, errors });
  } else if (task === 'earthreturn') {
    // ARS-120 item 2: the reader goes back up to the Earth just after the car scene is built (its warm-up, later stages and mirror capture
    // still to come). Measures the Earth for 8 s: the car should do no GPU work there with Phase 1 on.
    await open(cfg);
    await page.evaluate(async () => { const b = window.__perfBench; await b.measure(b.CHECKPOINTS.find(c => c.id === 'horse-wide'), { settleMs: 300, measureMs: 300 }); });
    await page.waitForFunction(() => window.__car, null, { timeout: 120000 });
    const r = await page.evaluate(async () => { const b = window.__perfBench; return b.measure(b.CHECKPOINTS.find(c => c.id === 'earth-cities'), { settleMs: 200, measureMs: 8000 }); });
    save('earthreturn', { ...(await info()), run: { results: [r] }, errors });
  } else if (task.startsWith('pass-')) {
    await open(cfg); const r = await page.evaluate(k => window.__perfBench.pass(k), task.slice(5)); save(task, { ...(await info()), run: r, errors });
  } else if (task.startsWith('soak:')) {
    await open(cfg); const r = await page.evaluate(m => window.__perfBench.soak(m), +task.slice(5)); save('soak', { ...(await info()), run: r, errors });
  } else if (task.startsWith('matrix:')) {
    const kind = task.slice(7); await open('');
    const n = await page.evaluate(k => window.__perfBench.MATRIX[k].length, kind);
    await page.evaluate(k => { setTimeout(() => window.__perfBench.startMatrix(k), 50); }, kind);   // it navigates: return first
    // the matrix reloads the page once per configuration; its last page uploads the report to the server
    const up = path.join(OUT, 'uploads'); const before = new Set(fs.existsSync(up) ? fs.readdirSync(up) : []);
    const deadline = Date.now() + n * 240000;
    // progress saves (matrixInProgress, one file overwritten per configuration) also land there: wait for the final report
    const final = f => { try { const d = JSON.parse(fs.readFileSync(f, 'utf8')); return (d.results ?? []).some(r => String(r.kind).startsWith('matrix')) ? d : null; } catch { return null; } };
    while (Date.now() < deadline) { await new Promise(r => setTimeout(r, 5000)); const now = fs.existsSync(up) ? fs.readdirSync(up).filter(f => !before.has(f)) : [];
      const done = now.map(f => final(path.join(up, f))).find(Boolean); if (done) { save(task.replace(':', '-'), { ...done, errors }); break; } }
  } else if (task === 'carworld') {
    // ARS-120: what the car world draws at each car view, and how much of it can be seen (window.__perfVis.carAudit, occlusion queries)
    await open(cfg);
    const ids = ['handoff-desert-car', 'car-drive', 'car-overview', 'car-garage', 'paid', 'hardware', 'ticketless', 'ev'];
    await page.evaluate(async () => { const b = window.__perfBench; await b.measure(b.CHECKPOINTS.find(c => c.id === 'car-drive'), { settleMs: 500, measureMs: 500 }); });
    await page.waitForFunction(() => window.__car, null, { timeout: 120000 });
    await page.evaluate(() => window.__car.complete);   // all stages, mirrors captured
    const views = [];
    for (const id of ids) {
      const m = await page.evaluate(async i => { const b = window.__perfBench; return b.measure(b.CHECKPOINTS.find(c => c.id === i), { settleMs: 1500, measureMs: 1500, amp: 0 }); }, id);
      const a = await page.evaluate(() => window.__perfVis.carAudit());
      views.push({ id, fps: m.fps, audit: a }); console.log(id, JSON.stringify(a.triangles), a.objects);
    }
    save('carworld', { ...(await info()), inventory: await page.evaluate(() => window.__perfVis.rendererInventory()), views, errors });
  } else if (task === 'profile') {
    // ARS-121: run the device profile (benchmark) in this browser; needs --quality auto (add --profile fresh to ignore the cache)
    await open(cfg);
    const p = await page.waitForFunction(() => window.__arsannProfile, null, { timeout: 30000 }).then(h => h.jsonValue());
    console.log(`profile: tier ${p.tier}, score ${p.score} ms/MP/pass (${p.passes} passes, bench ${p.benchMs} ms), refresh ${p.refreshHz} Hz, ${p.renderer}`);
    save('profile', { ...(await info()), profile: p, errors });
  } else if (task === 'pvs') {
    // ARS-120 item 5 (proof of concept): visible set of every half film frame (window.__perfVis.computePvs). Output: <out>/pvs/pvs-car.json,
    // derived data for test build copies only (served at /experimental/pvs-car.json; never in public/)
    await open(cfg);
    await page.evaluate(async () => { const b = window.__perfBench; await b.measure(b.CHECKPOINTS.find(c => c.id === 'car-drive'), { settleMs: 500, measureMs: 500 }); });
    await page.waitForFunction(() => window.__car, null, { timeout: 120000 });
    // ARS-154: --aspect 0.75 makes the portrait table (camera 3:4, query 1620x2160: the same angular resolution as the 16:9 table's 3840x2160)
    const aspect = +flag('aspect', 16 / 9), qh = 2160, qw = Math.round(qh * aspect);
    const t = await page.evaluate(o => window.__perfVis.computePvs({ step: 0.5, ...o }), { w: qw, h: qh, aspect });
    if (t.error) throw new Error(t.error);
    fs.mkdirSync(path.join(OUT, 'pvs'), { recursive: true }); fs.writeFileSync(path.join(OUT, 'pvs', aspect < 1 ? 'pvs-car-portrait.json' : 'pvs-car.json'), JSON.stringify(t));
    const never = t.runs.filter(r => !r.length).length;
    console.log(`pvs: ${t.samples} samples, ${t.ids.length} ids (${never} never visible), ${t.ms} ms, version ${t.version}, ${(JSON.stringify(t).length / 1024).toFixed(0)} KB`);
  } else if (task === 'visual') {
    // Phase 0 visual baseline: every scene-local checkpoint with the ambient clock frozen at AMBIENT_REF (12 s), panel hidden. Not a golden
    // reference (those are approved separately and are not replaced); it is the record of what Phase 0 measured.
    await open(cfg); const dir = path.join(OUT, 'visual', `${view}_${lang}${flag('p1') ? '_p1' + String(flag('p1')).replace(/[^a-z0-9]+/gi, '_') : ''}${flag('quality') ? '_q' + flag('quality') : ''}${flag('qaa') ? '_aa' + flag('qaa') : ''}`); fs.mkdirSync(dir, { recursive: true });
    const cps = await page.evaluate(() => window.__perfBench.CHECKPOINTS.map(c => c.id)); const shots = [];
    for (const id of cps) {
      await page.evaluate(async i => { window.__studio.freeze(12); const cp = window.__perfBench.CHECKPOINTS.find(c => c.id === i); return window.__perfBench.measure(cp, { settleMs: 2500, measureMs: 100, amp: 0 }); }, id);
      await page.evaluate(i => { const b = window.__perfBench; window.__arsann.jump(b.storyP(b.CHECKPOINTS.find(c => c.id === i))); document.getElementById('arsann-perf')?.style.setProperty('display', 'none'); }, id);
      await page.waitForTimeout(900);
      const file = path.join(dir, `${id}.png`); await page.screenshot({ path: file });
      await page.evaluate(() => document.getElementById('arsann-perf')?.style.removeProperty('display'));
      const P = await page.evaluate(() => window.__arsann.progress());
      shots.push({ id, file: path.relative(OUT, file), P: +P.toFixed(5), sha256: (await import('node:crypto')).createHash('sha256').update(fs.readFileSync(file)).digest('hex') });
      console.log(id, P.toFixed(4));
    }
    save(`visual_${lang}`, { ...(await info()), ambientFrozenAt: 12, shots, errors });
  } else if (task === 'overhead') {
    // instrumentation cost: the same checkpoint movement measured by a bare rAF probe with the collector off (?hud absent) and on (?hud=1)
    const probe = async () => page.evaluate(async () => {
      const cps = { 'earth-cities': 0.13352, 'horse-close': 0.26426, 'car-overview': 0.44052 }; const out = {};   // desktop layout story P (bench.storyP)
      for (const [id, P0] of Object.entries(cps)) {
        const t0 = performance.now(); let raf = 0; const jump = window.__arsann.jump; const step = () => { jump(P0 + 0.0025 * Math.sin(2 * Math.PI * (performance.now() - t0) / 2000)); raf = requestAnimationFrame(step); }; step();
        await new Promise(r => setTimeout(r, id === 'earth-cities' ? 4000 : 12000));   // the desert and car load on first arrival
        const dts = []; let last = performance.now(); const until = last + 4000;
        await new Promise(r => { const f = t => { dts.push(t - last); last = t; if (t < until) requestAnimationFrame(f); else r(); }; requestAnimationFrame(f); });
        cancelAnimationFrame(raf); dts.sort((a, b) => a - b); out[id] = { frames: dts.length, mean: +(dts.reduce((a, b) => a + b, 0) / dts.length).toFixed(2), p50: +dts[Math.floor(dts.length / 2)].toFixed(2), p95: +dts[Math.floor(dts.length * 0.95)].toFixed(2) };
      } return out; });
    await open(cfg, ''); const off = await probe(); await open(cfg, '1'); await page.evaluate(() => document.getElementById('arsann-perf')?.style.setProperty('display', 'none')); const onHidden = await probe();
    await page.evaluate(() => document.getElementById('arsann-perf')?.style.removeProperty('display')); const onVisible = await probe();
    save('overhead', { collectorOff: off, collectorOnPanelHidden: onHidden, collectorOnPanelVisible: onVisible, errors });
  }
} finally { console.log(`${task} ${view}: ${((Date.now() - T0) / 1000).toFixed(0)} s, ${errors.length} console errors/warnings`); if (errors.length) console.log(errors.slice(0, 8).join('\n')); await browser.close(); server.kill(); }
