// ARS-122: how much warm-up work the car scene does, per ?p3= setting. Phone Medium, fresh load, jump to the car chapter, count every
// warmStep() call until it reports done, the time inside them, the meshes the warm-up walks and the programs linked.
import { chromium } from '@playwright/test';
const base = process.argv[2], sets = process.argv.slice(3);
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--ignore-gpu-blocklist'] });
for (const s of sets) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  await ctx.addInitScript(() => {
    const w = window; let car = null; w.__wc = { calls: 0, ms: 0, done: -1, max: 0, chunks: 0 };
    Object.defineProperty(w, '__car', { configurable: true, get: () => car, set: v => { car = v; const f = v.warmStep; v.warmStep = (...a) => {
      const t = performance.now(); const r = f(...a); const d = performance.now() - t; const c = w.__wc; c.calls++; c.ms += d; c.max = Math.max(c.max, d); if (r && c.done < 0) c.done = c.calls; return r; }; } });
  });
  const page = await ctx.newPage();
  const url = `${base}${s ? '&p3=' + encodeURIComponent(s) : ''}`;
  await page.goto(url); await page.waitForFunction(() => !!window.__arsann && !document.querySelector('.arsann-loader'), null, { timeout: 120000 });
  await page.evaluate(() => window.__arsann.jump(window.__arsann.splits()[2] + 0.01));
  await page.waitForFunction(() => window.__wc.done > 0 || (window.__car && window.__car.timings.fullMs > 0 && window.__wc.calls > 4000), null, { timeout: 180000, polling: 500 });
  await page.waitForTimeout(500);
  const r = await page.evaluate(() => { const c = window.__car; let meshes = 0, inst = 0; c.scene.traverse(o => { if (o.isMesh) { meshes++; if (o.isInstancedMesh) inst++; } });
    return { ...window.__wc, meshes, inst, programs: c.renderer.info.programs.length, geometries: c.renderer.info.memory.geometries, textures: c.renderer.info.memory.textures, fullMs: c.timings.fullMs }; });
  console.log(JSON.stringify({ p3: s || 'default', ...r, ms: Math.round(r.ms), max: Math.round(r.max) }));
  await ctx.close();
}
await browser.close();
