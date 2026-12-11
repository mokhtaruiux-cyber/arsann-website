// Scene lifecycle trace (ARS-125): what the page loads, prepares, shows and holds, against the story position, during real touch scrolling.
// node docs/audit/2026-12-11-loading/harness/lifecycle.mjs <url> <out.json> [--profile phone|phoneSmall] [--cpu N] [--net 4g|slow|none]
//      [--netinfo fast|slow] [--udd DIR] [--pattern read|fast|bounce] [--until 0.2] [--max 240] [--headed]
// Records on one clock (ms since navigation):
//   hold-on / hold-off      the "Preparing the next scene" message appears / disappears (the DOM node of the scroll gate)
//   attr                    data-glb-ready (desert, horse), data-ready (Earth), data-car-cover changes
//   gl-context / gl-lost    every WebGL context created (and its parent element), context loss and restore
//   link                    every shader program link, with the time getProgramParameter(LINK_STATUS) blocked (a compile stall)
//   console                 the scenes' own readiness lines ([scene04] … ready, [pvs] …, errors)
//   longtask                main-thread tasks over 50 ms
//   frames                  every animation frame: time, interval, story position
//   resources               every request (Resource Timing): start, end, bytes over the network (0 = served from cache), path
// Works on any build (production or diagnostics): it reads only the page's DOM and the story position (window.__arsann).
import { chromium } from '@playwright/test';
import fs from 'node:fs';

const [url, out] = process.argv.slice(2);
const flag = (k, d = null) => { const i = process.argv.indexOf('--' + k); return i > 0 ? (process.argv[i + 1]?.startsWith('--') || process.argv[i + 1] === undefined ? true : process.argv[i + 1]) : d; };
if (!url || !out) { console.error('usage: lifecycle.mjs <url> <out.json> [options]'); process.exit(2); }
const PROFILES = {
  // vivo V30 Lite class: 6.67" 1080x2400 (CSS 393x873 at 2.75); the Mac's CPU slowed 4x
  phone: { viewport: { width: 393, height: 873 }, deviceScaleFactor: 2.75, isMobile: true, hasTouch: true, cpu: 4 },
  phoneSmall: { viewport: { width: 360, height: 740 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, cpu: 6 },
};
const P = PROFILES[flag('profile', 'phone')]; const cpu = Number(flag('cpu', P.cpu));
const until = Number(flag('until', 0.2)), maxS = Number(flag('max', 240)), pattern = flag('pattern', 'read');
const udd = flag('udd');
const launch = { channel: 'chrome', headless: !flag('headed'), args: ['--enable-gpu-rasterization', '--ignore-gpu-blocklist', '--use-angle=metal'] };
const browser = udd ? null : await chromium.launch(launch);
const ctx = udd ? await chromium.launchPersistentContext(udd, { ...launch, ...P }) : await browser.newContext({ ...P });
const ni = flag('netinfo'); if (ni) await ctx.addInitScript(v => { const c = v === 'slow' ? { effectiveType: '3g', downlink: 1.5, rtt: 300, saveData: false } : { effectiveType: '4g', downlink: 10, rtt: 50, saveData: false }; Object.defineProperty(navigator, 'connection', { get: () => ({ ...c, addEventListener() {}, removeEventListener() {} }) }); }, ni);
await ctx.addInitScript({ content: fs.readFileSync(new URL('./recorder.js', import.meta.url), 'utf8') });
const page = ctx.pages()[0] ?? await ctx.newPage();
const cdp = await ctx.newCDPSession(page);
if (cpu > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
const net = flag('net', 'none');
if (net !== 'none') { await cdp.send('Network.enable'); await cdp.send('Network.emulateNetworkConditions', net === '4g' ? { offline: false, latency: 80, downloadThroughput: 9e6 / 8, uploadThroughput: 3e6 / 8 } : { offline: false, latency: 300, downloadThroughput: 1.6e6 / 8, uploadThroughput: 0.75e6 / 8 }); }
const t0 = Date.now(); const R = { url, profile: flag('profile', 'phone'), cpu, net, netinfo: ni, udd: !!udd, pattern, until, startedAt: new Date().toISOString(), steps: [] };
await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 180000 });
// the loader closes by itself when the Earth is ready; then the story can scroll
await page.waitForFunction(() => !!window.__arsann && !document.querySelector('[class*="loader"]'), null, { timeout: 180000, polling: 250 }).catch(e => R.steps.push({ error: 'loader: ' + e.message }));
await page.waitForTimeout(1500);
const W = P.viewport.width, H = P.viewport.height;
const swipe = (dy, speed) => cdp.send('Input.synthesizeScrollGesture', { x: Math.round(W / 2), y: Math.round(H * 0.6), yDistance: -dy, speed, gestureSourceType: 'touch', preventFling: false });
const prog = () => page.evaluate(() => window.__arsann?.progress() ?? 0);
const hold = () => page.evaluate(() => !!document.querySelector('.scene-hold'));
let i = 0;
while ((Date.now() - t0) / 1000 < maxS) {
  const p = await prog(); if (p >= until) break;
  if (pattern === 'fast') { await swipe(H * 1.2, 3000); await page.waitForTimeout(250); }
  else if (pattern === 'bounce') { await swipe(H * 0.5, 1200); await page.waitForTimeout(400); if (i % 2) { await swipe(-H * 0.3, 1200); await page.waitForTimeout(400); } }
  else { await swipe(H * 0.45, 900); await page.waitForTimeout(1400); if (i % 4 === 3) { await swipe(-H * 0.2, 700); await page.waitForTimeout(900); } }   // read: a swipe, a pause to read, now and then a look back
  R.steps.push({ s: +((Date.now() - t0) / 1000).toFixed(1), P: +(await prog()).toFixed(5), hold: await hold() }); i++;
}
await page.waitForTimeout(3000);
const life = await page.evaluate(() => ({ ...window.__life, splits: window.__arsann?.splits(), resources: performance.getEntriesByType('resource').map(e => ({ path: e.name.replace(location.origin, '').slice(0, 140), start: Math.round(e.startTime), end: Math.round(e.responseEnd), transfer: e.transferSize, body: e.encodedBodySize, type: e.initiatorType })) }));
Object.assign(R, life, { endedAt: new Date().toISOString(), seconds: (Date.now() - t0) / 1000 });
fs.writeFileSync(out, JSON.stringify(R));
const holds = R.ev.filter(e => e.k === 'hold-on').length; const dup = {}; R.resources.forEach(r => { dup[r.path] = (dup[r.path] || 0) + 1; });
console.log(JSON.stringify({ out, seconds: R.seconds, reached: R.steps.at(-1)?.P, holdOn: holds, contexts: R.ctxN, links: R.links, repeatedRequests: Object.entries(dup).filter(([, n]) => n > 1).length }));
await ctx.close(); await browser?.close();
