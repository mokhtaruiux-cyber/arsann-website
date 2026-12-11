// ARS-122: a checksum of every mirror capture face's pixels, per ?p3= (W2 must not change them)
import { chromium } from '@playwright/test';
const base = process.argv[2], sets = process.argv.slice(3);
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--ignore-gpu-blocklist'] });
for (const s of sets) {
  const ctx = await browser.newContext(process.env.DESK ? { viewport: { width: 1728, height: 1117 }, deviceScaleFactor: 2 } : { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  await ctx.addInitScript(() => { const w = window; let car = null; w.__fh = [];
    Object.defineProperty(w, '__car', { configurable: true, get: () => car, set: v => { car = v; const r = v.renderer, f = r.render.bind(r);
      r.render = (sc, cam) => { f(sc, cam); if (sc === v.scene && cam.parent && cam.parent.type === 'CubeCamera') {
        const rt = r.getRenderTarget(), face = r.getActiveCubeFace(), n = rt.width * rt.height * 4, buf = new Uint16Array(n);
        const gl = r.getContext(); let fb = r.properties.get(rt).__webglFramebuffer[face]; if (Array.isArray(fb)) fb = fb[0];
        const prev = gl.getParameter(gl.READ_FRAMEBUFFER_BINDING); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, fb); gl.readPixels(0, 0, rt.width, rt.height, gl.RGBA, gl.HALF_FLOAT, buf); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, prev);
        let h = 2166136261 >>> 0, nz = 0; for (let i = 0; i < n; i++) { h = Math.imul(h ^ buf[i], 16777619) >>> 0; if (buf[i]) nz++; }
        w.__fh.push(`${face}:${h.toString(16)}:${nz}`); } }; } }); });
  const page = await ctx.newPage();
  await page.goto(`${base}${s ? '&p3=' + encodeURIComponent(s) : ''}`); await page.waitForFunction(() => !!window.__arsann && !document.querySelector('.arsann-loader'), null, { timeout: 120000 });
  await page.evaluate(() => window.__arsann.jump(window.__arsann.splits()[2] + 0.01));
  await page.waitForFunction(() => window.__car && window.__car.timings.fullMs > 0, null, { timeout: 180000, polling: 500 });
  await page.evaluate(() => window.__car.complete);
  console.log((s || 'default').padEnd(12), (await page.evaluate(() => window.__fh)).join(' '));
  await ctx.close();
}
await browser.close();
