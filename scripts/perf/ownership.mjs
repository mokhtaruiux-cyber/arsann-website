// Slice D acceptance: application frame ownership and actual rendering work, per scenario. node scripts/perf/ownership.mjs <url> <label> [--out DIR]
// Scenarios: Earth idle (ambient animation), desert dive idle (ambient), heritage idle (static), car idle (static), a forward wheel segment, hidden-tab resume.
import { chromium } from '@playwright/test';
import fs from 'node:fs'; import path from 'node:path';
const [url, label = 'run'] = process.argv.slice(2); const oi = process.argv.indexOf('--out'); const OUT = path.resolve(oi > 0 ? process.argv[oi + 1] : 'perf-results'); fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } }); await ctx.addInitScript({ path: path.join(path.dirname(new URL(import.meta.url).pathname), 'instrument.js') });
await ctx.addInitScript(() => { Object.defineProperty(navigator, 'connection', { configurable: true, get: () => ({ effectiveType: '4g', downlink: 10, rtt: 50, saveData: false, addEventListener() {}, removeEventListener() {} }) }); });
const page = await ctx.newPage();
await page.goto(url); await page.waitForFunction(() => !document.querySelector('.arsann-loader') && window.__scrollToTotal && document.querySelector('.s01-canvas')?.dataset.ready === 'true', null, { timeout: 120000 });
await page.evaluate(() => window.__scrollToTotal(0.2)); await page.waitForFunction(() => document.querySelector('[data-glb-ready="true"]'), null, { timeout: 90000 });
const jump = p => page.evaluate(x => (window.__arsann?.jump ?? window.__scrollToTotal)(x), p);
const measure = async (name, fn) => {
  await page.evaluate(() => { window.__engine?.resetStats(); window.__audit.start('own'); });
  await fn();
  return page.evaluate(n => { const A = window.__audit; A.stop(); const fr = A.frames.slice(5); const ctxs = {}; fr.forEach(f => Object.entries(f.dr).forEach(([k, v]) => { (ctxs[k] ||= { framesDrawing: 0 }); if (v > 0) ctxs[k].framesDrawing++; }));
    const e = window.__engine?.stats(); const dts = fr.map(f => f.dt).sort((a, b) => a - b);
    return { scenario: n, frames: fr.length, rafCallbacksPerFrame: +(fr.reduce((s, f) => s + f.raf, 0) / Math.max(1, fr.length)).toFixed(2), contextsDrawing: Object.fromEntries(Object.entries(ctxs).map(([k, v]) => [k, `${v.framesDrawing}/${fr.length}`])), p95: dts[Math.floor(dts.length * .95)]?.toFixed(1), worst: dts[dts.length - 1]?.toFixed(1),
      engine: e ? { frames: e.frames, renderers: e.renderers, phaseMs: Object.fromEntries(Object.entries(e.phaseMs).map(([k, v]) => [k, +v.toFixed(2)])), tasks: e.tasks, legacy: e.legacy } : null }; }, name);
};
const rows = [];
rows.push(await measure('earth idle (P=0.05, ambient)', async () => { await jump(0.05); await page.waitForTimeout(3000); }));
rows.push(await measure('dive idle (P=0.38, ambient clouds/arcs)', async () => { await jump(0.38); await page.waitForTimeout(3000); }));
rows.push(await measure('heritage idle (P=0.55, static)', async () => { await jump(0.55); await page.waitForTimeout(3000); }));
rows.push(await measure('car idle (P=0.85, static)', async () => { await jump(0.85); await page.waitForTimeout(3000); }));
rows.push(await measure('jump back car → Earth (P=0.85→0.05)', async () => { await jump(0.85); await page.waitForTimeout(800); await jump(0.05); await page.waitForTimeout(1500); }));
rows.push(await measure('forward wheel segment (P=0.25→)', async () => { await jump(0.25); await page.mouse.move(700, 450); for (let i = 0; i < 160; i++) { await page.mouse.wheel(0, 60); await page.waitForTimeout(16); } await page.waitForTimeout(800); }));
// hidden tab: ambient clock and frame probe after resume
await jump(0.05); await page.waitForTimeout(800);
const before = await page.evaluate(() => ({ ambient: window.__engine?.ambient() ?? null, t: performance.now() }));
const cdp = await ctx.newCDPSession(page); await page.evaluate(() => { window.__vis = 0; document.addEventListener('visibilitychange', () => window.__vis++); });
await cdp.send('Page.setWebLifecycleState', { state: 'frozen' }); await new Promise(r => setTimeout(r, 3000)); await cdp.send('Page.setWebLifecycleState', { state: 'active' }); await page.waitForTimeout(600);
const after = await page.evaluate(() => ({ ambient: window.__engine?.ambient() ?? null, t: performance.now(), hidden: window.__engine?.stats().hidden, resumes: window.__engine?.stats().resumes, recon: window.__recon?.stats?.() }));
rows.push({ scenario: 'page frozen 3 s (CDP lifecycle) then resumed', wallSeconds: +((after.t - before.t) / 1000).toFixed(2), ambientAdvance: before.ambient === null ? null : +(after.ambient - before.ambient).toFixed(3), hiddenEvents: after.hidden, earthProbeMaxFrameMs: after.recon?.maxMs });
fs.writeFileSync(path.join(OUT, `ownership_${label}.json`), JSON.stringify(rows, null, 1));
for (const r of rows) console.log(label, JSON.stringify(r));
await browser.close();
