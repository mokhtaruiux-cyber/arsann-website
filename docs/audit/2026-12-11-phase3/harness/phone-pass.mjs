// One bench run on the vivo (ARSANN tab only), driven through the HUD buttons. usage: node --experimental-websocket phone-pass.mjs '<url>' <out.json>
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
// ARS-122: HUD bench runs on the vivo (ARSANN tab only): fresh page load, optional wait for the full car world, then each action in turn
// (cp = checkpoints quick, pn/pf/pr = passes). usage: node --experimental-websocket phone-pass.mjs '<url>' <out.json> <acts e.g. cp,pn> [warm=1]
const acts = (process.argv[4] || 'cp').split(','), warmCar = (process.argv[5] ?? '1') === '1';
const keep = setInterval(wake, 5_000); wake();   // every 5 s: with 30 s, 3 of 12 bisect legs held 16-51 s frameless gaps
await cdp('Page.bringToFront'); await cdp('Page.navigate', { url });
const until = async (f, ms, what) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { if (await f()) return; } catch {} await sleep(1500); } throw new Error('timeout: ' + what); };
await until(async () => await ev(`location.href === ${JSON.stringify(url)} && !!window.__arsann && !!window.__perfBench && !document.querySelector('.arsann-loader')`), 120_000, 'page');
if (warmCar) { for (let t = 0; t < 80; t++) { try { if ((await ev(`(window.__car && window.__car.timings && window.__car.timings.fullMs) || 0`)) > 0) break; await ev(`window.__arsann && window.__arsann.jump(window.__arsann.splits()[2] + 0.01), 1`); } catch {} await sleep(1500); }
  await ev(`window.__arsann.jump(0), 1`); await sleep(5000); }
const names = { cp: 'cp', cpall: 'cpall', pn: 'pass-normal', pf: 'pass-fast', pr: 'pass-reverse' };
const res = { url, warmCar, quality: await ev(`JSON.stringify(window.__arsannQuality ? window.__arsannQuality() : null)`).catch(() => null), runs: [] };
for (const a of acts) {
  const n0 = await ev(`window.__perfBench.results.length`);
  await ev(`document.querySelector('[data-act=${a}]').click(), 1`);
  await until(async () => (await ev(`window.__perfBench.results.length`)) > n0 && !(await ev(`window.__perfBench.status.running`)), 900_000, a);
  const r = JSON.parse(await ev(`JSON.stringify(window.__perfBench.results[window.__perfBench.results.length - 1])`));
  res.runs.push({ act: names[a] ?? a, result: r }); console.log(a, 'done');
  await sleep(4000);
}
res.device = JSON.parse(await ev(`JSON.stringify(window.__perfBench.report().device)`));
fs.writeFileSync(out, JSON.stringify(res)); console.log('saved', out);
clearInterval(keep); ws.close();
