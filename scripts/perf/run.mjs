// ARSANN perf harness (maintained copy; baseline snapshot lives in docs/audit/2026-11-29/harness).
// node scripts/perf/run.mjs <url> <profile> <outName> [--user-data-dir DIR] [--netinfo fast|slow] [--net fast|4g] [--phases idle,forward,reverse,rapid,jump,cycles] [--shots] [--video]
// profiles: desk2x (1728x1117@2), desk1x (1920x1080@1), phone (390x844@3, 4x CPU, touch), phoneSmall (360x740@3, 6x CPU, touch)
// Cold run = fresh --user-data-dir (or none). Warm run = the same --user-data-dir again (HTTP cache + Chrome GPU program cache kept).
// The macOS Metal shader cache is system-wide and cannot be reset from here: shader numbers on a "cold" run are an upper bound only on the first ever run.
import { chromium } from '@playwright/test';
import fs from 'node:fs'; import path from 'node:path';
const args = process.argv.slice(2); const flag = (n, d = null) => { const i = args.indexOf('--' + n); return i < 0 ? d : (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true); };
const BOOL = ['--shots', '--video']; const pos = []; for (let i = 0; i < args.length; i++) { if (args[i].startsWith('--')) { if (!BOOL.includes(args[i])) i++; } else pos.push(args[i]); }
const [url, profile = 'desk2x', outName = 'run'] = pos;
const OUT = path.resolve(flag('out', 'perf-results')); fs.mkdirSync(OUT, { recursive: true });
const P = { desk2x: { viewport: { width: 1728, height: 1117 }, deviceScaleFactor: 2 }, desk1x: { viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 },
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, cpu: 4 }, phoneSmall: { viewport: { width: 360, height: 740 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, cpu: 6 } }[profile];
const touch = !!P.hasTouch; const phases = String(flag('phases', 'idle,forward,reverse,rapid,jump,cycles')).split(',');
const launchArgs = ['--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu-rasterization', '--enable-precise-memory-info'];
const ctxOpts = { ...P, cpu: undefined, userAgent: touch ? 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36' : undefined, ...(flag('video') ? { recordVideo: { dir: path.join(OUT, outName + '_video'), size: P.viewport } } : {}) };
const udd = flag('user-data-dir'); let browser = null, ctx; const coldProfile = !udd || !fs.existsSync(path.join(path.resolve(udd), 'Default'));
if (udd) ctx = await chromium.launchPersistentContext(path.resolve(udd), { channel: 'chrome', headless: true, args: launchArgs, ...ctxOpts });
else { browser = await chromium.launch({ channel: 'chrome', headless: true, args: launchArgs }); ctx = await browser.newContext(ctxOpts); }
await ctx.addInitScript({ path: path.join(path.dirname(new URL(import.meta.url).pathname), 'instrument.js') });
const ni = flag('netinfo'); if (ni) await ctx.addInitScript(v => { const c = v === 'slow' ? { effectiveType: '3g', downlink: 1.5, rtt: 300, saveData: false } : { effectiveType: '4g', downlink: 10, rtt: 50, saveData: false }; Object.defineProperty(navigator, 'connection', { configurable: true, get: () => ({ ...c, addEventListener() {}, removeEventListener() {} }) }); }, ni);
await ctx.addInitScript(() => { window.__heights = []; const rec = () => { const h = document.documentElement?.scrollHeight; const l = window.__heights; if (h && (!l.length || l[l.length - 1].h !== h)) l.push({ at: Math.round(performance.now()), h, sy: Math.round(scrollY) }); if (performance.now() < 30000) setTimeout(rec, 16); }; setTimeout(rec, 0); });
const page = ctx.pages()[0] ?? await ctx.newPage(); const cdp = await ctx.newCDPSession(page);
await cdp.send('Performance.enable');
if (P.cpu) await cdp.send('Emulation.setCPUThrottlingRate', { rate: P.cpu });
const net = flag('net'); if (net) { await cdp.send('Network.enable'); await cdp.send('Network.emulateNetworkConditions', net === '4g' ? { offline: false, latency: 80, downloadThroughput: 9e6 / 8, uploadThroughput: 3e6 / 8 } : { offline: false, latency: 20, downloadThroughput: 40e6 / 8, uploadThroughput: 10e6 / 8 }); }
const errors = []; page.on('pageerror', e => errors.push('pageerror: ' + e.message)); page.on('console', m => { if (['error', 'warning'].includes(m.type())) errors.push(m.type() + ': ' + m.text().slice(0, 200)); });
const responses = []; page.on('response', r => { const h = r.headers(); responses.push({ url: r.url().replace(/^https?:\/\/[^/]+/, ''), status: r.status(), enc: h['content-encoding'] || '', len: +(h['content-length'] || 0), fromCache: r.fromServiceWorker?.() ?? false }); });
const metrics = async () => { await cdp.send('HeapProfiler.collectGarbage').catch(() => {}); const { metrics } = await cdp.send('Performance.getMetrics'); const m = Object.fromEntries(metrics.map(x => [x.name, x.value])); return { heapMB: +(m.JSHeapUsedSize / 1048576).toFixed(1), nodes: m.Nodes, layouts: m.LayoutCount, styleRecalcs: m.RecalcStyleCount, layoutMs: Math.round(m.LayoutDuration * 1000), styleMs: Math.round(m.RecalcStyleDuration * 1000), scriptMs: Math.round(m.ScriptDuration * 1000), taskMs: Math.round(m.TaskDuration * 1000) }; };
const R = { url, profile, outName, cold: coldProfile, userDataDir: udd ?? null, netinfo: ni, net, startedAt: new Date().toISOString(), errors, phases: {} };
const t0 = Date.now();
await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 120000 });
await page.waitForFunction(() => window.__audit?.marks.earthReady && window.__audit?.marks.loaderGone, null, { timeout: 120000 }).catch(e => errors.push('timeout waiting ready: ' + e.message));
R.readyWallMs = Date.now() - t0;
await page.waitForTimeout(2500);
R.afterLoad = await page.evaluate(() => { const A = window.__audit; const nav = performance.getEntriesByType('navigation')[0]; const res = performance.getEntriesByType('resource');
  const er = A.marks.earthReady; const before = res.filter(r => r.responseEnd <= er);
  return { marks: A.marks, fcp: A.fcp, lcp: A.lcp.slice(-1)[0], cls: A.cls, ttfb: Math.round(nav.responseStart), heights: window.__heights, contexts: A.ctx, gpuMem: A.gpuMem(), recon: window.__recon?.stats?.(), reconTimings: window.__recon?.timings,
    shader: { links: A.shader.links, compiles: A.shader.compiles, stalls: A.shader.stalls.slice(), linkLog: (A.shader.linkLog || []).slice() }, upload: { ms: Math.round(A.upload.ms), calls: A.upload.calls, worst: A.upload.worst.slice() }, commits: A.commits, longTasks: A.lt.slice(), loaf: A.loaf.filter(l => l.ms >= 100),
    bytesBeforeEarthReady: Math.round(before.reduce((s, r) => s + (r.transferSize || r.encodedBodySize || 0), 0) / 1024), requestsBeforeEarthReady: before.length,
    resources: res.map(r => ({ n: r.name.replace(/^https?:\/\/[^/]+/, ''), t: r.initiatorType, s: Math.round(r.startTime), e: Math.round(r.responseEnd), kb: Math.round((r.transferSize || 0) / 1024), ekb: Math.round((r.encodedBodySize || 0) / 1024), dkb: Math.round(r.decodedBodySize / 1024) })),
    device: { downlink: navigator.connection?.downlink, ect: navigator.connection?.effectiveType, mem: navigator.deviceMemory, coarse: matchMedia('(pointer: coarse)').matches },
    viewport: { iw: innerWidth, ih: innerHeight, dpr: devicePixelRatio, canvases: [...document.querySelectorAll('canvas')].map(c => ({ cls: c.parentElement?.className, w: c.width, h: c.height })) }, build: document.querySelector('meta[name="arsann-build"]')?.content ?? null }; });
