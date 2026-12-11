// ARS-122: the car's draws / triangles / programs in the desert->car hand-off frame (P of the window, Phase 3 bench), per ?p3=
import { chromium } from '@playwright/test';
const base = process.argv[2], P = +process.argv[3], sets = process.argv.slice(4);
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--ignore-gpu-blocklist'] });
for (const s of sets) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  await page.goto(`${base}${s ? '&p3=' + encodeURIComponent(s) : ''}`); await page.waitForFunction(() => !!window.__arsann && !document.querySelector('.arsann-loader'), null, { timeout: 120000 });
  await page.evaluate(() => window.__arsann.jump(window.__arsann.splits()[2] + 0.01));
  await page.waitForFunction(() => window.__car && window.__car.timings.fullMs > 0 && window.__car.caughtUp(), null, { timeout: 180000, polling: 500 });
  await page.evaluate(() => { window.__car.complete.then(() => { window.__cc = 1; }); });
  await page.waitForFunction(() => window.__cc === 1, null, { timeout: 180000, polling: 500 }); await page.waitForTimeout(1000);
  const out = [];
  for (const p of [P - 0.004, P, P + 0.004]) {
    await page.evaluate(p => window.__arsann.jump(p), p); await page.waitForTimeout(1500);
    out.push(await page.evaluate(() => new Promise(res => { const c = window.__car, r = c.renderer, f = r.render.bind(r); let got = null;
      r.render = (s, cam) => { f(s, cam); if (s === c.scene && cam === c.camera && !got) { got = `${r.info.render.calls}/${(r.info.render.triangles / 1e6).toFixed(2)}M`; } };
      c.render(c.lastFrame()); r.render = f; res(got); })));
  }
  const progs = await page.evaluate(() => window.__car.renderer.info.programs.length);
  console.log((s || 'default').padEnd(16), out.join('  '), 'programs', progs);
  await ctx.close();
}
await browser.close();
