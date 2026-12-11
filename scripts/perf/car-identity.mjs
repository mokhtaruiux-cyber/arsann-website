// ARS-122: deterministic pixel check of the car world between two variants of the same build (e.g. ?p3=off against the default).
// Every car checkpoint: jump there, then draw the car canvas for that film frame at a fixed clock (traffic, trails and steam stand still)
// and save exactly what the canvas holds. Needs a diagnostics build (PERF=1: window.__car, window.__perfBench).
// node scripts/perf/car-identity.mjs <siteBaseUrl> <outDir> [--q "p3=off"] [--view desk|phone]
import { chromium } from '@playwright/test';
import fs from 'node:fs'; import path from 'node:path';
const args = process.argv.slice(2); const flag = (n, d) => { const i = args.indexOf('--' + n); return i < 0 ? d : args[i + 1]; };
const [base, outDir] = args; const q = flag('q', ''); const view = flag('view', 'desk');
const VIEWS = { desk: { viewport: { width: 1728, height: 1117 }, deviceScaleFactor: 2 }, phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true } };
fs.mkdirSync(outDir, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext(VIEWS[view]); const page = await ctx.newPage();
await page.goto(base + 'en/?hud=1' + (q ? '&' + q : ''));
await page.waitForFunction(() => window.__arsann && window.__perfBench, null, { timeout: 120000 });
await page.waitForTimeout(3000);
for (let tries = 0; ; tries++) {   // the jump can be lost while the page is still settling: jump again until the car world has loaded
  await page.evaluate(() => window.__arsann.jump(window.__arsann.splits()[2] + 0.01));
  const ok = await page.waitForFunction(() => window.__car?.timings?.fullMs > 0, null, { timeout: 90000 }).then(() => true, () => false);
  if (ok) break;
  if (tries === 2) throw new Error('car world did not load: P=' + await page.evaluate(() => window.__arsann.progress()));
}
await page.evaluate(() => window.__car.complete);   // the mirror captures too (they feed the mirror glass in the cockpit frames)
await page.waitForTimeout(3000);
const cps = await page.evaluate(() => window.__perfBench.CHECKPOINTS.filter(c => c.renderer === 'car').map(c => ({ id: c.id, P: window.__perfBench.storyP(c) })).filter(c => c.P !== null));   // scenes that are off: skipped
const rows = [];
for (const cp of cps) {
  await page.evaluate(P => window.__arsann.jump(P), cp.P); await page.waitForTimeout(2500);
  const r = await page.evaluate(() => { const car = window.__car, f = Math.round(car.lastFrame()); car.render(f, 100); car.render(f, 100);
    const url = car.renderer.domElement.toDataURL('image/png'); return { f, url, info: car.renderer.info.render.calls }; });
  fs.writeFileSync(path.join(outDir, `${cp.id}.png`), Buffer.from(r.url.split(',')[1], 'base64')); rows.push({ id: cp.id, P: cp.P, frame: r.f });
}
fs.writeFileSync(path.join(outDir, 'frames.json'), JSON.stringify({ q, view, rows }, null, 1));
console.log('car-identity', view, q || '(default)', rows.map(r => `${r.id}@${r.frame.toFixed(2)}`).join(' '));
await browser.close();