R.afterLoad.metrics = await metrics();
const sample = async (label, fn) => { await page.evaluate(l => { const A = window.__audit; A.lt = []; A.loaf = []; A.shader.stalls = []; A.shader.linkLog = []; A.upload.worst = []; A.upload.ms = 0; A.c0 = A.commits; A.start(l); }, label); const m0 = await metrics(); const w0 = Date.now(); await fn(); const wall = Date.now() - w0;
  const d = await page.evaluate(() => { const A = window.__audit; A.stop(); return { frames: A.frames, lt: A.lt, loaf: A.loaf, stalls: A.shader.stalls, linkLog: A.shader.linkLog || [], upload: { ms: Math.round(A.upload.ms), worst: A.upload.worst }, commits: A.commits - A.c0, gpuMem: A.gpuMem(), sy: scrollY, max: document.documentElement.scrollHeight - innerHeight }; }); const m1 = await metrics();
  R.phases[label] = { wallMs: wall, ...d, m0, m1 }; };
const H = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
const swipe = async (dy, speed = 1200) => cdp.send('Input.synthesizeScrollGesture', { x: Math.round(P.viewport.width / 2), y: Math.round(P.viewport.height * 0.6), yDistance: -dy, speed, gestureSourceType: 'touch', preventFling: false });
const atEnd = async () => (await page.evaluate(() => scrollY)) >= (await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)) - 2;
if (phases.includes('idle')) await sample('idle', async () => { await page.waitForTimeout(3000); });
if (touch && phases.includes('forward')) await sample('firstSwipe', async () => { await swipe(350, 900); await page.waitForTimeout(1200); });
if (phases.includes('forward')) await sample('forward', async () => {
  if (touch) { for (let i = 0; i < 80; i++) { await swipe(420, 1400); if (await atEnd()) break; } }
  else { for (let i = 0; i < 2500; i++) { await page.mouse.wheel(0, 40); await page.waitForTimeout(16); if (i % 10 === 0 && await atEnd()) break; } }
  await page.waitForTimeout(1500); });
