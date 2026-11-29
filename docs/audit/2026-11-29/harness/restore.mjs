// Reload mid-way: does the experience restart at 0 or restore mid-scene? Also checks /ar/. node restore.mjs <baseUrl>
import { chromium } from '@playwright/test';
const base = process.argv[2];
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--ignore-gpu-blocklist'] });
for (const prof of [{ name: 'desktop', viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 }, { name: 'phone', viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true }]) {
  const ctx = await browser.newContext(prof); const page = await ctx.newPage();
  await ctx.addInitScript(() => { window.__sy = []; const rec = () => { window.__sy.push([Math.round(performance.now()), Math.round(scrollY), document.documentElement?.scrollHeight ?? 0, !!document.querySelector('.arsann-loader'), history.scrollRestoration]); if (performance.now() < 9000) setTimeout(rec, 50); }; rec(); });
  await page.goto(base + 'en/'); await page.waitForFunction(() => !document.querySelector('.arsann-loader') && window.__scrollToTotal, null, { timeout: 90000 });
  await page.evaluate(() => window.__scrollToTotal(0.4)); await page.waitForTimeout(1500); const before = await page.evaluate(() => scrollY);
  await page.reload(); await page.waitForTimeout(8000);
  const trace = await page.evaluate(() => window.__sy);
  const firstNonZero = trace.find(t => t[1] > 0); const end = trace[trace.length - 1];
  console.log(prof.name, JSON.stringify({ scrollBeforeReload: before, firstNonZeroScrollAfterReload: firstNonZero || null, final: end, samplesAt: trace.filter((_, i) => i % 20 === 0) }));
  // swipe during the loader (phone): does the page scroll underneath it?
  if (prof.hasTouch) {
    const cdp = await ctx.newCDPSession(page); await page.goto(base + 'en/?x=' + Date.now(), { waitUntil: 'commit' });
    await page.waitForSelector('.arsann-loader', { timeout: 30000 }); await page.waitForTimeout(1500);
    const during = []; for (let i = 0; i < 3; i++) { await cdp.send('Input.synthesizeScrollGesture', { x: 195, y: 500, yDistance: -500, speed: 2000, gestureSourceType: 'touch' }).catch(e => during.push('err ' + e.message)); during.push(await page.evaluate(() => [Math.round(scrollY), !!document.querySelector('.arsann-loader')])); }
    await page.waitForFunction(() => !document.querySelector('.arsann-loader'), null, { timeout: 60000 }); await page.waitForTimeout(500);
    console.log('phone swipe-during-loader', JSON.stringify({ during, afterLoader: await page.evaluate(() => scrollY) }));
  }
  await ctx.close();
}
process.exit(0);
// Arabic route sanity
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } }); const page = await ctx.newPage(); const bad = [];
page.on('response', r => { if (r.status() >= 400) bad.push(r.status() + ' ' + r.url()); });
await page.goto(base + 'ar/'); await page.waitForFunction(() => !document.querySelector('.arsann-loader'), null, { timeout: 90000 });
console.log('ar', JSON.stringify({ dir: await page.evaluate(() => document.documentElement.dir), fontsLoaded: await page.evaluate(async () => { await document.fonts.ready; return [...document.fonts].filter(f => f.status === 'loaded').map(f => f.family + ' ' + f.weight); }), bad }));
await browser.close();
