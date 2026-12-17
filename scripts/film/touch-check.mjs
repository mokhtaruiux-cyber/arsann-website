// ARS-165 (master plan §46.17): a phone check by touch, not by the measurement harness. Real touch swipes (adb shell input swipe), the
// page state read over DevTools without touching it, an optional forced context loss (WEBGL_lose_context) at a story position, and a
// note of a real loss when the page switches by itself (its WebGL canvases go). Screenshots by adb.
// Needs: the phone on USB, `adb forward tcp:9333 localabstract:chrome_devtools_remote`, the page served on the phone (adb reverse), Node 22+.
// usage: DEVICE=<adb serial> PORT=3301 node --experimental-websocket scripts/film/touch-check.mjs <outdir> <url> <lossAtP|none> <stopAtP> [fresh=1]
//   fresh=1 clears this site's stability records first (a first visit); the swipe is tuned for a 1080x2340 screen (SWIPE="x y1 y2 ms")
//   ARS-168: SHOTS="0.075,0.09,…" pictures at those story positions (default: Scenes 05-08); TAB=<url prefix> borrows a tab on another page;
//   each row also has the desert film's state and the desert model's bytes
//   ARS-173: and the city chain's picture (scene:film|still) with the scenes ready
import fs from 'node:fs'; import { execFileSync } from 'node:child_process';
const [out, url, lossArg, stopArg, freshArg = '1'] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
const lossAt = lossArg === 'none' ? null : Number(lossArg), stopAt = Number(stopArg), fresh = freshArg === '1';
const DEV = process.env.DEVICE ? ['-s', process.env.DEVICE] : []; const PORT = process.env.PORT || '3301';
const [SX, SY1, SY2, SMS] = (process.env.SWIPE || '540 1700 1000 380').split(' ');
const tabs = (await (await fetch('http://localhost:9333/json/list')).json()).filter(t => t.type === 'page' && (t.url.includes(`:${PORT}/arsann-website/`) || (process.env.TAB && t.url.startsWith(process.env.TAB))));
const SHOTS = (process.env.SHOTS || '0.25,0.3,0.36,0.44').split(',').map(Number);
const ws = new WebSocket(tabs[0].webSocketDebuggerUrl); await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
let id = 0; const pending = new Map(), log = [], cons = [];
ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id && pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); }
  if (d.method === 'Runtime.consoleAPICalled') { const text = d.params.args.map(a => a.value ?? a.description ?? '').join(' '); if (/\[(gfx|film|scene04)\]|error/i.test(text) || d.params.type === 'error') cons.push({ t: Date.now() - T0, type: d.params.type, text: text.slice(0, 240) }); }
  if (d.method === 'Runtime.exceptionThrown') cons.push({ t: Date.now() - T0, type: 'exception', text: JSON.stringify(d.params.exceptionDetails).slice(0, 300) }); };
const cdp = (method, params = {}) => new Promise(r => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); setTimeout(() => { if (pending.delete(i)) r({ timeout: true }); }, 20000); });
const ev = async e => (await cdp('Runtime.evaluate', { expression: e, returnByValue: true, awaitPromise: true })).result?.result?.value;
const sleep = ms => new Promise(r => setTimeout(r, ms));
let T0 = Date.now();
const STATE = `(() => { const q = s => document.querySelector(s), A = window.__arsann; const f = q('.s04-film');
  return { P: A && A.progress ? +A.progress().toFixed(4) : null, hold: q('.scene-hold:not([data-still])')?.textContent ?? null, note: q('.scene-hold[data-still]')?.textContent?.slice(0, 40) ?? null,
    staticPage: !!q('.s01-static'), loader: !!q('.arsann-loader'), stills: [...document.querySelectorAll('.s01-stills > div[data-on]')].map(d => (d.style.backgroundImage.match(/s\\d-\\d+/) || [''])[0]),
    glCanvases: document.querySelectorAll('.s01-canvas canvas:not([class*=film]), .s02-canvas canvas:not([class*=film])').length, s03: q('.s03-root')?.style.visibility ?? null, carMode: q('.s03-root')?.dataset.carMode ?? null,
    film: f ? { vis: f.style.visibility, op: f.style.opacity } : null, car: q('.s04-car') ? { vis: q('.s04-car').style.visibility, op: q('.s04-car').style.opacity } : null, carCover: 'carCover' in document.documentElement.dataset,
    sky: document.documentElement.dataset.sky ?? null, city: window.__city ? (s => s.shown + '|' + s.ready.join(','))(window.__city.stats()) : null, desertFilm: window.__desertFilm ? { ready: window.__desertFilm.ready, frame: window.__desertFilm.drawnFrame } : null,
    desertModel: performance.getEntriesByType('resource').filter(e => e.name.includes('/models/scene03/')).reduce((a, e) => a + (e.transferSize || 0), 0), filmBytes: performance.getEntriesByType('resource').filter(e => e.name.includes('/film/')).reduce((a, e) => a + (e.transferSize || 0), 0) }; })()`;
