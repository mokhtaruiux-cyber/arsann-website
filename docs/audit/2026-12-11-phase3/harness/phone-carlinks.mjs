// ARS-122: when each WebGL program is linked and first used on the vivo, plus every frame gap over 100 ms, while the page scrolls like the
// bench normal pass from 0 to TO. usage: node --experimental-websocket phone-carlinks.mjs '<url>' <out.json> [to=0.2] [dwellS=0] (then holds until the mirrors are captured, at most dwellS)
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
const [url, out, to = '0.2'] = process.argv.slice(2);
const ADB = process.env.ADB || 'adb';   // e.g. a wrapper running: adb -P <server port> -s <device> "$@"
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
await cdp('Page.enable');
const init = () => {
  Error.stackTraceLimit = 60; const L = window.__links = []; const byProg = new Map();
  const where = gl => { const c = gl.canvas; let n = c, k = 0, cls = ''; while (n && k < 4 && !cls) { cls = (n.className && typeof n.className === 'string') ? n.className : ''; n = n.parentElement; k++; } return cls || c.id || 'canvas'; };
  for (const C of [WebGL2RenderingContext, WebGLRenderingContext]) {
    const P = C.prototype, link = P.linkProgram, attach = P.attachShader, src = P.shaderSource, info = P.getProgramInfoLog;
    const srcOf = new WeakMap();
    P.shaderSource = function (s, text) { srcOf.set(s, text); return src.call(this, s, text); };
    P.attachShader = function (p, s) { const r = byProg.get(p) ?? {}; const t = srcOf.get(s) ?? ''; const m = /#define SHADER_NAME (\S+)/.exec(t); if (m) r.name = m[1]; if (/void main/.test(t)) { const defs = (t.match(/^#define [A-Z_0-9]+.*$/gm) || []).filter(d => !/SHADER_NAME|PI|RECIPROCAL|EPSILON|LOG2|saturate|whiteComplement|HALF_PI|PI2|PI_HALF|OneOver/.test(d)).join(';'); (r.defs ??= []).push(defs.slice(0, 1500)); if (r.name === 'horse.coat.baked' || /SHADER_NAME horse.coat.baked/.test(t)) (r.src ??= []).push(t); } byProg.set(p, r); return attach.call(this, p, s); };
    P.linkProgram = function (p) { const r = byProg.get(p) ?? {}; r.linkAt = performance.now(); r.P = window.__arsann?.progress?.(); r.canvas = where(this); r.fb = !!this.getParameter(this.FRAMEBUFFER_BINDING); r.size = this.drawingBufferWidth + 'x' + this.drawingBufferHeight; r.stack = (new Error().stack || '').split('\n').slice(2, 60).map(x => x.trim().replace(/https?:\/\/[^/]+\/arsann-website\/_next\/static\/chunks\//, '')).join(' < '); r.i = L.length; L.push(r); byProg.set(p, r); return link.call(this, p); };
    P.getProgramInfoLog = function (p) { const r = byProg.get(p); const t0 = performance.now(); const v = info.call(this, p); if (r && r.firstUse == null) { r.firstUse = t0; r.useP = window.__arsann?.progress?.(); r.blockMs = performance.now() - t0; } return v; };
  }
  window.__gaps = []; let last = 0; const tick = t => { if (last && t - last > 100) window.__gaps.push({ t: last, d: t - last, P: window.__arsann?.progress?.() }); last = t; requestAnimationFrame(tick); }; requestAnimationFrame(tick);
};
const reg = await cdp('Page.addScriptToEvaluateOnNewDocument', { source: `(${init.toString()})()` });
log('navigate', url); await cdp('Page.navigate', { url });
const until = async (f, ms, what) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { if (await f()) return true; } catch {} await sleep(1000); } throw new Error('timeout: ' + what); };
await until(async () => (await ev(`!!(window.__arsann && window.__scrollToTotal) && location.href === ${JSON.stringify(url)}`)), 90_000, 'page');
await until(async () => (await ev(`document.querySelector('[data-glb-ready="true"]') ? 1 : 0`)) === 1, 120_000, 'desert ready');
await sleep(6000);
log('scrolling 0 ->', to);
await ev(`(() => { window.__arsann.jump(0); const t0 = performance.now() + 1500, TO = ${+to}; window.__t0 = t0;
  const step = () => { const P = Math.max(0, (performance.now() - t0) / 90000); window.__scrollToTotal(Math.min(TO, P)); if (P < TO + 0.004) requestAnimationFrame(step); else window.__profDone = 1; };
  requestAnimationFrame(step); return 1; })()`);
await until(async () => (await ev(`window.__profDone || 0`)) === 1, 180_000, 'to');
// ARS-122: then stay at TO (the hand-off) until the car's mirrors are made (mirror glass swapped in) or DWELL seconds pass, still recording
const dwell = +(process.argv[5] || 0);
if (dwell) { log('dwelling up to', dwell, 's'); try { await until(async () => (await ev(`(() => { let n = 0; window.__car?.scene?.traverse(o => { if (o.material?.isMeshBasicMaterial && /^mirror/.test(o.material.name)) n++; }); return n; })()`)) > 0, dwell * 1000, 'mirrors'); log('mirrors made'); } catch { log('dwell ended without mirrors'); } }
await sleep(4000);
const res = await ev(`JSON.stringify({ t0: window.__t0, links: window.__links.map(r => ({ i: r.i, name: r.name, canvas: r.canvas, P: r.P, linkAt: r.linkAt, firstUse: r.firstUse, useP: r.useP, blockMs: r.blockMs, fb: r.fb, stack: (r.stack || '').slice(0, 1500) })), gaps: window.__gaps })`);
fs.writeFileSync(out, res); const j = JSON.parse(res); log('saved', out, 'links', j.links.length, 'gaps', j.gaps.length);
await cdp('Page.removeScriptToEvaluateOnNewDocument', { identifier: reg.result.identifier });
clearInterval(keepAwake); ws.close();
