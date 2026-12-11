// JS CPU profile + long animation frames on the vivo while the page scrolls like the bench "normal" pass (P per 90 s) from 0 to TO.
// usage: node --experimental-websocket phone-prof.mjs '<url>' <out.json> [from=0.12] [to=0.34]
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
const [url, out, from = '0.12', to = '0.34'] = process.argv.slice(2);
const ADB = process.env.ADB || 'adb';   // adb for the phone (set ADB to a wrapper that adds -P / -s when needed)
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const wake = () => { try { execFileSync(ADB, ['shell', 'input', 'keyevent', 'KEYCODE_WAKEUP'], { timeout: 8000 }); } catch {} };
const list = async () => (await (await fetch('http://localhost:9333/json/list')).json()).filter(t => t.type === 'page' && /\/arsann-website\//.test(t.url));
const tabs = await list(); if (!tabs.length) throw new Error('no ARSANN tab');
const ws = new WebSocket(tabs[0].webSocketDebuggerUrl); await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
let id = 0; const pending = new Map();
ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id && pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); } };
const cdp = (method, params = {}) => new Promise(r => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async expr => (await cdp('Runtime.evaluate', { expression: expr, returnByValue: true })).result?.result?.value;
const keepAwake = setInterval(wake, 45_000); wake();
await cdp('Page.bringToFront');
log('navigate', url); await cdp('Page.navigate', { url });
const until = async (f, ms, what) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { if (await f()) return true; } catch {} await sleep(1000); } throw new Error('timeout: ' + what); };
await until(async () => (await ev(`!!(window.__arsann && document.querySelector('#arsann-perf [data-act=pn]')) && location.href === ${JSON.stringify(url)}`)), 90_000, 'panel');
await until(async () => (await ev(`document.querySelector('[data-glb-ready="true"]') ? 1 : 0`)) === 1, 120_000, 'desert ready');
await sleep(6000);
log('scrolling 0 ->', to);
await ev(`(() => { window.__loaf = []; try { new PerformanceObserver(l => { for (const e of l.getEntries()) if (e.duration > 120) window.__loaf.push({ t: e.startTime, d: e.duration, block: e.blockingDuration, render: e.renderStart ? e.renderStart - e.startTime : 0, style: e.styleAndLayoutStart ? e.styleAndLayoutStart - e.startTime : 0,
    P: window.__arsann ? +window.__arsann.progress?.()?.toFixed?.(4) : null,
    scripts: e.scripts.map(s => ({ d: Math.round(s.duration), inv: s.invoker, fn: s.sourceFunctionName, src: (s.sourceURL || '').split('/').pop() + ':' + s.sourceCharPosition, fwd: Math.round(s.forcedStyleAndLayoutDuration) })) }); }).observe({ type: 'long-animation-frame', buffered: false }); } catch (e) { window.__loaf.err = String(e); }
  window.__arsann.jump(0); window.__profP = 0; const t0 = performance.now() + 1500, TO = ${+to};
  const step = () => { const P = Math.max(0, (performance.now() - t0) / 90000); window.__profP = P; window.__scrollToTotal(Math.min(TO, P)); if (P < TO + 0.004) requestAnimationFrame(step); else window.__profDone = 1; };
  requestAnimationFrame(step); return 1; })()`);
await until(async () => (await ev(`window.__profP || 0`)) >= +from, 120_000, 'from');
await cdp('Profiler.enable'); await cdp('Profiler.setSamplingInterval', { interval: 250 });
const tp = await ev('performance.now()'); await cdp('Profiler.start'); log('profiler on at P', await ev('window.__profP'));
await until(async () => (await ev(`window.__profDone || 0`)) === 1, 120_000, 'to');
const prof = (await cdp('Profiler.stop')).result.profile; log('profiler off');
const loaf = await ev(`JSON.stringify(window.__loaf)`);
fs.writeFileSync(out, JSON.stringify({ url, tp, loaf: JSON.parse(loaf || '[]'), profile: prof }));
log('saved', out, 'loaf', JSON.parse(loaf || '[]').length);
clearInterval(keepAwake); ws.close();
