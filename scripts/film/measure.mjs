// ARS-155 (master plan §46.5): Scene 04, the film prototype against today's live 3D, measured the same way on this Mac (phone emulation) or on a
// real phone (Chrome over USB, DevTools protocol, the ARSANN tab only). Needs a diagnostics build (PERF=1) with the film files in film/s04/.
//   node scripts/film/measure.mjs mac <buildDir> <out.json> [--modes realtime,realtime+p5off,hevc-540-g6,hevc-540-g6+blend,…] [--shots <dir>] [--scenes 5-6|dive]
//   node --experimental-websocket scripts/film/measure.mjs phone <http://localhost:PORT/arsann-website/> <out.json> [--modes …] [--shots <dir>]
//   ARS-173 (master plan §47.6): a film mode with +only and --scenes 5-5 measures Scene 05 as its own film (the city chain: one film per scene),
//   with the same passes; the forward pass's presented frames over the scene's 240 camera frames is its presented-frame density
//   ARS-168 (master plan §46.18): --scenes desert measures Scenes 02-03 (the dive and the walk) with the same passes, plus one pass each way
//   over the journey (the Earth's last quarter → the dive → the walk → Scene 04's first eighth); a mode suffix +desert adds the desert film
//   (?film=desert, with Scene 04's film when the mode names a variant). Picture updates in the desert: the live desert's draws or the film's.
//     phone setup: one Chrome tab open on the ARSANN page; adb forward tcp:9333 localabstract:chrome_devtools_remote; adb reverse tcp:PORT tcp:PORT
// Per mode, a cold load of the page (?hud=1&quality=medium; film modes add &film=s04:<variant>): on the Mac a fresh profile; on a phone the
// tab's HTTP cache is off while attached and the test origin's scene cache is cleared (no other site's data is touched):
//   1. startup: from the reader entering the horse scene (the point where both prepare Scene 04) to Scene 04 being drawable;
//   2. passes inside Scene 04 only, driven every frame from the engine's input phase (as the bench does): forward 20 s, back 20 s, fast
//      forward 3 s, fast back 3 s, and back-and-forth scrubbing (±6 film frames, 1 s period, 8 s);
//   3. per pass: page frame rate (rAF), Scene 04 picture updates per second, latency from a scroll change to the picture updated for it,
//      the film's own wanted-frame latency forward and back, frames over 50 ms;
//   4. bytes per kind (film, car world, other), memory (JS heap; the film's caches; on a phone also Chrome's processes from dumpsys);
//   5. with --shots: pictures at the desert→car cross-fade, the film's last frame and the first live frame after it (transition check).
import fs from 'node:fs'; import path from 'node:path'; import net from 'node:net';
import { spawn, execFileSync } from 'node:child_process';

