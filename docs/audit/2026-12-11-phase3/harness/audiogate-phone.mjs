// ARS-122 W9 on the vivo (ARSANN tab only, no gesture: the context stays suspended): setTargetAtTime calls in 5 s, gate on vs off
// usage: node --experimental-websocket audiogate-phone.mjs '<site base, e.g. http://<mac LAN address>:<port>/arsann-website/en/>'
const BASE = process.argv[2];
const list = await (await fetch('http://localhost:9333/json/list')).json();
const tab = list.find(t => t.type === 'page' && /\/arsann-website\//.test(t.url));
const ws = new WebSocket(tab.webSocketDebuggerUrl); await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
let id = 0; const pending = new Map(); ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id && pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); } };
const cdp = (method, params = {}) => new Promise(r => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async e => (await cdp('Runtime.evaluate', { expression: e, returnByValue: true })).result?.result?.value;
const sleep = ms => new Promise(r => setTimeout(r, ms));
await cdp('Page.enable'); const add = await cdp('Page.addScriptToEvaluateOnNewDocument', { source: `(() => { const o = AudioParam.prototype.setTargetAtTime; window.__at = 0; const C = window.AudioContext; window.__ctxs = [];
  window.AudioContext = class extends C { constructor(...a) { super(...a); window.__ctxs.push(this); } };
  AudioParam.prototype.setTargetAtTime = function (...a) { window.__at++; return o.apply(this, a); }; })()` });
for (const q of ['', '&p3=-audiogate']) {
  await cdp('Page.navigate', { url: `${BASE}?hud=1&quality=medium${q}&v=ac${Date.now()}` });
  for (let t = 0; t < 60; t++) { await sleep(1000); if (await ev(`!!window.__arsann && !document.querySelector('.arsann-loader')`)) break; }
  await ev(`window.__arsann.jump(window.__arsann.splits()[2] + 0.03), 1`); await sleep(4000);
  const a = await ev('window.__at'); await sleep(5000); const b = await ev('window.__at');
  console.log(q || 'gate on (default)', '| context', await ev(`window.__ctxs.map(c => c.state).join(',')`), '| calls in 5 s:', b - a, '| total since load:', b);
}
await cdp('Page.removeScriptToEvaluateOnNewDocument', { identifier: add.result.identifier }); ws.close();
