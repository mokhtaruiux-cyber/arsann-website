// Earth canvas cost of rendering-flag variants (ARS-005): vsync-off frame time, GPU allocation estimate, screenshots for visual comparison.
// node scripts/perf/render-variants.mjs <siteBaseUrl> [--out DIR] [--tag T]
import { chromium } from '@playwright/test';
import fs from 'node:fs'; import path from 'node:path';
const args = process.argv.slice(2); const flag = (n, d) => { const i = args.indexOf('--' + n); return i < 0 ? d : args[i + 1]; };
const base = args[0]; const OUT = path.resolve(flag('out', 'perf-results')); const tag = flag('tag', 'render'); fs.mkdirSync(OUT, { recursive: true });
const VARIANTS = [['default', ''], ['aa0', '&aa=0'], ['aa0_dpr175', '&aa=0&dprmax=1.75'], ['aa0_dpr15', '&aa=0&dprmax=1.5'], ['aa0_msaa2', '&aa=0&msaa=2'], ['aa0_dpr15_msaa2', '&aa=0&dprmax=1.5&msaa=2']];
const SHOTS = [['S1_start', 0.0], ['S1_approach', 0.13], ['S1_arcs', 0.22], ['S1_clouds', 0.30], ['S1_S2_overlap', 0.338]];
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--ignore-gpu-blocklist', '--disable-gpu-vsync', '--disable-frame-rate-limit'] });
const INSTR = path.join(path.dirname(new URL(import.meta.url).pathname), 'instrument.js');
const rows = [];
for (const [name, q] of VARIANTS) {
  const ctx = await browser.newContext({ viewport: { width: 1728, height: 1117 }, deviceScaleFactor: 2 }); await ctx.addInitScript({ path: INSTR }); const page = await ctx.newPage();
  await page.goto(base + 'en/?tier=high' + q); await page.waitForFunction(() => !document.querySelector('.arsann-loader') && window.__scrollToTotal && document.querySelector('.s01-canvas')?.dataset.ready === 'true', null, { timeout: 120000 });
  await page.waitForTimeout(4000); // high-tier texture upgrade
  for (const p of [0.22, 0.3, 0.338, 0]) { await page.evaluate(x => window.__scrollToTotal(x), p); await page.waitForTimeout(1200); } // warm every shot once
  const r = { variant: name, gpuMB: await page.evaluate(() => window.__audit.gpuMem()), canvas: await page.evaluate(() => { const c = document.querySelector('.s01-canvas canvas'); return c ? `${c.width}x${c.height}` : null; }), shots: {} };
  const dir = path.join(OUT, `render_${tag}`, name); fs.mkdirSync(dir, { recursive: true });
  for (const [label, p] of SHOTS) {
    await page.evaluate(x => window.__scrollToTotal(x), p); await page.waitForTimeout(1800);
    r.shots[label] = await page.evaluate(() => new Promise(res => { const d = []; let last = performance.now(); const f = t => { d.push(t - last); last = t; if (d.length < 240) requestAnimationFrame(f); else { d.shift(); d.sort((a, b) => a - b); res({ medianMs: +d[d.length >> 1].toFixed(2), p95Ms: +d[Math.floor(d.length * .95)].toFixed(2) }); } }; requestAnimationFrame(f); }));
    await page.screenshot({ path: path.join(dir, `${label}.png`) });
  }
  rows.push(r); console.log(JSON.stringify(r)); await ctx.close();
}
fs.writeFileSync(path.join(OUT, `render_${tag}.json`), JSON.stringify(rows)); await browser.close();
