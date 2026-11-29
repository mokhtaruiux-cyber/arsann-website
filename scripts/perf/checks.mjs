// Targeted before/after checks for individual fixes. Prints one JSON line per check.
// node scripts/perf/checks.mjs <siteBaseUrl> <check[,check…]> [--cpu N] [--out DIR]
//   siteBaseUrl e.g. http://localhost:3191/arsann-website/  (must end with /)
//   checks: fonts | rotate | hero | preload | actors | shots | step | surface
import { chromium } from '@playwright/test';
import fs from 'node:fs'; import path from 'node:path';
const args = process.argv.slice(2); const flag = (n, d) => { const i = args.indexOf('--' + n); return i < 0 ? d : args[i + 1]; };
const [base, list] = args; const checks = list.split(','); const cpu = +flag('cpu', 1); const OUT = path.resolve(flag('out', 'perf-results')); fs.mkdirSync(OUT, { recursive: true });
const tag = flag('tag', 'run'); const qs = flag('q', '');   // extra query string for every page, e.g. --q ?smooth=legacy
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--ignore-gpu-blocklist', '--enable-precise-memory-info'] });
const INSTR = path.join(path.dirname(new URL(import.meta.url).pathname), 'instrument.js');
const desk = { viewport: { width: 1728, height: 1117 }, deviceScaleFactor: 2 };
const phone = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true };
async function open(opts, { url = base + 'en/', ni = 'fast', instrument = true, throttle = cpu } = {}) {
  if (qs) url += (url.includes('?') ? '&' : '?') + qs.replace(/^\?/, '');
  const ctx = await browser.newContext(opts); if (instrument) await ctx.addInitScript({ path: INSTR });
  await ctx.addInitScript(v => { const c = v === 'slow' ? { effectiveType: '3g', downlink: 1.5, rtt: 300, saveData: false } : { effectiveType: '4g', downlink: 10, rtt: 50, saveData: false }; Object.defineProperty(navigator, 'connection', { configurable: true, get: () => ({ ...c, addEventListener() {}, removeEventListener() {} }) }); }, ni);
  const page = await ctx.newPage(); const cdp = await ctx.newCDPSession(page); if (throttle > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: throttle });
  const resp = []; page.on('response', r => resp.push({ url: r.url(), status: r.status() })); const cons = []; page.on('console', m => cons.push(m.type() + ': ' + m.text().slice(0, 180)));
  await page.goto(url, { waitUntil: 'domcontentloaded' }); return { ctx, page, cdp, resp, cons };
}
const ready = page => page.waitForFunction(() => !document.querySelector('.arsann-loader') && window.__scrollToTotal && document.querySelector('.s01-canvas')?.dataset.ready === 'true', null, { timeout: 120000 });
const totalP = page => page.evaluate(() => +(scrollY / Math.max(1, document.documentElement.scrollHeight - innerHeight)).toFixed(4));
const out = r => { console.log(JSON.stringify(r)); fs.appendFileSync(path.join(OUT, `checks_${tag}.jsonl`), JSON.stringify({ tag, ...r }) + '\n'); };