if (phases.includes('reverse')) await sample('reverse', async () => {
  if (touch) { for (let i = 0; i < 80; i++) { await swipe(-420, 1400); if ((await page.evaluate(() => scrollY)) <= 2) break; } }
  else { for (let i = 0; i < 2500; i++) { await page.mouse.wheel(0, -40); await page.waitForTimeout(16); if (i % 10 === 0 && (await page.evaluate(() => scrollY)) <= 2) break; } }
  await page.waitForTimeout(1500); });
if (phases.includes('rapid')) await sample('rapid', async () => { for (let k = 0; k < 2; k++) { const dir = k === 0 ? 1 : -1;
  if (touch) { for (let i = 0; i < 12; i++) await swipe(dir * 1200, 5000); } else { for (let i = 0; i < 60; i++) { await page.mouse.wheel(0, dir * 600); await page.waitForTimeout(8); } }
  await page.waitForTimeout(1200); } });
if (phases.includes('jump')) await sample('jump', async () => { for (const p of [0.95, 0.05, 0.6, 0.2, 0]) { await page.evaluate(x => window.__scrollToTotal?.(x), p); await page.waitForTimeout(1300); } });
if (phases.includes('cycles')) { const mBefore = await metrics(); const gBefore = await page.evaluate(() => window.__audit.gpuMem());
  for (let c = 0; c < 3; c++) for (const p of [0.25, 0.5, 0.75, 1, 0.75, 0.5, 0.25, 0]) { await page.evaluate(x => window.__scrollToTotal?.(x), p); await page.waitForTimeout(700); }
  await page.waitForTimeout(1500); R.memory = { before: mBefore, after: await metrics(), gpuBefore: gBefore, gpuAfter: await page.evaluate(() => window.__audit.gpuMem()), contexts: await page.evaluate(() => window.__audit.ctx.length) }; }
if (flag('shots')) { const dir = path.join(OUT, outName + '_shots'); fs.mkdirSync(dir, { recursive: true });
  for (const p of [0, 0.05, 0.13, 0.2, 0.26, 0.31, 0.36, 0.42, 0.5, 0.58, 0.64, 0.72, 0.85, 0.97]) { await page.evaluate(x => window.__scrollToTotal?.(x), p); await page.waitForTimeout(2200); await page.screenshot({ path: path.join(dir, `P${String(Math.round(p * 100)).padStart(3, '0')}.png`) }); } }
R.responses = responses; R.rafKindsTotal = await page.evaluate(() => window.__audit.rafKinds);
fs.writeFileSync(path.join(OUT, outName + '.json'), JSON.stringify(R));
console.log('wrote', path.join(OUT, outName + '.json'), 'ready', R.readyWallMs, 'ms; errors', errors.length, R.cold ? '(cold)' : '(warm)');
await ctx.close(); await browser?.close();
