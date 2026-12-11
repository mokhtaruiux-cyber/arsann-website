// Deterministic golden frames through ARSANN Studio (needs a Studio build: STUDIO=1 scripts/perf/build.sh <label>).
// node scripts/perf/golden.mjs <siteBaseUrl> <label> [--q "aa=0&dprmax=1.5"] [--views desk,desk1x,phone,phoneL] [--frames id,id,…] [--out DIR] [--lang en|ar]
// Every frame: Studio panel hidden, ambient clock frozen at AMBIENT_REF, story jumped (no smoothing) to the reference progress, then a full-page
// screenshot + the Studio config JSON (camera, progress, overrides, flags). Same build + same frame ⇒ identical pixels, clouds and arcs included.
import { chromium } from '@playwright/test';
import fs from 'node:fs'; import path from 'node:path';
const args = process.argv.slice(2); const flag = (n, d) => { const i = args.indexOf('--' + n); return i < 0 ? d : args[i + 1]; };
const [base, label] = args; const q = flag('q', ''); const lang = flag('lang', 'en'); const views = flag('views', 'desk,phone').split(','); const only = flag('frames', '') ? flag('frames', '').split(',') : null;
const OUT = path.resolve(flag('out', 'perf-results'), `golden_${label}`); fs.mkdirSync(OUT, { recursive: true });
const VIEWS = { desk: { viewport: { width: 1728, height: 1117 }, deviceScaleFactor: 2 }, desk1x: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 }, phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true }, phoneL: { viewport: { width: 844, height: 390 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true } };
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--ignore-gpu-blocklist'] });
for (const v of views) {
  const ctx = await browser.newContext(VIEWS[v]); await ctx.addInitScript(() => { try { localStorage.setItem('studio-open', '0'); } catch { /* ignore */ } Object.defineProperty(navigator, 'connection', { configurable: true, get: () => ({ effectiveType: '4g', downlink: 10, rtt: 50, saveData: false, addEventListener() {}, removeEventListener() {} }) }); });
  const page = await ctx.newPage(); const url = base + lang + '/' + (q ? '?' + q.replace(/^\?/, '') : '');
  await page.goto(url); await page.waitForFunction(() => !document.querySelector('.arsann-loader') && window.__studio && window.__arsann && document.querySelector('.s01-canvas')?.dataset.ready === 'true', null, { timeout: 120000 });
  await page.waitForTimeout(4000);   // high-tier texture upgrade
  await page.evaluate(() => window.__studio.jump(0.2)); await page.waitForFunction(() => document.querySelector('[data-glb-ready="true"]'), null, { timeout: 120000 });
  const frames = await page.evaluate(() => window.__studio.frames); const dir = path.join(OUT, v); fs.mkdirSync(dir, { recursive: true });
  for (const f of frames) { if (only && !only.includes(f.id)) continue;
    await page.evaluate(id => window.__studio.goto(id), f.id); await page.waitForTimeout(f.P > 0.66 ? 2500 : 1500);   // car frames need their bitmaps decoded
    await page.evaluate(id => window.__studio.goto(id), f.id); await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(dir, `${f.id}.png`) }); fs.writeFileSync(path.join(dir, `${f.id}.json`), JSON.stringify(await page.evaluate(() => window.__studio.config()), null, 1)); }
  console.log('golden', label, v, '->', dir); await ctx.close();
}
await browser.close();
