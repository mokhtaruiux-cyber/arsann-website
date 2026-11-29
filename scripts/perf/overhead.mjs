// ARSANN Studio overhead (S0 gate: frame time with Studio closed within ±2% of production).
// node scripts/perf/overhead.mjs <prodBaseUrl> <studioBaseUrl> [--reps 3] [--out file.json]
// vsync off + frame-rate limit off, desktop 2×. Workload per config: 6 s idle on the Earth arcs (renders every frame: ambient animation),
// then 6 s of continuous programmatic scrolling 0.30 → 0.70 (Earth → dive → heritage). Reported: frames per second and main-thread task time per frame
// (CDP Performance.getMetrics TaskDuration / frames). Configs alternate in order every repetition.
import { chromium } from '@playwright/test'; import fs from 'node:fs';
const args = process.argv.slice(2); const flag = (n, d) => { const i = args.indexOf('--' + n); return i < 0 ? d : args[i + 1]; };
const [prod, studio] = args; const reps = +flag('reps', 3);
const CONFIGS = [['production', prod, null], ['studio-closed', studio, '0'], ['studio-open', studio, '1']];
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--ignore-gpu-blocklist', '--disable-gpu-vsync', '--disable-frame-rate-limit'] });
const rows = [];
for (let r = 0; r < reps; r++) for (const [name, base, open] of (r % 2 ? [...CONFIGS].reverse() : CONFIGS)) {
  const ctx = await browser.newContext({ viewport: { width: 1728, height: 1117 }, deviceScaleFactor: 2 });
  await ctx.addInitScript(o => { if (o !== null) try { localStorage.setItem('studio-open', o); } catch { /* */ } Object.defineProperty(navigator, 'connection', { configurable: true, get: () => ({ effectiveType: '4g', downlink: 10, rtt: 50, saveData: false, addEventListener() {}, removeEventListener() {} }) }); }, open);
  const page = await ctx.newPage(); const cdp = await ctx.newCDPSession(page); await cdp.send('Performance.enable');
  await page.goto(base + 'en/'); await page.waitForFunction(() => !document.querySelector('.arsann-loader') && window.__scrollToTotal && document.querySelector('.s01-canvas')?.dataset.ready === 'true', null, { timeout: 120000 });
  await page.waitForTimeout(4000); await page.evaluate(() => window.__scrollToTotal(0.2)); await page.waitForFunction(() => document.querySelector('[data-glb-ready="true"]'), null, { timeout: 120000 });
  for (const p of [0.36, 0.5, 0.64, 0.22]) { await page.evaluate(x => window.__scrollToTotal(x), p); await page.waitForTimeout(1500); }   // warm every program once
  const m = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(x => [x.name, x.value]));
  const count = () => page.evaluate(() => new Promise(res => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 6000) requestAnimationFrame(f); else res({ n, ms: performance.now() - t0 }); }; requestAnimationFrame(f); }));
  const m0 = await m(); const idle = await count(); const m1 = await m();
  const scroll = await page.evaluate(() => new Promise(res => { let n = 0; const t0 = performance.now(); const f = () => { n++; const t = performance.now() - t0; window.__scrollToTotal(0.30 + 0.40 * Math.min(1, t / 6000)); if (t < 6000) requestAnimationFrame(f); else res({ n, ms: t }); }; requestAnimationFrame(f); }));
  const m2 = await m();
  const row = { rep: r + 1, config: name, idleFps: +(idle.n / idle.ms * 1000).toFixed(1), idleTaskMsPerFrame: +((m1.TaskDuration - m0.TaskDuration) * 1000 / idle.n).toFixed(3),
    scrollFps: +(scroll.n / scroll.ms * 1000).toFixed(1), scrollTaskMsPerFrame: +((m2.TaskDuration - m1.TaskDuration) * 1000 / scroll.n).toFixed(3), studio: await page.evaluate(() => !!window.__studio) };
  rows.push(row); console.log(JSON.stringify(row)); await ctx.close();
}
await browser.close();
const out = flag('out', null); if (out) fs.writeFileSync(out, JSON.stringify(rows, null, 1));
const med = a => a.sort((x, y) => x - y)[Math.floor((a.length - 1) / 2)];
for (const [name] of CONFIGS) { const rs = rows.filter(r => r.config === name); console.log(name.padEnd(14), 'idle fps', med(rs.map(r => r.idleFps)), 'task ms/frame', med(rs.map(r => r.idleTaskMsPerFrame)), '| scroll fps', med(rs.map(r => r.scrollFps)), 'task ms/frame', med(rs.map(r => r.scrollTaskMsPerFrame))); }