const probe = async tag => { const s = await ev(STATE); const row = { t: Date.now() - T0, tag, ...s }; log.push(row); console.log(JSON.stringify(row)); return s; };
const shot = name => { const png = `${out}/${name}.png`; fs.writeFileSync(png, execFileSync('adb', [...DEV, 'exec-out', 'screencap', '-p'], { maxBuffer: 64 << 20 })); return png; };
const swipe = (back = false) => execFileSync('adb', [...DEV, 'shell', 'input', 'swipe', SX, back ? SY2 : SY1, SX, back ? SY1 : SY2, SMS]);
await cdp('Runtime.enable'); await cdp('Page.enable');
if (fresh) await ev(`sessionStorage.removeItem('arsann-gfx-visit-v1'); localStorage.removeItem('arsann-gfx-device-v1'); 1`);
await cdp('Page.navigate', { url }); T0 = Date.now(); await sleep(1500);
for (let i = 0; i < 60; i++) { const s = await probe('load'); if (s && !s.loader && s.P !== null) break; await sleep(1000); }
const splits = await ev(`window.__arsann && window.__arsann.splits ? window.__arsann.splits() : null`); console.log('splits', JSON.stringify(splits));
await sleep(1500); shot('01-start');
let lost = false, n = 0, prevGl = 0;
while (n++ < 400) {
  swipe(); await sleep(650); const s = await probe('swipe');
  if (!s) break;
  if (!lost && prevGl > 0 && s.glCanvases === 0) {   // a real loss: the page switched by itself
    console.log('REAL LOSS SEEN'); lost = true; const t = Date.now(); shot('02-real-loss-seen');
    for (let k = 0; k < 16; k++) { await sleep(250); await probe('after-real-loss+' + (Date.now() - t)); }
    shot('03-after-real-loss-4s');
  }
  prevGl = s.glCanvases;
  if (lossAt !== null && !lost && s.P >= lossAt) {
    const r = await ev(`(() => { const c = [...document.querySelectorAll('.s02-canvas canvas:not([class*=film]), .s01-canvas canvas:not([class*=film])')].find(c => c.offsetParent !== null && c.clientWidth) || document.querySelector('.s02-canvas canvas:not([class*=film]), .s01-canvas canvas:not([class*=film])'); if (!c) return 'no canvas'; const g = c.getContext('webgl2'); const x = g && g.getExtension('WEBGL_lose_context'); if (!x) return 'no extension'; x.loseContext(); return 'lost ' + (c.parentElement.className || ''); })()`);
    console.log('FORCED LOSS', r); lost = true; const t = Date.now();
    for (let k = 0; k < 16; k++) { await sleep(250); await probe('after-loss+' + (Date.now() - t)); if (k === 3) shot('02-after-loss-1s'); }
    shot('03-after-loss-4s');
  }
  if (s.car && s.car.vis === 'visible' && s.carCover && s.P > 0.14 && !log.some(r => r.tag === 'film-shot')) { log.push({ tag: 'film-shot' }); await sleep(400); shot('04-film'); }
  for (const at of SHOTS) if (s.P >= at && !log.some(r => r.tag === 'shot-' + at)) { log.push({ tag: 'shot-' + at }); await sleep(400); shot('06-at-' + at); }
  if (s.P >= stopAt) break;
  if (s.staticPage) { shot('XX-static'); break; }
}
shot('05-end'); await probe('end');
// ARS-170: BACKTO=<P> swipes back (the same swipe reversed) until the story is at or before P, with pictures at SHOTS on the way
const backTo = process.env.BACKTO ? Number(process.env.BACKTO) : null;
if (backTo !== null) for (let k = 0; k < 400; k++) { swipe(true); await sleep(650); const s = await probe('back'); if (!s) break;
  for (const at of SHOTS) if (s.P <= at && !log.some(r => r.tag === 'back-' + at)) { log.push({ tag: 'back-' + at }); await sleep(400); shot('07-back-at-' + at); }
  if (s.P <= backTo) { shot('08-back-end'); break; } }
fs.writeFileSync(`${out}/log.json`, JSON.stringify({ url, lossAt, splits, log, console: cons }, null, 1)); ws.close(); console.log('done', out);