for (const check of checks) {
  if (check === 'fonts') for (const lang of ['en', 'ar']) {
    const { ctx, page, resp, cons } = await open(desk, { url: base + lang + '/', instrument: false }); await ready(page); await page.waitForTimeout(4000);
    out({ check, lang, failed: resp.filter(r => r.status >= 400).map(r => r.status + ' ' + r.url.replace(/^https?:\/\/[^/]+/, '')), preloadWarnings: cons.filter(c => /preload/i.test(c)).length, fontRequests: resp.filter(r => /\/fonts\//.test(r.url)).map(r => r.status + ' ' + r.url.split('/').pop()) }); await ctx.close();
  }
  if (check === 'rotate') {
    const { ctx, page } = await open(phone, { instrument: false }); await ready(page);
    const res = []; for (const p0 of [0.2, 0.5, 0.8]) { await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(800); await page.evaluate(x => window.__scrollToTotal(x), p0); await page.waitForTimeout(1500); const a = await totalP(page);
      await page.setViewportSize({ width: 844, height: 390 }); await page.waitForTimeout(1800); const b = await totalP(page); await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(1800); const c = await totalP(page); res.push({ p0, portrait: a, landscape: b, back: c, maxDelta: +Math.max(Math.abs(b - a), Math.abs(c - a)).toFixed(4) }); }
    await ctx.close();
    const d = await open({ viewport: { width: 1440, height: 900 } }, { instrument: false }); await ready(d.page); const dres = [];
    for (const p0 of [0.3, 0.7]) { await d.page.setViewportSize({ width: 1440, height: 900 }); await d.page.waitForTimeout(800); await d.page.evaluate(x => window.__scrollToTotal(x), p0); await d.page.waitForTimeout(1500); const a = await totalP(d.page); await d.page.setViewportSize({ width: 800, height: 900 }); await d.page.waitForTimeout(1800); const b = await totalP(d.page); await d.page.setViewportSize({ width: 1440, height: 700 }); await d.page.waitForTimeout(1800); const c = await totalP(d.page); dres.push({ p0, wide: a, narrow800: b, short700: c, maxDelta: +Math.max(Math.abs(b - a), Math.abs(c - a)).toFixed(4) }); }
    await d.ctx.close(); out({ check, phone: res, desktop: dres });
  }
  if (check === 'hero') for (const opts of [desk, phone]) {
    const ctx = await browser.newContext(opts); await ctx.addInitScript(() => { window.__h = []; const poll = () => { const a = document.getAnimations ? document.getAnimations().filter(x => x.animationName === 's01-word-rise') : []; const L = document.querySelector('.arsann-loader'); window.__h.push([Math.round(performance.now()), L ? (L.dataset.fading === 'true' ? 'fading' : 'shown') : 'gone', a.filter(x => x.playState === 'running').length, a.filter(x => x.playState === 'paused').length]); if (performance.now() < 9000) setTimeout(poll, 50); }; setTimeout(poll, 0); });
    const page = await ctx.newPage(); await page.goto(base + 'en/'); await page.waitForTimeout(9500); const h = await page.evaluate(() => window.__h);
    const firstRun = h.find(x => x[2] > 0), fadeAt = h.find(x => x[1] === 'fading'), goneAt = h.find(x => x[1] === 'gone' && h.indexOf(x) > 0), lastRun = [...h].reverse().find(x => x[2] > 0);
    out({ check, viewport: opts.viewport.width, firstRunningAt: firstRun?.[0] ?? null, loaderFadeAt: fadeAt?.[0] ?? null, loaderGoneAt: goneAt?.[0] ?? null, lastRunningAt: lastRun?.[0] ?? null, runningWhileLoaderShown: h.filter(x => x[1] === 'shown' && x[2] > 0).length, visibleEntrance: !!(lastRun && fadeAt && lastRun[0] > fadeAt[0]) }); await ctx.close();
  }
  if (check === 'preload') for (const ni of ['slow', 'fast']) {
    const { ctx, page, resp } = await open(phone, { ni, instrument: false }); await ready(page); await page.waitForTimeout(3000);
    const tex = await page.evaluate(() => performance.getEntriesByType('resource').filter(r => /textures\/scene01|basis_transcoder/.test(r.name)).map(r => ({ f: r.name.split('/').pop(), kb: Math.round((r.encodedBodySize || 0) / 1024), init: r.initiatorType })));
    const names = tex.map(t => t.f); const dup = names.filter((n, i) => names.indexOf(n) !== i);
    out({ check, netinfo: ni, files: tex, kb: tex.reduce((s, t) => s + t.kb, 0), duplicates: dup, unusedKtx2: ni === 'slow' ? tex.filter(t => /ktx2|transcoder/.test(t.f)).map(t => t.f) : [] }); await ctx.close();
  }
  if (check === 'actors') for (const opts of [desk, phone]) {
    const { ctx, page } = await open(opts); await ready(page); await page.waitForTimeout(800);
    await page.evaluate(() => { const A = window.__audit; A.lt = []; A.loaf = []; A.shader.stalls = []; A.shader.linkLog = []; A.upload.worst = []; A.upload.ms = 0; A.label = 'mount'; });
    await page.evaluate(() => window.__scrollToTotal(0.2)); await page.waitForFunction(() => document.querySelector('[data-glb-ready="true"]'), null, { timeout: 120000 }); await page.waitForTimeout(1500);
    const mount = await page.evaluate(() => { const A = window.__audit; return { lt: A.lt.map(l => l.ms), loafTop: A.loaf.filter(l => l.ms >= 50).map(l => ({ ms: l.ms, s: l.scripts.map(s => s.ms + ' ' + s.inv + ' ' + s.src).slice(0, 2) })), links: (A.shader.linkLog || []).length, stalls: Math.round(A.shader.stalls.reduce((s, x) => s + x.ms, 0)), surface: document.querySelector('[data-surface-hits]')?.dataset.surfaceHits ?? 'n/a' }; });
    await page.evaluate(() => { const A = window.__audit; A.lt = []; A.loaf = []; A.shader.stalls = []; A.shader.linkLog = []; A.upload.worst = []; A.label = 'visible'; A.start('visible'); });
    for (const p of [0.34, 0.36, 0.4, 0.46, 0.52, 0.6, 0.64]) { await page.evaluate(x => window.__scrollToTotal(x), p); await page.waitForTimeout(900); }
    const vis = await page.evaluate(() => { const A = window.__audit; A.stop(); const d = A.frames.map(f => f.dt); return { lt: A.lt.map(l => l.ms), links: (A.shader.linkLog || []).length, stalls: Math.round(A.shader.stalls.reduce((s, x) => s + x.ms, 0)), worstFrame: Math.round(Math.max(...d)), uploadWorst: A.upload.worst.slice(0, 3) }; });
    out({ check, viewport: opts.viewport.width, cpu, mount, visible: vis }); await ctx.close();
  }
  if (check === 'prep') for (const opts of [desk, phone]) {   // E1: every desert preparation stage, mount-time long tasks, first visible frames
    const { ctx, page } = await open(opts); await ready(page); await page.waitForTimeout(1500);
    await page.evaluate(() => { const A = window.__audit; A.lt = []; A.loaf = []; A.shader.stalls = []; A.shader.linkLog = []; A.upload.worst = []; A.upload.ms = 0; A.label = 'mount'; performance.clearMeasures(); A.start('mount'); });
    await page.evaluate(() => (window.__arsann?.jump ?? window.__scrollToTotal)(0.2)); await page.waitForFunction(() => document.querySelector('[data-glb-ready="true"]'), null, { timeout: 120000 }); await page.waitForTimeout(2500);
    const mount = await page.evaluate(() => { const A = window.__audit; A.stop(); const d = A.frames.map(f => f.dt); return { worstFrame: Math.round(Math.max(0, ...d)), framesOver50: d.filter(x => x > 50).length, longTasks: A.loaf.filter(l => l.ms >= 50).map(l => ({ ms: l.ms, s: l.scripts.slice(0, 2).map(x => x.ms + ' ' + x.inv) })), links: (A.shader.linkLog || []).map(l => l.name), stallMs: Math.round(A.shader.stalls.reduce((s, x) => s + x.ms, 0)), uploadsOver4ms: A.upload.worst.map(u => `${u.fn} ${u.ms}`) }; });
    await page.evaluate(() => { const A = window.__audit; A.lt = []; A.loaf = []; A.shader.stalls = []; A.shader.linkLog = []; A.upload.worst = []; A.label = 'visible'; A.start('visible'); });
    for (const p of [0.338, 0.36, 0.42, 0.5, 0.58, 0.64]) { await page.evaluate(x => (window.__arsann?.jump ?? window.__scrollToTotal)(x), p); await page.waitForTimeout(900); }
    const vis = await page.evaluate(() => { const A = window.__audit; A.stop(); const d = A.frames.map(f => f.dt); return { worstFrame: Math.round(Math.max(0, ...d)), framesOver50: d.filter(x => x > 50).length, longTasks: A.loaf.filter(l => l.ms >= 50).map(l => l.ms), links: (A.shader.linkLog || []).map(l => l.name), stallMs: Math.round(A.shader.stalls.reduce((s, x) => s + x.ms, 0)), uploadsOver4ms: A.upload.worst.map(u => `${u.fn} ${u.ms}`) }; });
    const stages = await page.evaluate(() => performance.getEntriesByType('measure').filter(m => m.name.startsWith('arsann:')).map(m => [m.name.slice(14), +m.duration.toFixed(1)]));
    const mem = await page.evaluate(() => window.__audit.gpuMem());
    const agg = {}; for (const [n, d] of stages) { const a = agg[n]; agg[n] = a === undefined ? d : typeof a === 'number' ? { max: Math.max(a, d), n: 2 } : { max: Math.max(a.max, d), n: a.n + 1 }; }   // repeated stages (slices, per-mesh): max and count
    out({ check, viewport: opts.viewport.width, cpu, stages: agg, mount, visible: vis, gpuMB: mem }); await ctx.close();
  }
  if (check === 'surface') { // baked surface hits vs live ray casts in the real browser pipeline
    const { ctx, page, cons } = await open(desk, { url: base + 'en/?surfacecheck=1', instrument: false }); await ready(page); await page.evaluate(() => window.__scrollToTotal(0.2));
    await page.waitForFunction(() => document.querySelector('[data-glb-ready="true"]'), null, { timeout: 120000 }); await page.waitForTimeout(500);
    out({ check, mode: await page.evaluate(() => document.querySelector('[data-surface-hits]')?.dataset.surfaceHits), report: await page.evaluate(() => window.__surfaceCheck ?? null), console: cons.filter(c => /surface/i.test(c)) }); await ctx.close();
  }
  if (check === 'shots') for (const [name, opts] of [['desk', desk], ['phone', phone]]) for (const lang of ['en', 'ar']) {
    if (name === 'phone' && lang === 'ar') continue;
    const { ctx, page } = await open(opts, { url: base + lang + '/', instrument: false }); await ready(page); await page.waitForTimeout(1500); const dir = path.join(OUT, `shots_${tag}`, `${name}_${lang}`); fs.mkdirSync(dir, { recursive: true });
    for (const p of [0, 0.13, 0.26, 0.31, 0.36, 0.5, 0.58, 0.64, 0.72, 0.97]) { await page.evaluate(x => window.__scrollToTotal(x), p); await page.waitForTimeout(2600); await page.screenshot({ path: path.join(dir, `P${String(Math.round(p * 100)).padStart(3, '0')}.png`) }); }
    out({ check, name, lang, dir }); await ctx.close();
  }
  if (check === 'step') { // response of the published camera progress to one wheel notch (desktop) — needs window.__arsann.progress()
    const { ctx, page } = await open({ viewport: { width: 1440, height: 900 } }, { instrument: false }); await ready(page); await page.evaluate(() => window.__scrollToTotal(0.1)); await page.waitForTimeout(2500);
    const has = await page.evaluate(() => typeof window.__arsann?.progress === 'function');
    if (!has) { out({ check, error: 'no window.__arsann.progress()' }); await ctx.close(); continue; }
    await page.mouse.move(720, 450); await page.evaluate(() => { window.__step = { p0: window.__arsann.progress(), log: [], tw: null }; addEventListener('wheel', e => { if (window.__step.tw === null) { window.__step.tw = performance.now(); window.__step.ts = e.timeStamp; } }, { capture: true, passive: true }); const f = () => { const s = window.__step; s.log.push([performance.now(), window.__arsann.progress() - s.p0]); if (s.log.length < 240) requestAnimationFrame(f); }; requestAnimationFrame(f); });
    for (let k = 0; k < 3; k++) { await page.mouse.wheel(0, 100); await page.waitForTimeout(16); } await page.waitForTimeout(4200);
    const r = await page.evaluate(() => { const s = window.__step; return s.log.filter(([t]) => t >= s.tw).map(([t, v]) => [t - s.tw, v]); }); const skew = await page.evaluate(() => Math.round(window.__step.tw - window.__step.ts));
    const fin = r[r.length - 1][1]; const tAt = q => { const x = r.find(([, v]) => Math.abs(v) >= Math.abs(fin) * q); return x ? Math.round(x[0]) : null; };
    out({ check, input: "3 real wheel notches x 100px (CDP)", eventTimestampSkewMs: skew, finalDelta: +fin.toFixed(5), t10: tAt(0.1), t50: tAt(0.5), t95: tAt(0.95), t99: tAt(0.99) }); await ctx.close();
  }
}
await browser.close();
