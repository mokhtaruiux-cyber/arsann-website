// Targeted diagnostic for one real phone (ARS-125; written for the vivo V30 Lite). Reads the device, what the site chose for it, and one
// normal reading pass from the Earth into the city with the same recorder as lifecycle.mjs. Touches only the ARSANN tab; changes no
// phone setting. usage:
//   node --experimental-websocket phone-diag.mjs '<url>' <out.json> [--until 0.42] [--max 300] [--pattern read|fast|bounce] [--keep-profile]
// Setup (README.md in this folder): the owner pairs the phone (nobody else types a pairing code); one Chrome tab open on the ARSANN page;
//   adb -P 5038 forward tcp:9333 localabstract:chrome_devtools_remote
//   for a build served on this Mac: adb -P 5038 reverse tcp:3210 tcp:3210, then open http://localhost:3210/arsann-website/en/ on the phone
// Output: <out.json> = { device, siteProfile, trace } (summarize the trace with lifesum.mjs: node lifesum.mjs <out.json>)
import { execFileSync } from 'node:child_process'; import fs from 'node:fs';
const [url, out] = process.argv.slice(2);
const flag = (k, d = null) => { const i = process.argv.indexOf('--' + k); return i > 0 ? (process.argv[i + 1]?.startsWith('--') || process.argv[i + 1] === undefined ? true : process.argv[i + 1]) : d; };
if (!url || !out) { console.error("usage: phone-diag.mjs '<url>' <out.json> [options]"); process.exit(2); }
const until = Number(flag('until', 0.42)), maxS = Number(flag('max', 300)), pattern = flag('pattern', 'read');
const recorder = fs.readFileSync(new URL('./recorder.js', import.meta.url), 'utf8');
const [ADB, ...ADB_ARGS] = (process.env.ADB || 'adb -P 5038').split(' ').filter(Boolean);   // e.g. ADB="adb -P 5038" (or a wrapper script)
const sleep = ms => new Promise(r => setTimeout(r, ms));
const wake = () => { try { execFileSync(ADB, [...ADB_ARGS, 'shell', 'input', 'keyevent', 'KEYCODE_WAKEUP'], { timeout: 8000 }); } catch { /* no adb: the owner keeps the screen on */ } };
const tabs = (await (await fetch('http://localhost:9333/json/list')).json()).filter(t => t.type === 'page' && t.url.startsWith(new URL(url).origin + '/arsann-website/en/'));   // only the ARSANN tab of the page being measured (same origin and path): the phone's other tabs are never touched
if (!tabs.length) throw new Error('no ARSANN tab open on the phone');
const ws = new WebSocket(tabs[0].webSocketDebuggerUrl); await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
let id = 0; const pending = new Map();
ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id && pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); } };
const cdp = (method, params = {}) => new Promise(r => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (expr, awaitPromise = false) => { const r = await cdp('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise }); if (r.result?.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 300)); return r.result?.result?.value; };
const keep = setInterval(wake, 5_000); wake();
await cdp('Page.enable'); await cdp('Page.bringToFront');

// 1. the device, read in the page (the commercial name is not enough: model code, Android and Chrome versions, GPU and its limits)
const device = await ev(`(async () => {
  const ua = navigator.userAgentData; const hi = ua ? await ua.getHighEntropyValues(['model', 'platformVersion', 'fullVersionList', 'architecture']).catch(() => null) : null;
  const c = document.createElement('canvas'); const gl = c.getContext('webgl2'); const dbg = gl && gl.getExtension('WEBGL_debug_renderer_info');
  const gpu = gl ? { renderer: dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER), vendor: dbg ? gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR),
    maxTex: gl.getParameter(gl.MAX_TEXTURE_SIZE), maxSamples: gl.getParameter(gl.MAX_SAMPLES), maxRb: gl.getParameter(gl.MAX_RENDERBUFFER_SIZE), maxVertUniforms: gl.getParameter(gl.MAX_VERTEX_UNIFORM_VECTORS),
    extensions: gl.getSupportedExtensions() } : null;
  gl && gl.getExtension('WEBGL_lose_context') && gl.getExtension('WEBGL_lose_context').loseContext();
  const ts = []; await new Promise(r => { const f = t => { ts.push(t); ts.length < 121 ? requestAnimationFrame(f) : r(); }; requestAnimationFrame(f); });
  const d = ts.slice(1).map((v, i) => v - ts[i]).sort((a, b) => a - b);
  const n = navigator.connection;
  return { ua: navigator.userAgent, model: hi && hi.model, android: hi && hi.platformVersion, chrome: hi && (hi.fullVersionList || []).map(b => b.brand + ' ' + b.version).join(', '), arch: hi && hi.architecture,
    screen: screen.width + 'x' + screen.height, dpr: devicePixelRatio, viewport: innerWidth + 'x' + innerHeight, cores: navigator.hardwareConcurrency, memoryGB: navigator.deviceMemory ?? null,
    connection: n ? { effectiveType: n.effectiveType, downlink: n.downlink, rtt: n.rtt, saveData: n.saveData } : null,
    rafMedianMs: +d[d.length >> 1].toFixed(2), rafHz: Math.round(1000 / d[d.length >> 1]), gpu,
    parallelCompile: !!(gpu && gpu.extensions.includes('KHR_parallel_shader_compile')), multiDraw: !!(gpu && gpu.extensions.includes('WEBGL_multi_draw')) };
})()`, true);
// 2. what the site chose for this device on its last visit (stored by lib/perf/deviceProfile.ts on this origin), before the page reloads
const siteProfile = await ev(`(() => { try { return JSON.parse(localStorage.getItem('arsann.profile.v2') || 'null'); } catch (e) { return String(e); } })()`);
console.log(JSON.stringify({ model: device.model, android: device.android, gpu: device.gpu?.renderer, rafHz: device.rafHz, dpr: device.dpr, siteTier: siteProfile?.tier, score: siteProfile?.score, refreshHz: siteProfile?.refreshHz }));

// 3. one reading pass with the recorder (a fresh load of the same URL; --keep-profile keeps the stored profile, otherwise it stays too:
//    the site measures again only when it is older than 7 days or the URL says ?profile=fresh)
await cdp('Page.addScriptToEvaluateOnNewDocument', { source: recorder });
await cdp('Page.navigate', { url });
const t0 = Date.now(); const R = { url, pattern, until, startedAt: new Date().toISOString(), steps: [] };
const waitFor = async (f, ms, what) => { const s = Date.now(); while (Date.now() - s < ms) { try { if (await f()) return; } catch { /* page loading */ } await sleep(1000); } R.steps.push({ error: 'timeout: ' + what }); };
await waitFor(async () => await ev(`!!window.__arsann && !document.querySelector('.arsann-loader')`), 180_000, 'loader');
await sleep(1500);
const vp = await ev(`[innerWidth, innerHeight]`); const [W, H] = vp;
const swipe = (dy, speed) => cdp('Input.synthesizeScrollGesture', { x: Math.round(W / 2), y: Math.round(H * 0.6), yDistance: -dy, speed, gestureSourceType: 'touch', preventFling: false });
const prog = () => ev(`window.__arsann ? window.__arsann.progress() : 0`);
let i = 0;
while ((Date.now() - t0) / 1000 < maxS) {
  const p = await prog(); if (p >= until) break;
  if (pattern === 'fast') { await swipe(H * 1.2, 3000); await sleep(250); }
  else if (pattern === 'bounce') { await swipe(H * 0.5, 1200); await sleep(400); if (i % 2) { await swipe(-H * 0.3, 1200); await sleep(400); } }
  else { await swipe(H * 0.45, 900); await sleep(1400); if (i % 4 === 3) { await swipe(-H * 0.2, 700); await sleep(900); } }
  R.steps.push({ s: +((Date.now() - t0) / 1000).toFixed(1), P: +(await prog()).toFixed(5), hold: await ev(`!!document.querySelector('.scene-hold')`) }); i++;
}
await sleep(8000);   // a dwell in the city: its frames after everything has loaded
const life = await ev(`JSON.stringify({ ...window.__life, splits: window.__arsann && window.__arsann.splits(), resources: performance.getEntriesByType('resource').map(e => ({ path: e.name.replace(location.origin, '').slice(0, 140), start: Math.round(e.startTime), end: Math.round(e.responseEnd), transfer: e.transferSize, body: e.encodedBodySize, type: e.initiatorType })) })`);
Object.assign(R, JSON.parse(life), { profile: 'real phone', cpu: 1, net: 'real', seconds: (Date.now() - t0) / 1000, device, siteProfile });
fs.writeFileSync(out, JSON.stringify(R));
clearInterval(keep); ws.close();
console.log(JSON.stringify({ out, seconds: R.seconds, reached: R.steps.at(-1)?.P, holdOn: R.ev.filter(e => e.k === 'hold-on').length, contexts: R.ctxN }));
