// W0 probe on the vivo (ARSANN tab only). usage: node --experimental-websocket w0phone.mjs '<url>' <out.json>
import { execFileSync } from 'node:child_process'; import fs from 'node:fs';
const [url, out] = process.argv.slice(2);
const probe = fs.readFileSync(new URL('./w0probe.js', import.meta.url), 'utf8');
const ADB = process.env.ADB || 'adb';   // e.g. a wrapper running: adb -P <server port> -s <device> "$@"
const sleep = ms => new Promise(r => setTimeout(r, ms));
const wake = () => { try { execFileSync(ADB, ['shell', 'input', 'keyevent', 'KEYCODE_WAKEUP'], { timeout: 8000 }); } catch {} };
const tabs = (await (await fetch('http://localhost:9333/json/list')).json()).filter(t => t.type === 'page' && /\/arsann-website\//.test(t.url));
if (!tabs.length) throw new Error('no ARSANN tab');
const ws = new WebSocket(tabs[0].webSocketDebuggerUrl); await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
let id = 0; const pending = new Map();
ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id && pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); } };
const cdp = (method, params = {}) => new Promise(r => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (expr, awaitPromise = false) => { const r = await cdp('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise }); if (r.result?.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 300)); return r.result?.result?.value; };
const keep = setInterval(wake, 30_000); wake();
await cdp('Page.bringToFront'); await cdp('Page.navigate', { url });
const until = async (f, ms, what) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { if (await f()) return; } catch {} await sleep(1500); } throw new Error('timeout: ' + what); };
await until(async () => await ev(`location.href === ${JSON.stringify(url)} && !!window.__arsann && !!window.__perfBench && !document.querySelector('.arsann-loader')`), 120_000, 'page');
for (let t = 0; t < 60; t++) { try { if ((await ev(`(window.__car && window.__car.timings && window.__car.timings.fullMs) || 0`)) > 0) break; await ev(`window.__arsann && window.__arsann.jump(window.__arsann.splits()[2] + 0.01), 1`); } catch (e) { console.log('wait', String(e).slice(0, 80)); } await sleep(4000); }
await sleep(4000);
const ids = await ev(`window.__perfBench.CHECKPOINTS.filter(c => c.renderer === 'car').map(c => c.id)`);
const res = { url, quality: await ev(`JSON.stringify(window.__arsannQuality ? window.__arsannQuality() : null)`).catch(() => null) };
for (const cid of ids) {
  await ev(`(() => { const cp = window.__perfBench.CHECKPOINTS.find(c => c.id === ${JSON.stringify(cid)}); window.__arsann.jump(window.__perfBench.storyP ? window.__perfBench.storyP(cp) : cp.P); return 1; })()`);
  await sleep(6000);
  res[cid] = await ev(`(${probe})(60)`, true);
  console.log(cid, JSON.stringify(res[cid]));
}
fs.writeFileSync(out, JSON.stringify(res, null, 1)); console.log('saved', out);
clearInterval(keep); ws.close();
