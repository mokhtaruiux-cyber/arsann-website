// ARS-122: draws / triangles of each mirror capture face, per ?p3=
import { chromium } from '@playwright/test';
const base = process.argv[2], sets = process.argv.slice(3);
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--ignore-gpu-blocklist'] });
for (const s of sets) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  await ctx.addInitScript(() => { const w = window; let car = null; w.__faces = [];
    Object.defineProperty(w, '__car', { configurable: true, get: () => car, set: v => { car = v; const r = v.renderer, f = r.render.bind(r);
      r.render = (sc, cam) => { f(sc, cam); if (sc === v.scene && cam.parent && cam.parent.type === 'CubeCamera') w.__faces.push([r.info.render.calls, r.info.render.triangles]); }; } }); });
  const page = await ctx.newPage();
  await page.goto(`${base}${s ? '&p3=' + encodeURIComponent(s) : ''}`); await page.waitForFunction(() => !!window.__arsann && !document.querySelector('.arsann-loader'), null, { timeout: 120000 });
  await page.evaluate(() => window.__arsann.jump(window.__arsann.splits()[2] + 0.01));
  await page.waitForFunction(() => window.__car && window.__car.timings.fullMs > 0, null, { timeout: 180000, polling: 500 });
  await page.evaluate(() => { window.__car.complete.then(() => { window.__cc = 1; }); });
  await page.waitForFunction(() => window.__cc === 1, null, { timeout: 180000, polling: 500 });
  const f = await page.evaluate(() => window.__faces);
  const tri = f.reduce((a, x) => a + x[1], 0), calls = f.reduce((a, x) => a + x[0], 0);
  console.log((s || 'default').padEnd(12), 'faces', f.length, 'draws', calls, 'triangles', (tri / 1e6).toFixed(1) + 'M', '| per face', f.map(x => `${x[0]}/${(x[1] / 1e6).toFixed(2)}`).join(' '));
  await ctx.close();
}
await browser.close();
