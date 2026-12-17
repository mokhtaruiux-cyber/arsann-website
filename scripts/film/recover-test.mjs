// ARS-161 (master plan §46.13): checks the graphics-stability recovery on a real phone (or any Chrome reachable over DevTools on :9333).
//   node --experimental-websocket scripts/film/recover-test.mjs <http://localhost:PORT/arsann-website/> <out.json> [--lang en|ar] [--query q]
// 1. cold load (?film=auto&quality=medium), the reader taken to Scene 06 (through the gates), position noted;
// 2. a context loss forced on the Earth's canvas (WEBGL_lose_context: the canvas stays on the page, as in a real GPU-process restart);
// 3. every second for 90 s: the rebuild (the page's canvases, the loader), the story position, the gate message, until the position is back;
// 4. a reload in the same tab with ?film=auto: the record now gives Scene 04 as film (the loss happened in the car world);
// 5. a second forced loss in the visit: the still-image page is expected (no third attempt, no reload);
// 6. the test origin's two stability records are removed again (nothing else is touched).
import fs from 'node:fs';
const args = process.argv.slice(2); const flag = (k, d = null) => { const i = args.indexOf('--' + k); return i < 0 ? d : args[i + 1]; };
const [base, out] = args; const lang = flag('lang', 'en'), query = flag('query', 'film=auto&quality=medium');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const tabs = (await (await fetch('http://localhost:9333/json/list')).json()).filter(t => t.type === 'page' && t.url.startsWith(new URL(base).origin + '/arsann-website/'));
if (!tabs.length) throw new Error('no ARSANN tab open');
const ws = new WebSocket(tabs[0].webSocketDebuggerUrl); await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
let id = 0; const pending = new Map(), consoleLines = [];
ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id && pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); }
  if (d.method === 'Runtime.consoleAPICalled') consoleLines.push([Date.now(), d.params.type, d.params.args.map(a => a.value ?? a.description ?? '').join(' ').slice(0, 200)]); };
const cdp = (method, params = {}, ms = 20000) => new Promise(r => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); setTimeout(() => { if (pending.delete(i)) r({ timeout: true }); }, ms); });
const E = async expr => { const r = await cdp('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }); return r.result?.result?.value; };
await cdp('Page.enable'); await cdp('Runtime.enable'); await cdp('Page.bringToFront');
const url = `${base}${lang}/?${query}`;
const CLEAR = `(() => { try { sessionStorage.removeItem('arsann-gfx-visit-v1'); localStorage.removeItem('arsann-gfx-device-v1'); } catch {} return true; })()`;
const STATE = `(() => { const A = window.__arsann, ec = document.querySelector('.s01-canvas canvas'), eg = ec && (ec.getContext('webgl2') || ec.getContext('webgl'));
  return { P: A ? +A.progress().toFixed(4) : null, earthGL: !!eg && !eg.isContextLost(), canvases: document.querySelectorAll('canvas').length, loader: !!document.querySelector('.arsann-loader'),
  hold: !!document.querySelector('.scene-hold'), static: !!document.querySelector('.s01-static'), film: !!window.__film, car: !!window.__car, lang: document.documentElement.lang,
  visit: JSON.parse(sessionStorage.getItem('arsann-gfx-visit-v1') || '[]').length, device: JSON.parse(localStorage.getItem('arsann-gfx-device-v1') || '[]').map(l => l.phase) }; })()`;
// the first canvas of the page with a live WebGL context (the Earth's is gone past the dive): its context is lost on purpose
const LOSE = `(() => { for (const c of document.querySelectorAll('canvas')) { let gl = null; try { gl = c.getContext('webgl2') || c.getContext('webgl'); } catch { continue; }
  if (!gl || gl.isContextLost()) continue; const x = gl.getExtension('WEBGL_lose_context'); if (!x) continue; x.loseContext(); return 'lost: ' + ((c.parentElement && c.parentElement.className) || c.className || 'canvas').toString().split(' ')[0]; } return 'no live WebGL canvas'; })()`;
const result = { url, steps: [] }; const log = (k, v) => { result.steps.push([Date.now(), k, v]); console.log(k, JSON.stringify(v)); };
const wake = setInterval(() => { try { import('node:child_process').then(({ execFileSync }) => { const A = (process.env.ADB || 'adb').split(' '); execFileSync(A[0], [...A.slice(1), 'shell', 'input', 'keyevent', 'KEYCODE_WAKEUP'], { timeout: 8000 }); }).catch(() => {}); } catch {} }, 5000);
const until = async (expr, ms) => { const end = Date.now() + ms; while (Date.now() < end) { try { if (await E(expr)) return true; } catch {} await sleep(700); } return false; };

await cdp('Page.navigate', { url }); await sleep(2000); await E(CLEAR);
await cdp('Page.navigate', { url }); await sleep(2500);
log('engine', await until('!!window.__arsann && !document.querySelector(".arsann-loader")', 90000));
// to Scene 06 (the second live car scene): through the desert and car gates, with storyNav-like jumps the gate clamps
const s = await E('window.__arsann.splits()'); const target = s[4] + 0.3 * ((s[5] ?? s[4] + 0.05) - s[4]);
log('target', { P: +target.toFixed(4), scene06Start: s[4] });
const reached = await until(`(() => { const A = window.__arsann; if (A.progress() >= ${target} - 0.002) return true; A.jump(${target}); return false; })()`, 150000);
await sleep(4000); const before = await E(STATE); log('before', { reached, ...before });
// a real loss may already have happened on the way (the Realme meets them): then that one is followed instead of a forced one
const real = before.visit > 0; const t1 = real ? (await E(`JSON.parse(sessionStorage.getItem('arsann-gfx-visit-v1'))[0].at`)) - (await E('Date.now()')) + Date.now() : Date.now();
log(real ? 'a real loss came first: following its recovery' : 'lose 1', real ? await E(`sessionStorage.getItem('arsann-gfx-visit-v1')`) : await E(LOSE));
let back = null; const want = before.P;
// restored: the page is back where the reader was, the Earth's context draws again, no "preparing" note (also the gates' note on the way)
for (let k = 0; k < 170; k++) { await sleep(1000); const st = await E(STATE).catch(() => null); const ok = st && st.earthGL && !st.loader && !st.hold && st.P !== null && Math.abs(st.P - want) < 0.003;
  if (k % 5 === 0 || ok) log(`+${((Date.now() - t1) / 1000).toFixed(0)}s`, st);
  if (ok) { back = Date.now() - t1; break; } }
log('restored', { ms: back });
await cdp('Page.navigate', { url }); await sleep(2500);
log('reload engine', await until('!!window.__arsann && !document.querySelector(".arsann-loader")', 170000));
await until(`(() => { const A = window.__arsann, s = A.splits(), w = s[2] + 0.4 * (s[3] - s[2]); if (A.progress() >= w - 0.002) return true; A.jump(w); return false; })()`, 120000);
await sleep(3000); log('reload state (Scene 04)', { ...(await E(STATE)), backend: await E(`(() => { const f = window.__film; return f ? 'film' : 'realtime'; })()`) });
log('lose 2', await E(LOSE)); await sleep(5000); log('after second loss', await E(STATE));
await E(CLEAR); log('records cleared', await E(STATE));
result.console = consoleLines.filter(l => /\[gfx\]|\[film\]|context/i.test(l[2]));
fs.writeFileSync(out, JSON.stringify(result, null, 1)); clearInterval(wake); ws.close();
