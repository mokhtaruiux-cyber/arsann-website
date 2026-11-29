// Frame cost with vsync off: how much headroom each scene has. node uncapped.mjs <url> <dpr> <w> <h>
import { chromium } from '@playwright/test';
const [url, dpr = '2', w = '1728', h = '1117'] = process.argv.slice(2);
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--ignore-gpu-blocklist', '--disable-gpu-vsync', '--disable-frame-rate-limit'] });
const ctx = await browser.newContext({ viewport: { width: +w, height: +h }, deviceScaleFactor: +dpr }); const page = await ctx.newPage();
await page.goto(url); await page.waitForFunction(() => !document.querySelector('.arsann-loader') && document.querySelector('.s01-canvas')?.dataset.ready === 'true', null, { timeout: 120000 });
await page.evaluate(() => window.__scrollToTotal(0.2)); await page.waitForFunction(() => document.querySelector('[data-glb-ready="true"]'), null, { timeout: 90000 });
// warm every scene once so shader compiles are excluded
for (const p of [0.3, 0.36, 0.5, 0.6, 0.8, 0]) { await page.evaluate(x => window.__scrollToTotal(x), p); await page.waitForTimeout(1500); }
const out = {};
for (const [name, p] of [['S1 start', 0.0], ['S1 arcs+labels', 0.22], ['S1 clouds', 0.30], ['S1>S2 overlap', 0.338], ['S2 dive', 0.40], ['S3 horse wide', 0.48], ['S3 rein close', 0.62], ['S4 car', 0.8]]) {
  await page.evaluate(x => window.__scrollToTotal(x), p); await page.waitForTimeout(2200);
  out[name] = await page.evaluate(() => new Promise(res => { const d = []; let last = performance.now(); const f = t => { d.push(t - last); last = t; if (d.length < 240) requestAnimationFrame(f); else { d.shift(); d.sort((a, b) => a - b); res({ medianMs: +d[d.length >> 1].toFixed(2), p95Ms: +d[Math.floor(d.length * .95)].toFixed(2), fps: Math.round(1000 / d[d.length >> 1]) }); } }; requestAnimationFrame(f); }));
}
console.log(JSON.stringify({ url, dpr, w, h, out }));
await browser.close();