const args = process.argv.slice(2); const flag = (k, d = null) => { const i = args.indexOf('--' + k); return i < 0 ? d : args[i + 1]; };
const [where, target, out] = args;
const modes = (flag('modes') ?? 'realtime,hevc-540-g6,h264-540-g6').split(',');
const shots = flag('shots'); if (shots) fs.mkdirSync(shots, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let E, shot, nav, cleanup = async () => {}, base, heapMB = async () => null;

if (where === 'mac') {
  const { chromium } = await import('@playwright/test');
  const port = await new Promise(r => { const s = net.createServer(); s.listen(0, () => { const p = s.address().port; s.close(() => r(p)); }); });
  const server = spawn('node', [path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'perf', 'serve.mjs'), path.resolve(target), String(port)], { stdio: 'ignore' });
  await sleep(600); base = `http://localhost:${port}/arsann-website/`;
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu-rasterization', '--enable-precise-memory-info'] });
  // every mode in a fresh profile: cold caches (HTTP and the scene cache), as a first visit
  let ctx = null, page = null;
  E = expr => page.evaluate(expr); shot = file => page.screenshot({ path: file });
  nav = async url => { await ctx?.close(); ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
    page = await ctx.newPage(); await page.addInitScript(() => performance.setResourceTimingBufferSize(20000));   // the default 250 entries fill before the car world loads
    await page.goto(url, { timeout: 120000 }); };
  heapMB = () => E(`performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null`);   // precise with --enable-precise-memory-info
  cleanup = async () => { await browser.close(); server.kill(); };
} else if (where === 'phone') {
  base = target;
  const tabs = (await (await fetch('http://localhost:9333/json/list')).json()).filter(t => t.type === 'page' && t.url.startsWith(new URL(base).origin + '/arsann-website/'));
  if (!tabs.length) throw new Error('no ARSANN tab open on the phone');
  const ws = new WebSocket(tabs[0].webSocketDebuggerUrl); await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
  let id = 0; const pending = new Map();
  ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id && pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); } };
  const cdp = (method, params = {}) => new Promise(r => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  E = async expr => { const r = await cdp('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }); if (r.result?.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 300)); return r.result?.result?.value; };
  shot = async file => { const r = await cdp('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(file, Buffer.from(r.result.data, 'base64')); };
  let inited = false;
  nav = async url => { await cdp('Page.enable'); await cdp('Page.bringToFront');
    if (!inited) { inited = true; await cdp('Page.addScriptToEvaluateOnNewDocument', { source: 'performance.setResourceTimingBufferSize(20000)' });
      // ARS-161: every load is a first visit: without this, one lost context would send every later load of the run to the still-image page
      // (the page's own stability record, lib/engine/stability.ts) and, with ?film=auto, change Scene 04's backend
      await cdp('Page.addScriptToEvaluateOnNewDocument', { source: `(() => { try { sessionStorage.removeItem('arsann-gfx-visit-v1'); localStorage.removeItem('arsann-gfx-device-v1'); } catch {} })()` });   // see the Mac branch
      await cdp('Network.enable'); await cdp('Network.setCacheDisabled', { cacheDisabled: true }); }   // this tab only, while the harness is attached
    // cold every mode: the scene cache of the test origin only (never another site's data)
    await cdp('Storage.clearDataForOrigin', { origin: new URL(base).origin, storageTypes: 'cache_storage' });
    await cdp('Page.navigate', { url }); await sleep(1500); };
  // keep the screen on with a wake key every 5 s (no phone setting is changed), as docs/audit/2026-12-11-loading/harness/phone-diag.mjs does
  const AD = (process.env.ADB || 'adb').split(' '), wake = () => { try { execFileSync(AD[0], [...AD.slice(1), 'shell', 'input', 'keyevent', 'KEYCODE_WAKEUP'], { timeout: 8000 }); } catch { /* the owner keeps it on */ } };
  const keep = setInterval(wake, 5000); wake();
  cleanup = async () => { clearInterval(keep); ws.close(); };
  // Android's performance.memory is coarse; the DevTools metric is exact
  heapMB = async () => { await cdp('Performance.enable'); const r = await cdp('Performance.getMetrics'); const m = r.result?.metrics?.find(x => x.name === 'JSHeapUsedSize'); return m ? Math.round(m.value / 1048576) : null; };
} else { console.error('usage: measure.mjs mac|phone <buildDir|baseURL> <out.json> [--modes …] [--shots dir]'); process.exit(2); }

const ADB = (process.env.ADB || 'adb').split(' ');
const chromeMemory = () => { if (where !== 'phone') return null; try {
  const t = execFileSync(ADB[0], [...ADB.slice(1), 'shell', 'dumpsys', 'meminfo'], { timeout: 20000 }).toString();
  const lines = t.split('\n').filter(l => /K: com\.android\.chrome/.test(l)).map(l => { const m = l.trim().match(/^([\d,]+)K: (\S+)/); return m ? [m[2], Math.round(+m[1].replace(/,/g, '') / 1024)] : null; }).filter(Boolean);
  const seen = new Set(), list = lines.filter(([n]) => !seen.has(n) && seen.add(n)); return { processesMB: Object.fromEntries(list), totalMB: list.reduce((a, [, v]) => a + v, 0) }; } catch (e) { return { error: String(e).slice(0, 200) }; } };

// in-page recorder: rAF times, scroll writes (from the driver), Scene 04 picture updates (live car renders or film paints)
const RECORDER = `(() => { if (window.__fm) return true; const R = window.__fm = { raf: [], writes: [], wp: [], car: [], des: [], marks: [] };
  const e = window.__engine; if (e && !e.__fmMarks) { const mr = e.markRender.bind(e); e.markRender = id => { R.marks.push([performance.now(), id]); if (R.marks.length > 40000) R.marks.splice(0, 10000); return mr(id); }; e.__fmMarks = true; }   // every renderer's draws (the Earth's too)
  const hook = () => { const c = window.__car; if (c && !c.__fm) { const r = c.render; c.render = (...a) => { const o = r.apply(c, a); R.car.push(performance.now()); return o; }; c.__fm = true; }
    const d = window.__desert; if (d && d.renderer && !d.renderer.__fm) { const g = d.renderer, rr = g.render.bind(g); g.render = (...a) => { const o = rr(...a), t = performance.now(); if (!R.des.length || t - R.des[R.des.length - 1] > 4) R.des.push(t); return o; }; g.__fm = true; } };   // the live desert's draws (one per frame)
  const loop = t => { R.raf.push(t); if (R.raf.length > 20000) R.raf.splice(0, 5000); hook();
    if (!R.liveAt && window.__car && window.__car.caughtUp && window.__car.caughtUp()) R.liveAt = t;   // ARS-162: the live car world ready
    if (R.watchHidden && window.__engine) { const st = window.__engine.stats().renderers || {}; R.prev ||= {};
      for (const k in st) { const n = st[k].renders, d = n - (R.prev[k] ?? n); R.prev[k] = n; if (d > 0) { const box = { earth: '.s01-canvas', desert: '.s02-canvas[style*="visible"] .s03-horse-canvas', car: '.s04-car' }[k], el = box && document.querySelector(box);
        const seen = !!el && getComputedStyle(el).visibility !== 'hidden' && +getComputedStyle(el.closest('[style*=opacity]') || el).opacity > 0; if (!seen) R.hidden[k] = (R.hidden[k] || 0) + d; } } }
    const D = window.__desertFigures; if (D) { (R.outs ||= []).push([t, D.out ? 1 : 0]); if (R.outs.length > 20000) R.outs.splice(0, 5000); }   // ARS-154 desert rule active this frame
    requestAnimationFrame(loop); }; requestAnimationFrame(loop);
  R.drive = (from, to, ms, kind) => new Promise(done => { const t0 = performance.now(); let lastP = -1;
    const off = window.__engine.add('input', () => { const t = performance.now() - t0, k = Math.min(1, t / ms);
      const P = kind === 'scrub' ? from + (to - from) * Math.sin(2 * Math.PI * t / 1000) : from + (to - from) * k;
      if (P !== lastP) { window.__scrollToTotal(P); const now = performance.now(); R.writes.push(now); R.wp.push([now, P]); lastP = P; }
      if (t >= ms) { off(); setTimeout(done, 400); } }, -1000, 'film-measure'); });
  return true; })()`;

const summarize = (a, b, which = 'car') => `(() => { const R = window.__fm, f = window.__film, df = window.__desertFilm, A = ${a}, B = ${b}, W = '${which}';
  const raf = R.raf.filter(t => t >= A && t <= B), dt = raf.slice(1).map((t, i) => t - raf[i]).sort((x, y) => x - y);
  const q = (l, p) => l.length ? +l[Math.min(l.length - 1, Math.floor(p * l.length))].toFixed(1) : null;
  const fromCar = W === 'desert' ? [] : (f && f.presentedAt ? f.presentedAt() : []).concat(R.car), fromDesert = W === 'car' ? [] : (df && df.presentedAt ? df.presentedAt() : []).concat(R.des);
  const ups = fromCar.concat(fromDesert).filter(t => t >= A && t <= B).sort((x, y) => x - y);
  const writes = R.writes.filter(t => t >= A && t <= B), lat = []; let j = 0;
  for (const w of writes) { while (j < ups.length && ups[j] < w) j++; if (j < ups.length) lat.push(ups[j] - w); }
  lat.sort((x, y) => x - y); const sec = (B - A) / 1000;
  return { seconds: +sec.toFixed(1), fps: +(raf.length / sec).toFixed(1), frameP50: q(dt, 0.5), frameP95: q(dt, 0.95), over50: dt.filter(x => x > 50).length, over100: dt.filter(x => x > 100).length,
    updatesPerS: +(ups.length / sec).toFixed(1), scrollToUpdateP50: W === 'all' ? null : q(lat, 0.5), scrollToUpdateP95: W === 'all' ? null : q(lat, 0.95),   // the journey: the Earth's draws are not timed, so no latency
    figuresOutShare: (() => { const o = (R.outs || []).filter(([t]) => t >= A && t <= B); return o.length ? +(o.reduce((a, [, v]) => a + v, 0) / o.length).toFixed(2) : null; })(),
    transitions: W !== 'all' ? null : (() => { const sp = window.__arsann.splits(), w = R.wp.filter(([t]) => t >= A && t <= B); if (w.length < 2) return null; const dir = Math.sign(w[w.length - 1][1] - w[0][1]);
      const up = id => id === 'earth' ? R.marks.filter(m => m[1] === 'earth').map(m => m[0]) : id === 'desert' ? (df && df.presentedAt ? df.presentedAt() : []).concat(R.des) : (f && f.presentedAt ? f.presentedAt() : []).concat(R.car);
      const cross = edge => { for (let i = 1; i < w.length; i++) if (dir > 0 ? w[i - 1][1] < edge && w[i][1] >= edge : w[i - 1][1] >= edge && w[i][1] < edge) return w[i][0]; return null; };
      // per crossing: was the incoming scene's picture already drawn (a film's first frame is drawn when it is prepared, before the crossing,
      // and holds through the cross-fade), and when its picture next changed after the crossing
      const after = (t, id) => { if (t === null) return null; const all = up(id), u = all.filter(x => x >= t).sort((a, b) => a - b)[0]; return { drawnBefore: all.some(x => x < t), nextChangeMs: u === undefined ? null : +(u - t).toFixed(1) }; };
      return dir > 0 ? { earthToDesertMs: after(cross(sp[0]), 'desert'), desertToCityMs: after(cross(sp[2]), 'car') } : { cityToDesertMs: after(cross(sp[2]), 'desert'), desertToEarthMs: after(cross(sp[0]), 'earth') }; })(),
    film: f ? f.stats() : null, desertFilm: df ? df.stats() : null, carReady: !!(window.__car && window.__car.caughtUp && window.__car.caughtUp()), held: !!document.querySelector('.scene-hold') }; })()`;
// memory: JS heap, the engine's GPU allocation estimate (textures, buffers, framebuffers), the film's decoded frames, Chrome's processes (phone)
const MEM = `(() => { const c = window.__perfCollector, f = window.__film, df = window.__desertFilm; return { gpuEstMB: c ? c.gpuEstimateMB().total : null, filmFramesMB: (f ? f.stats().bitmapMB : 0) + (df ? df.stats().bitmapMB : 0) }; })()`;
const memory = async () => ({ jsHeapMB: await heapMB(), ...(await E(MEM)), chrome: chromeMemory() });

const BYTES = `(() => { const o = { film: 0, desert: 0, car: 0, other: 0 }; for (const e of performance.getEntriesByType('resource')) { const k = /\\/film\\//.test(e.name) ? 'film' : /\\/models\\/scene03\\//.test(e.name) ? 'desert' : /\\/models\\/scene(0[4-9]|1\\d)|\\/data\\/pvs|car/.test(e.name) ? 'car' : 'other'; o[k] += e.transferSize || e.encodedBodySize || 0; } for (const k in o) o[k] = +(o[k] / 1048576).toFixed(2); return o; })()`;
const results = { where, base, startedAt: new Date().toISOString(), modes: {} };
/** a picture of the page without the diagnostics panel (it covers most of a narrow phone's screen) */
const clean = async file => { await E(`(() => { const h = document.getElementById('arsann-perf'); if (h) h.style.visibility = 'hidden'; })()`); await sleep(300);
  await shot(file); await E(`(() => { const h = document.getElementById('arsann-perf'); if (h) h.style.visibility = ''; })()`); };
// on a phone: Chrome GPU-process deaths since a mark, from Android's record of process exits (dumpsys activity exit-info, kept across
// restarts; the event log's ring buffer is too short on some phones). A GPU-process death loses every WebGL context on the page.
const adbOut = a => execFileSync(ADB[0], [...ADB.slice(1), ...a], { timeout: 20000, maxBuffer: 64 << 20 }).toString();
const digits = t => t.replace(/[٠-٩]/g, c => String(c.charCodeAt(0) - 0x660)).replace(/٫/g, '.');   // the phone may print Arabic-Indic digits
const gpuMark = () => { if (where !== 'phone') return null; try { return digits(adbOut(['shell', 'date', "'+%Y-%m-%d %H:%M:%S'"]).trim()); } catch { return null; } };
const gpuDeathsSince = mark => { if (!mark) return 0; try {
  const t = digits(adbOut(['shell', 'dumpsys', 'activity', 'exit-info', 'com.android.chrome'])), out = [];
  for (const m of t.matchAll(/timestamp=(\S+ \S+)\s+pid=\d+\s+realUid=\d+\s+packageUid=\d+\s+definingUid=\d+\s+user=\d+\s+process=(\S+)/g)) if (m[2].includes(':privileged_process') && m[1] >= mark) out.push(m[1]);
  return out.length; } catch { return null; } };
for (const mode of modes) {
  const [variant, ...opts] = mode.split('+'), film = variant !== 'realtime', opt = o => opts.includes(o);   // realtime+p5off: live 3D without the ARS-154 visibility corrections   // e.g. hevc-540-g6+blend (adds ?filmblend=1); +nolive: the live car world never loads (?filmlive=never), to see what its background build costs
  // ARS-162: +unpaced: the live car world prepared at once from Scene 04's middle (the ARS-155 rule, ?p6=-pacedcar); +only: ?film=s04-only
  // ARS-176: +desert=<variant> asks for that desert variant (e.g. hevc-720-g6+desert=hevc-720-g6+only)
  const desertAsk = opts.find(o => o.startsWith('desert='))?.slice(7), items = [...(desertAsk ? [`desert:${desertAsk}`] : opt('desert') ? ['desert'] : []), ...(film ? [`${opt('only') ? 's04-only' : 's04'}:${variant}`] : [])];   // ARS-168: +desert, the desert film
  const url = `${base}en/?hud=1&quality=medium${items.length ? `&film=${items.join(',')}` : ''}${opt('blend') ? '&filmblend=1' : ''}${opt('nolive') ? '&filmlive=never' : ''}${opt('p5off') ? '&p5=off' : ''}${opt('desertoff') ? '&p5=-desertcull' : ''}${opt('unpaced') ? '&p6=-pacedcar' : ''}${opt('A') ? '&film=A' : ''}`;   // ARS-173: +A, live 3D on a build with the automatic choice on (FILMS=1)
  console.log(`== ${mode}`); const failures = [];
  // a lost WebGL context (on a phone: Chrome's GPU process died) switches the page to its fallback (no __arsann): record it, try again
  for (let attempt = 0; attempt <= +(flag('retries', '0')); attempt++) {
    const mark = gpuMark();
    try { await runMode(mode, film, url, mark); results.modes[mode].failedAttempts = failures; fs.writeFileSync(out, JSON.stringify(results, null, 1)); break; } catch (e) {
      const fallback = await E(`!window.__arsann`).catch(() => null);
      failures.push({ error: String(e).slice(0, 200), pageInFallback: fallback, gpuProcessDeaths: gpuDeathsSince(mark) });
      console.log('failed', JSON.stringify(failures.at(-1)));
      results.modes[mode] = { url, failedAttempts: failures }; fs.writeFileSync(out, JSON.stringify(results, null, 1)); }
  }
}
async function runMode(mode, film, url, mark) {
  const tNav = Date.now(); await nav(url);
  for (let k = 0; k < 180; k++) { try { if (await E(`!!window.__arsann && !!window.__engine && !document.querySelector('.arsann-loader')`)) break; } catch { /* loading */ } await sleep(1000); }
  const pageLoadMs = Date.now() - tNav;
  await sleep(1500); await E(RECORDER);
  const S = await E(`(() => { const s = window.__arsann.splits(); return { horse: s[1], car: s[2], paid: s[3] }; })()`);
  // the passes run inside Scene 04, or with --scenes a-b inside the car scenes a to b (5-6: from Scene 05's start to Scene 07's; a film mode then
  // needs +only, the city as one film per scene: ARS-173),
  // or with --scenes dive over the top quarter of the desert dive (the stretch where the ARS-154 desert rule can act: above about 10.5 km)
  const span = flag('scenes'), sp = await E(`window.__arsann.splits()`), desertSpan = span === 'desert', dive = span === 'dive' || desertSpan, [A, B] = span && !dive ? span.split('-').map(Number) : [];
  const from0 = dive ? sp[0] : span ? sp[3 + A - 5] : S.car, to0 = desertSpan ? sp[2] : dive ? sp[0] + 0.24 * (sp[1] - sp[0]) : span ? (sp[3 + B - 5 + 1] ?? 1) : S.paid;   // the last published scene ends the story (no split after it)
  const len = to0 - from0, P = x => from0 + x * len;   // a share of the measured stretch
  // 1. startup: enter the horse scene, wait until Scene 04 can draw. The page holds the reader before the dive until the desert scene can
  //    draw (a jump lands there and stays); on a phone that takes a while from a cold cache, so keep asking until the horse scene is reached,
  //    and time Scene 04 from then (the desert wait is reported apart: it is the same in every mode).
  const tGo = await E(`performance.now()`); let t0 = null;
  for (let k = 0; k < 360 && t0 === null; k++) { t0 = await E(`(() => { if (window.__arsann.progress() >= ${dive ? from0 : S.horse}) return performance.now(); window.__arsann.jump(${(dive ? from0 : S.horse) + 0.0005}); return null; })()`); if (t0 === null) await sleep(500); }
  const desertWaitMs = t0 === null ? null : Math.round(t0 - tGo); t0 ??= await E(`performance.now()`);
  let startup = null;
  // --scenes dive: only the dive is measured, from inside it (its top quarter never starts the car world's build, which begins at 60 % of the dive)
  if (!dive) for (let k = 0; k < 240; k++) { await sleep(500); const r = await E(`(() => { const f = window.__film, c = window.__car; const ok = ${film} ? !!(f && f.ready) : !!(c && c.caughtUp && c.caughtUp()); return ok ? performance.now() - ${t0} : null; })()`); if (r) { startup = Math.round(r); break; } }
  const bytesAtStart = await E(BYTES), memAtStart = await memory();   // once Scene 04 can draw
  // into Scene 04, past the cross-fade
  await E(`window.__arsann.jump(${P(0.1)})`); await sleep(3000);
  if (shots && !desertSpan) { await E(`window.__arsann.jump(${P(0.04)})`); await sleep(1500); await clean(path.join(shots, `${mode}-handoff.png`)); await E(`window.__arsann.jump(${P(0.1)})`); await sleep(1500); }
  const passes = {};
  // the desert (ARS-168): its own passes (the dive is the first 22 % of the stretch), then the journey each way, across both hand-overs
  const J0 = (sp[0] - 0.25 * sp[0] - from0) / len, J1 = (sp[2] + 0.125 * (sp[3] - sp[2]) - from0) / len;
  const PASSES = desertSpan ? [['forward', 0.02, 0.98, 20000], ['back', 0.98, 0.02, 20000], ['fastForward', 0.02, 0.98, 3000], ['fastBack', 0.98, 0.02, 3000], ['scrub', 0.6, 0.62, 8000, 'scrub'], ['journey', J0, J1, 30000, 'line', 'all'], ['journeyBack', J1, J0, 30000, 'line', 'all'], ['journeyFast', J0, J1, 5000, 'line', 'all'], ['journeyFastBack', J1, J0, 5000, 'line', 'all']]
    : [['forward', 0.1, 0.97, 20000], ['back', 0.97, 0.1, 20000], ['fastForward', 0.1, 0.97, 3000], ['fastBack', 0.97, 0.1, 3000], ['scrub', 0.55, 0.55 + 6 / 239 * 0.92, 8000, 'scrub']];
  for (const [name, from, to, ms, kind, which] of PASSES) {
    await E(`window.__arsann.jump(${P(from)})`); await sleep(1500); await E(`window.__film && window.__film.resetStats(); window.__desertFilm && window.__desertFilm.resetStats(); window.__engine.resetStats(); window.__fm.hidden = {}; window.__fm.watchHidden = true`);
    const a = await E(`performance.now()`); await E(`window.__fm.drive(${P(from)}, ${P(to)}, ${ms}, '${kind ?? 'line'}')`); const b = await E(`performance.now()`);
    passes[name] = await E(summarize(a, b, which ?? (desertSpan ? 'desert' : 'car')));
    // ARS-170: draws per renderer in this pass (the engine's own count), and those made while the renderer's canvas was hidden
    passes[name].renders = await E(`(() => { window.__fm.watchHidden = false; const r = window.__engine.stats().renderers || {}; const o = {}; for (const k in r) o[k] = r[k].renders; return { all: o, hidden: window.__fm.hidden }; })()`); console.log(name, JSON.stringify({ ...passes[name], film: passes[name].film && { lf: passes[name].film.latencyForward, lb: passes[name].film.latencyBack, dec: passes[name].film.decodeMsPerFrame, hit: passes[name].film.hitShare }, desertFilm: passes[name].desertFilm && { lf: passes[name].desertFilm.latencyForward, lb: passes[name].desertFilm.latencyBack, dec: passes[name].desertFilm.decodeMsPerFrame } }));
  }
  if (shots && desertSpan) {   // ARS-168: the journey's pictures: the Earth's last view, the dive's start (the cross-fade), mid-dive, the walk, the hand-over to the car
    for (const [n, x] of [['earth', J0 * 0.4], ['dive-start', 0.01], ['dive-mid', 0.11], ['walk', 0.6], ['walk-end', 0.995], ['desert-car', (sp[2] + 0.004 - from0) / len], ['s04', J1]]) {
      await E(`window.__arsann.jump(${P(x)})`); await sleep(2500); await clean(path.join(shots, `${mode}-${n}.png`)); } }
  if (shots && !film && !desertSpan) {   // live 3D at the same two places, the reference for the film's pictures
    await E(`window.__arsann.jump(${P(0.999)})`); await sleep(2500); await clean(path.join(shots, `${mode}-s04-end.png`));
    await E(`window.__arsann.jump(${S.paid + 0.0004})`); await sleep(2500); await clean(path.join(shots, `${mode}-s05-start.png`)); }
  if (shots && film && !desertSpan) {   // the film's last frame, then the first live frames of Scene 05 (the live car must be ready: it loads from Scene 04's middle on)
    await E(`window.__arsann.jump(${P(0.999)})`); await sleep(2500); await clean(path.join(shots, `${mode}-film-end.png`));
    for (let k = 0; k < 120; k++) { if (await E(`!!(window.__car && window.__car.caughtUp && window.__car.caughtUp())`)) break; await sleep(1000); }
    await E(`window.__arsann.jump(${S.paid + 0.0004})`); await sleep(2500); await clean(path.join(shots, `${mode}-live-after.png`));
  }
  const liveReady = film ? await E(`!!(window.__car && window.__car.caughtUp && window.__car.caughtUp())`) : true;
  const liveReadyAfterMs = film ? await E(`window.__fm.liveAt ? Math.round(window.__fm.liveAt - ${t0}) : null`) : null;   // from entering the horse scene
  const bytes = await E(BYTES);
  const memAtEnd = await memory();
  results.modes[mode] = { url, gpuProcessDeaths: gpuDeathsSince(mark), renderer: await E(`(() => { const c = document.createElement('canvas').getContext('webgl2'), d = c && c.getExtension('WEBGL_debug_renderer_info'); return d ? c.getParameter(d.UNMASKED_RENDERER_WEBGL) : null; })()`), pageLoadMs, desertWaitMs, startupMs: startup, graphics: await E(`(() => { const t = window.__gpuTracker, c = window.__perfCollector, f = window.__film, df = window.__desertFilm;
    return { contextsCreated: t ? t.contexts : null, contextsLost: t ? t.lost : null, renderers: c ? c.states().map(s => ({ id: s.id, lost: s.gl.isContextLost() })) : null, gpuAllocMB: t ? t.mem() : null,
      programLinks: t ? t.links.reduce((a, l) => (a[l.ctx] = (a[l.ctx] || 0) + 1, a), {}) : null, desertModelRequests: performance.getEntriesByType('resource').filter(e => e.name.includes('/models/scene03/')).length,
      films: { desert: df ? df.stats().variant : null, s04: f ? f.stats().variant : null }, stages: window.__gfx ? window.__gfx.trail().map(x => x.s).filter(x => !x.startsWith('desert:draw')).slice(-40) : null }; })()`), backends: await E(`({ desertFilm: !!window.__desertFilm, desertLive: !!window.__desert, s04Film: !!window.__film })`), liveCarReadyAtEnd: liveReady, liveReadyAfterMs, passes, bytesMBWhenReady: bytesAtStart, bytesMB: bytes, memoryWhenReady: memAtStart, memoryAtEnd: memAtEnd, film: film ? await E(`window.__film && window.__film.stats()`) : null };
  fs.writeFileSync(out, JSON.stringify(results, null, 1));
}
console.log('saved', out); await cleanup();
