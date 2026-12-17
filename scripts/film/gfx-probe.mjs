// ARS-160 (master plan §46.12): graphics-stability probe for a real phone. Repeats cold loads of the page that build the live car world and
// records, on one clock (the phone's), what the page was doing and what Android and the GPU driver saw, so a lost WebGL context can be tied
// to a build step. Read-only on the phone: no setting is changed, no log is cleared, only the ARSANN tab is driven.
//   node --experimental-websocket scripts/film/gfx-probe.mjs <http://localhost:PORT/arsann-website/> <outDir> [--loads 8] [--query 'quality=medium&hud=1']
//   phone setup as for measure.mjs: one ARSANN tab open; adb forward tcp:9333 localabstract:chrome_devtools_remote; adb reverse tcp:PORT tcp:PORT
// Per load: the page (diagnostics build) is opened cold, taken to the horse walk (where the live car world builds), then into Scene 04 and to
// Scene 05 (where the mirror captures and the rest of the build finish), ~70 s in all. Recorded:
//   page:    the car build's slow steps (performance measures 'car:*'), console lines, every webglcontextlost / creation error with its
//            canvas, the engine's GPU allocation estimate per context and the JS heap, each second;
//   phone:   MemAvailable and swap, the RSS of Chrome's processes, the GPU process's graphics memory (dumpsys meminfo: Gfx dev, EGL and GL
//            mtrack), every 2 s; Chrome's and the GPU driver's log lines (logcat main/system/crash, from now on); the process-exit records.
import fs from 'node:fs'; import path from 'node:path';
import { spawn, execFileSync } from 'node:child_process';

