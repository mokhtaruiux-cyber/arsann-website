// Scroll feel (2026-12-08): node docs/audit/2026-12-08/harness/bench_scroll_feel.mjs <url> <profile> [mbps]
// Note: headless Chrome at deviceScaleFactor 2 reports wheel deltas at half size (100 px -> 50); use desk1x for wheel distance.
// Wheel-scrolls from the top to the end like a steady reader (one 100 px notch every 50 ms) from a cold cache, and records per frame
// the scroll fraction against the story position (__arsann.progress()). "Held" = the page scrolled on but the story did not follow.
import { chromium } from '@playwright/test';
const [url, profile = 'desk2x', mbps = '0'] = process.argv.slice(2);
const P = { desk2x: { viewport: { width: 1728, height: 1117 }, deviceScaleFactor: 2 }, desk1x: { viewport: { width: 1728, height: 1117 }, deviceScaleFactor: 1 }, phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true } }[profile];
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ ...P }); const page = await ctx.newPage(); const cdp = await ctx.newCDPSession(page);
if (+mbps) { await cdp.send('Network.enable'); await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 40, downloadThroughput: +mbps * 125000, uploadThroughput: 2 * 125000 }); }
await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 120000 });
await page.waitForFunction(() => window.__arsann && !document.querySelector('.arsann-loader'), null, { timeout: 120000 }).catch(() => {});
await page.waitForTimeout(1500);
await page.evaluate(() => { const S = window.__feel = []; const loop = () => { const H = document.documentElement.scrollHeight - innerHeight; S.push([Math.round(performance.now()), +(scrollY / H).toFixed(4), +window.__arsann.progress().toFixed(4)]); if (!window.__feelStop) requestAnimationFrame(loop); }; requestAnimationFrame(loop); });
const t0 = Date.now(); let notches = 0;
for (;;) {
  if (P.hasTouch) await cdp.send('Input.synthesizeScrollGesture', { x: 195, y: 500, yDistance: -300, speed: 1200, gestureSourceType: 'touch' });
  else { await page.mouse.wheel(0, 100); await page.waitForTimeout(50); }
  notches++;
  if (notches % 10 === 0) { const [s, st] = await page.evaluate(() => [scrollY / (document.documentElement.scrollHeight - innerHeight), window.__arsann.progress()]); if (st >= 0.999 || Date.now() - t0 > 240000) break; }
}
await page.waitForTimeout(2000);
const { S, splits, H, vh } = await page.evaluate(() => { window.__feelStop = true; return { S: window.__feel, splits: window.__arsann.splits(), H: document.documentElement.scrollHeight - innerHeight, vh: innerHeight }; });
// held stretches: scroll ahead of the story by > 1.5 % of the page for longer than 300 ms
const held = []; let from = null;
for (const [t, s, p] of S) { const ahead = s - p > 0.015; if (ahead && from === null) from = [t, p, s]; if (!ahead && from) { if (t - from[0] > 300) held.push({ atStory: from[1], ms: t - from[0], scrolledPastScreens: +(((Math.max(...S.filter(x => x[0] >= from[0] && x[0] <= t).map(x => x[1])) - from[1]) * H) / vh).toFixed(1) }); from = null; } }
// story jumps: story moving more than 1 % of the whole story in one frame
const jumps = []; for (let i = 1; i < S.length; i++) if (S[i][2] - S[i - 1][2] > 0.01) jumps.push({ at: S[i - 1][2], by: +(S[i][2] - S[i - 1][2]).toFixed(3) });
// stalls: the reader kept scrolling (input every ~50 ms) but the story stood still for more than 300 ms (before the end)
const stalls = []; let s0 = null;
for (let i = 1; i < S.length; i++) { const [t, , p] = S[i]; if (p >= 0.995) break; if (s0 === null || Math.abs(p - s0[1]) > 0.0005) { if (s0 && t - s0[0] > 300) stalls.push({ atStory: s0[1], ms: t - s0[0] }); s0 = [t, p]; } }
const screens = +(H / vh).toFixed(1);
console.log(JSON.stringify({ url, profile, mbps: +mbps, pageScreens: screens, notches, seconds: Math.round((Date.now() - t0) / 1000), splits: splits.map(x => +x.toFixed(3)), held, stalls, jumps: jumps.slice(0, 20), jumpCount: jumps.length }, null, 1));
await browser.close();
