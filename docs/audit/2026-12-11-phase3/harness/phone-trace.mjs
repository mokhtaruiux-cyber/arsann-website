// ARS-122 hand-off root cause: one normal pass on the vivo (ARSANN tab only) with a Chrome trace (all processes) recorded only around the
// desert -> car boundary, plus the CPU clock of each core sampled during it. usage: node --experimental-websocket phone-trace.mjs '<url>' <out prefix>
import { execFileSync, spawn } from 'node:child_process'; import fs from 'node:fs'; import zlib from 'node:zlib';
const [url, out] = process.argv.slice(2);
const ADB = process.env.ADB || 'adb';   // e.g. a wrapper running: adb -P <server port> -s <device> "$@"
const sleep = ms => new Promise(r => setTimeout(r, ms));
const wake = () => { try { execFileSync(ADB, ['shell', 'input', 'keyevent', 'KEYCODE_WAKEUP'], { timeout: 8000 }); } catch {} };
const list = await (await fetch('http://localhost:9333/json/list')).json();
const tab = list.find(t => t.type === 'page' && /\/arsann-website\//.test(t.url)); if (!tab) throw new Error('no ARSANN tab');
const browserWs = (await (await fetch('http://localhost:9333/json/version')).json()).webSocketDebuggerUrl;
const link = async u => { const ws = new WebSocket(u); await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; }); let id = 0; const pending = new Map(), events = [];
  ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id && pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); } else if (d.method) events.push(d); };
  return { ws, events, cdp: (method, params = {}) => new Promise(r => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); }) }; };
const page = await link(tab.webSocketDebuggerUrl), br = await link(browserWs);
const ev = async (expr) => { const r = await page.cdp('Runtime.evaluate', { expression: expr, returnByValue: true }); if (r.result?.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 300)); return r.result?.result?.value; };
const keep = setInterval(wake, 5_000); wake();
await page.cdp('Page.bringToFront'); await page.cdp('Page.navigate', { url });
const until = async (f, ms, what) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { if (await f()) return; } catch {} await sleep(400); } throw new Error('timeout: ' + what); };
await until(async () => await ev(`location.href === ${JSON.stringify(url)} && !!window.__arsann && !!window.__perfBench && !document.querySelector('.arsann-loader')`), 120_000, 'page');
for (let t = 0; t < 80; t++) { try { if ((await ev(`(window.__car && window.__car.timings && window.__car.timings.fullMs) || 0`)) > 0) break; await ev(`window.__arsann.jump(window.__arsann.splits()[2] + 0.01), 1`); } catch {} await sleep(1500); }
await ev(`window.__arsann.jump(0), 1`); await sleep(5000);
const B = await ev(`window.__arsann.splits()[2]`);
const n0 = await ev(`window.__perfBench.results.length`);
await ev(`document.querySelector('[data-act=pn]').click(), 1`);
await until(async () => (await ev(`window.__arsann.progress()`)) > B - 0.03, 200_000, 'approach');
// CPU clocks (little cluster cpu0, big cluster cpu6) and the core each Chrome page / GPU main thread is on, ~every 30 ms, phone wall clock
const loop = `R=$(ps -A -T -o PID,TID,CMD | awk '$3=="CrRendererMain"||$3=="CrGpuMain"{printf "/proc/%s/task/%s/stat ", $1, $2}'); echo "files $R";
for i in $(seq 1 260); do echo "$(date +%s.%N) $(cat /sys/devices/system/cpu/cpu0/cpufreq/scaling_cur_freq /sys/devices/system/cpu/cpu6/cpufreq/scaling_cur_freq | tr '\\n' ' ') $(awk '{printf "%s:%s:%s:%s ", FILENAME, $2, $39, $14+$15}' $R)"; sleep 0.02; done`;
const freq = spawn(ADB, ['shell', loop]);
let freqOut = ''; freq.stdout.on('data', d => { freqOut += d; });
await br.cdp('Tracing.start', { transferMode: 'ReturnAsStream', traceConfig: { recordMode: 'recordContinuously', enableSampling: false,
  includedCategories: ['toplevel', 'gpu', 'gpu.service', 'gpu.decoder', 'cc', 'viz', 'v8', 'blink', 'blink.user_timing', 'renderer.scheduler', 'disabled-by-default-devtools.timeline', 'disabled-by-default-devtools.timeline.frame', 'disabled-by-default-v8.gc'] } });
const tTrace = Date.now();
await page.cdp('Runtime.evaluate', { expression: `performance.mark('ho-sync ' + Date.now())` });
await page.cdp('Runtime.evaluate', { expression: `(() => { const B = ${B}, edges = [[B - 0.006, 'ho-win-start'], [B, 'ho-boundary'], [B + 0.006, 'ho-win-end']]; let k = 0;
  const f = () => { const P = window.__arsann.progress(); while (k < edges.length && P >= edges[k][0]) { performance.mark(edges[k][1] + ' ' + Date.now()); k++; } if (k < edges.length) requestAnimationFrame(f); }; requestAnimationFrame(f); })()` });
await until(async () => (await ev(`window.__arsann.progress()`)) > B + 0.02, 60_000, 'past');
await br.cdp('Tracing.end');
await until(async () => br.events.some(e => e.method === 'Tracing.tracingComplete'), 60_000, 'trace complete');
const handle = br.events.find(e => e.method === 'Tracing.tracingComplete').params.stream; let chunks = [];
for (;;) { const r = (await br.cdp('IO.read', { handle, size: 1 << 20 })).result; chunks.push(r.base64Encoded ? Buffer.from(r.data, 'base64') : Buffer.from(r.data)); if (r.eof) break; }
await br.cdp('IO.close', { handle });
fs.writeFileSync(`${out}.trace.json.gz`, zlib.gzipSync(Buffer.concat(chunks)));
await until(async () => (await ev(`window.__perfBench.results.length`)) > n0 && !(await ev(`window.__perfBench.status.running`)), 300_000, 'pass');
const r = JSON.parse(await ev(`JSON.stringify(window.__perfBench.results[window.__perfBench.results.length - 1])`));
try { freq.kill(); } catch {}
fs.writeFileSync(`${out}.json`, JSON.stringify({ url, B, traceMs: Date.now() - tTrace, freq: freqOut, result: r }));
const h = r.handoffs.find(x => x.id === 'desert→car'), d = h.renderers.find(x => x.id === 'desert');
console.log(`saved ${out}: window ${h.fps} fps, desert cpu ${d.cpuSubmitMs.p50} ms, frames ${d.framesDrawn}, max frame ${Math.max(...r.perScene.map(s => s.frameMs.max || 0))}`);
clearInterval(keep); page.ws.close(); br.ws.close();