const args = process.argv.slice(2); const flag = (k, d = null) => { const i = args.indexOf('--' + k); return i < 0 ? d : args[i + 1]; };
const [base, outDir] = args; if (!base || !outDir) { console.error('usage: gfx-probe.mjs <baseURL> <outDir> [--loads N] [--query q]'); process.exit(2); }
const loads = Number(flag('loads', 8)), query = flag('query', 'quality=medium&hud=1');
fs.mkdirSync(outDir, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const ADB = (process.env.ADB || 'adb').split(' ');
const adb = (a, timeout = 20000) => execFileSync(ADB[0], [...ADB.slice(1), ...a], { timeout, maxBuffer: 64 << 20 }).toString();
const digits = t => t.replace(/[٠-٩]/g, c => String(c.charCodeAt(0) - 0x660)).replace(/٫/g, '.');   // some ROMs print Arabic-Indic digits

// ---- phone side: logcat from now on (epoch seconds), and a memory sampler
const logFile = path.join(outDir, 'logcat.txt');
const logcat = spawn(ADB[0], [...ADB.slice(1), 'logcat', '-v', 'epoch', '-b', 'main,system,crash', '-T', '1'], { stdio: ['ignore', fs.openSync(logFile, 'a'), 'ignore'] });
const samples = []; let sampling = true;
const sampler = (async () => {
  while (sampling) {
    try {
      const t = digits(adb(['shell', 'date +%s.%N; grep -E "MemAvailable|SwapFree" /proc/meminfo; ps -A -o PID,RSS,NAME | grep com.android.chrome']));
      const [at, ...rest] = t.trim().split('\n'); const s = { t: Math.round(parseFloat(at) * 1000), procs: {} };
      for (const l of rest) { let m = l.match(/^(MemAvailable|SwapFree):\s+(\d+)/); if (m) { s[m[1]] = Math.round(+m[2] / 1024); continue; }
        m = l.trim().match(/^(\d+)\s+(\d+)\s+(\S+)/); if (m) s.procs[m[3].replace('com.android.chrome', 'chrome')] = { pid: +m[1], rssMB: Math.round(+m[2] / 1024) }; }
      const gpu = Object.entries(s.procs).find(([n]) => n.includes('privileged_process'));
      if (gpu) { const g = digits(adb(['shell', `dumpsys meminfo ${gpu[1].pid}`]));
        const row = k => { const m = g.match(new RegExp(`^\\s*${k}\\s+(\\d+)`, 'm')); return m ? Math.round(+m[1] / 1024) : null; };
        s.gpuProc = { name: gpu[0], gfxDevMB: row('Gfx dev'), eglMtrackMB: row('EGL mtrack'), glMtrackMB: row('GL mtrack'), pssMB: row('TOTAL') }; }
      samples.push(s);
    } catch (e) { samples.push({ t: Date.now(), error: String(e).slice(0, 120) }); }
    await sleep(2000);
  }
})();

// ---- page side
const tabs = (await (await fetch('http://localhost:9333/json/list')).json()).filter(t => t.type === 'page' && t.url.startsWith(new URL(base).origin + '/arsann-website/'));
if (!tabs.length) throw new Error('no ARSANN tab open on the phone');
const ws = new WebSocket(tabs[0].webSocketDebuggerUrl); await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
let id = 0; const pending = new Map();
ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id && pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); } };
const cdp = (method, params = {}, ms = 15000) => new Promise(r => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); setTimeout(() => { if (pending.delete(i)) r({ timeout: true }); }, ms); });
const E = async expr => { const r = await cdp('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }); return r.result?.result?.value; };
const PAGE_LOG = `(() => { if (window.__gfxLog) return; const L = window.__gfxLog = [], now = () => Date.now();
  try { new PerformanceObserver(l => { for (const e of l.getEntries()) if (e.name.startsWith('car:')) L.push([Math.round(performance.timeOrigin + e.startTime), 'step', e.name.slice(4), Math.round(e.duration)]); }).observe({ entryTypes: ['measure'] }); } catch {}
  const who = c => (c && (c.closest?.('[class]')?.className || c.parentElement?.className || c.className) || '?').toString().slice(0, 40);
  document.addEventListener('webglcontextlost', e => L.push([now(), 'lost', who(e.target), String(e.statusMessage || '')]), true);
  document.addEventListener('webglcontextrestored', e => L.push([now(), 'restored', who(e.target)]), true);
  document.addEventListener('webglcontextcreationerror', e => L.push([now(), 'createerror', who(e.target), String(e.statusMessage || '')]), true);
  for (const k of ['info', 'warn', 'error']) { const o = console[k].bind(console); console[k] = (...a) => { L.push([now(), k, a.map(x => typeof x === 'string' ? x : (x?.message || '')).join(' ').slice(0, 160)]); o(...a); }; }
  addEventListener('error', e => L.push([now(), 'pageerror', String(e.message).slice(0, 160)]));
  setInterval(() => { const c = window.__perfCollector; let g = null; try { g = c ? c.gpuEstimateMB() : null; } catch {}
    const car = window.__car; const mem = car?.renderer?.info?.memory;
    L.push([now(), 'mem', { gpuMB: g?.total ?? null, byCtx: g?.byContext ?? null, heapMB: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null,
      carGeo: mem?.geometries ?? null, carTex: mem?.textures ?? null, carProg: car?.renderer?.info?.programs?.length ?? null, P: window.__arsann ? +window.__arsann.progress().toFixed(4) : null }]); }, 1000);
})()`;
await cdp('Page.enable'); await cdp('Network.enable'); await cdp('Network.setCacheDisabled', { cacheDisabled: true });
await cdp('Page.addScriptToEvaluateOnNewDocument', { source: PAGE_LOG });
// ARS-161: every load starts as a first visit (the page's stability record would otherwise turn later loads into the still-image page);
// the record each load writes is read back before the next load (r.gfx)
await cdp('Page.addScriptToEvaluateOnNewDocument', { source: `(() => { try { sessionStorage.removeItem('arsann-gfx-visit-v1'); localStorage.removeItem('arsann-gfx-device-v1'); } catch {} })()` });
const wake = () => { try { adb(['shell', 'input', 'keyevent', 'KEYCODE_WAKEUP'], 8000); } catch { /* the owner keeps it on */ } };
const keep = setInterval(wake, 5000); wake();
const exitsBefore = digits(adb(['shell', 'dumpsys activity exit-info com.android.chrome'], 30000));

const results = [];
for (let n = 0; n < loads; n++) {
  const t0 = Date.now(), r = { load: n + 1, t0, phoneT0: null };
  await cdp('Storage.clearDataForOrigin', { origin: new URL(base).origin, storageTypes: 'cache_storage' });   // the test origin's scene cache only
  await cdp('Page.bringToFront');   // a background tab is throttled (rAF paused): the scenes would never draw
  await cdp('Page.navigate', { url: `${base}en/?${query}` }); await sleep(2500);
  const until = async (expr, ms) => { const end = Date.now() + ms; while (Date.now() < end) { try { if (await E(expr)) return true; } catch { /* page busy */ } await sleep(500); } return false; };
  r.phoneT0 = await E('Date.now()');   // the phone's clock (the samples and logcat use it)
  r.engine = await until('!!window.__arsann && !document.querySelector(".arsann-loader")', 60000);
  const lostNow = () => E('(window.__gfxLog || []).some(x => x[0] && x[1] === "lost")');
  const goTo = async (where, ms) => { const end = Date.now() + ms; while (Date.now() < end) { if (await lostNow()) return 'lost';
      const v = await E(`(() => { const A = window.__arsann; if (!A) return 'gone'; const s = A.splits(), want = ${where}; if (A.progress() >= want - 0.0005) return 'there'; A.jump(want); return 'held'; })()`);
      if (v === 'there' || v === 'gone') return v; await sleep(700); } return 'held'; };
  if (r.engine) {
    r.horse = await goTo('s[1] + 0.002', 60000);                                   // the horse walk: the live car world builds from here
    r.carReady = await until('(() => { const A = window.__arsann; if (!A) return true; const s = A.splits(); A.jump(s[2] + 0.01); return A.progress() >= s[2] + 0.005; })()', 70000);
    // inside Scene 04, scrolled forward and back for 12 s as a reader would while the rest of the car world builds (the harness runs that
    // met the losses were scrolling here)
    if (!(await lostNow())) { const s0 = Date.now(); while (Date.now() - s0 < 12000 && !(await lostNow())) { const k = ((Date.now() - s0) % 6000) / 6000, x = k < 0.5 ? k * 2 : 2 - k * 2;
        await E(`(() => { const A = window.__arsann; if (!A) return; const s = A.splits(); A.jump(s[2] + (0.1 + 0.85 * ${x.toFixed(3)}) * (s[3] - s[2])); })()`); await sleep(100); } }
    if (!(await lostNow())) { await goTo('s[3] + 0.0004', 15000); await sleep(14000); }               // Scene 05: the mirror captures, the rest of the build
  }
  // ARS-161: after a loss, follow the page's own recovery for up to 160 s: the wait while Chrome blocks WebGL for the site, the in-place
  // rebuild (the page back, its canvases drawing again) or the still-image page; then the record the page kept of the incident
  if (await lostNow()) { const r0 = Date.now(); r.recovery = [];
    while (Date.now() - r0 < 160000) { const st = await E('({ t: Date.now(), page: !!window.__arsann, loader: !!document.querySelector(".arsann-loader"), waiting: !!document.querySelector(".scene-hold"), still: !!document.querySelector(".s01-static"), canvases: document.querySelectorAll("canvas").length, P: window.__arsann ? +window.__arsann.progress().toFixed(4) : null })').catch(() => null);
      if (st) r.recovery.push(st); if (st && (st.still || (st.page && !st.loader && !st.waiting && st.canvases > 0 && Date.now() - r0 > 4000))) break; await sleep(2000); } }
  r.record = await E('JSON.parse(sessionStorage.getItem("arsann-gfx-visit-v1") || "[]")').catch(() => null);
  r.log = await E('window.__gfxLog || []') ?? [];
  r.lost = r.log.filter(x => x[1] === 'lost' || x[1] === 'createerror');
  r.seconds = Math.round((Date.now() - t0) / 1000); r.phoneT1 = await E('Date.now()');
  r.state = await E('({ car: !!window.__car, carCover: "carCover" in document.documentElement.dataset, mode: document.querySelector(".s03-root")?.dataset.carMode ?? null, canvases: document.querySelectorAll("canvas").length })');
  results.push(r);
  console.log(`load ${n + 1}: engine ${r.engine} horse ${r.horse} carReady ${r.carReady} lost ${r.lost.length} (${r.lost.map(x => x[2]).join(', ')}) ${r.seconds}s${r.record?.length ? ` record ${JSON.stringify(r.record.map(l => [l.phase, l.P, l.ready]))}` : ''}${r.recovery ? ` recovery ${JSON.stringify(r.recovery.at(-1))} after ${Math.round((r.recovery.at(-1)?.t - r.recovery[0]?.t) / 1000)}s` : ''}`);
  fs.writeFileSync(path.join(outDir, 'loads.json'), JSON.stringify({ base, query, results, samples }, null, 1));
}
clearInterval(keep); sampling = false; await sampler; logcat.kill(); ws.close();
const exitsAfter = digits(adb(['shell', 'dumpsys activity exit-info com.android.chrome'], 30000));
fs.writeFileSync(path.join(outDir, 'exit-info-before.txt'), exitsBefore); fs.writeFileSync(path.join(outDir, 'exit-info-after.txt'), exitsAfter);
fs.writeFileSync(path.join(outDir, 'loads.json'), JSON.stringify({ base, query, results, samples }, null, 1));
console.log('done', results.filter(r => r.lost.length).length, 'of', results.length, 'loads lost a context');
