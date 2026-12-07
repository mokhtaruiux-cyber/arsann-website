// Car scene start benchmark (2026-12-08, ARS-111). node docs/audit/2026-12-08/harness/bench_car_start.mjs <url> <profile> <outName>
// profiles: desk2x (1728x1117@2), phone (390x844@3, 4x CPU throttle, touch). Uses the 2026-11-29 instrument.js.
// Scrolls with real input (wheel / touch swipes) from the top through the Earth (P 0-0.105) and the desert (landing + horse walk, P 0.105-0.21),
// then reports frame-time percentiles per band, long tasks, draws/triangles, GPU allocation and the bytes each band downloads.
import { chromium } from '@playwright/test';
import fs from 'node:fs'; import path from 'node:path';
const [url, profile = 'desk2x', outName = 'bench'] = process.argv.slice(2);
const HERE = path.dirname(new URL(import.meta.url).pathname); const OUT = path.join(HERE, 'results'); fs.mkdirSync(OUT, { recursive: true });
const P = { desk2x: { viewport: { width: 1728, height: 1117 }, deviceScaleFactor: 2 },
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, cpu: 4 } }[profile];
const touch = !!P.hasTouch;
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu-rasterization', '--enable-precise-memory-info'] });
const ctx = await browser.newContext({ ...P, cpu: undefined, userAgent: touch ? 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36' : undefined });
await ctx.addInitScript({ path: path.join(HERE, '../../2026-11-29/harness/instrument.js') });
const page = await ctx.newPage(); const cdp = await ctx.newCDPSession(page);
if (P.cpu) await cdp.send('Emulation.setCPUThrottlingRate', { rate: P.cpu });
const errors = []; page.on('pageerror', e => errors.push(e.message));
const t0 = Date.now();
await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 120000 });
await page.waitForFunction(() => window.__audit?.marks.earthReady && window.__audit?.marks.loaderGone, null, { timeout: 120000 }).catch(e => errors.push('ready timeout ' + e.message));
const readyMs = Date.now() - t0; await page.waitForTimeout(2500);
const H = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
const END = +(process.env.END || 0.33);   // past the end of the car film (splits 0.181-0.325)
await page.evaluate(() => { window.__audit.lt = []; window.__audit.start('car'); });
if (process.env.PROF) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 500 }); await cdp.send('Profiler.start'); }
const swipe = (dy, speed) => cdp.send('Input.synthesizeScrollGesture', { x: Math.round(P.viewport.width / 2), y: Math.round(P.viewport.height * 0.6), yDistance: -dy, speed, gestureSourceType: 'touch', preventFling: false });
for (let i = 0; i < 3000; i++) {
  if (touch) await swipe(260, 900); else { await page.mouse.wheel(0, 40); await page.waitForTimeout(16); }
  if (i % 5 === 0 && (await page.evaluate(() => scrollY)) / H >= END) break;
}
await page.waitForTimeout(1500);
if (process.env.PROF) { const { profile: pr } = await cdp.send('Profiler.stop'); fs.writeFileSync(path.join(OUT, outName + '.cpuprofile'), JSON.stringify(pr)); }
const d = await page.evaluate(() => { const A = window.__audit; A.stop(); const car = performance.getEntriesByType('measure').filter(m => m.name.startsWith('car:')).map(m => ({ n: m.name.slice(4), at: Math.round(m.startTime), ms: Math.round(m.duration) })); const res = performance.getEntriesByType('resource');
  return { car, frames: A.frames, lt: A.lt, loaf: A.loaf.filter(l => l.ms >= 100), gpuMem: A.gpuMem(), recon: window.__recon?.stats?.(), canvases: [...document.querySelectorAll('canvas')].map(c => `${c.width}x${c.height}`),
    res: res.map(r => ({ n: r.name.replace(/^https?:\/\/[^/]+/, ''), s: Math.round(r.startTime), kb: Math.round((r.transferSize || r.encodedBodySize || 0) / 1024) })) }; });
const pct = (a, q) => a.length ? +a[Math.min(a.length - 1, Math.floor(a.length * q))].toFixed(1) : null;
const band = (lo, hi) => { const f = d.frames.filter(x => x.P >= lo && x.P < hi); const dt = f.map(x => x.dt).sort((a, b) => a - b);
  return { frames: f.length, fps: dt.length ? +(1000 / (dt.reduce((s, v) => s + v, 0) / dt.length)).toFixed(1) : null, p50: pct(dt, 0.5), p95: pct(dt, 0.95), p99: pct(dt, 0.99), max: dt.at(-1) ?? null,
    over33: f.filter(x => x.dt > 33.4).length, over50: f.filter(x => x.dt > 50).length, drawsMax: Math.max(0, ...f.map(x => x.dr || 0)), trisMax: Math.max(0, ...f.map(x => x.tr || 0)) }; };
const kb = re => d.res.filter(r => re.test(r.n)).reduce((s, r) => s + r.kb, 0);
const R = { url, profile, readyMs, errors, H, carSteps: d.car,
  earth: band(0, 0.105), desert: band(0.105, 0.181), carStart: band(0.181, 0.22), car: band(0.22, 0.325),
  longTasks: d.lt.map(x => ({ at: x.at, ms: x.ms, P: +(x.sy / H).toFixed(3) })).slice(0, 40), longTaskCount: d.lt.length, longTaskMs: Math.round(d.lt.reduce((s, x) => s + x.ms, 0)),
  loaf: d.loaf.map(l => ({ ...l, P: +(l.sy / H).toFixed(3) })), gpuMemMB: d.gpuMem, recon: d.recon, canvases: d.canvases,
  downloadKB: { total: kb(/./), car: kb(/scene04/), js: kb(/\.js(\?|$)/) },
  biggest: [...d.res].sort((a, b) => b.kb - a.kb).slice(0, 15) };
fs.writeFileSync(path.join(OUT, outName + '.json'), JSON.stringify(R, null, 1));
console.log(JSON.stringify({ profile, readyMs, desert: R.desert, carStart: R.carStart, car: R.car, loaf: R.loaf.filter(l => l.P > 0.13).map(l => ({ P: l.P, ms: l.ms, block: l.block, render: l.render, s: l.scripts.map(x => x.ms + ' ' + (x.fn || '') + ' ' + x.src + ' ' + (x.inv || '')) })), carSteps: R.carSteps, longTasks: R.longTasks.filter(l => l.P > 0.1), longTaskCount: R.longTaskCount, longTaskMs: R.longTaskMs, gpuMemMB: R.gpuMemMB, downloadKB: R.downloadKB, canvases: R.canvases, errors: errors.length }, null, 1));
await browser.close();
