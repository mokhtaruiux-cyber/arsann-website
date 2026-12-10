import { collector, installCollector, rows, snapshot, stats, story } from './collector';
import { bench } from './bench';
import { perf } from './flags';
import { qualitySummary } from './quality';
import './visibility';   // ARS-120: window.__perfVis (car-world visibility audit), diagnostics builds only

/** Phase 0 diagnostics panel (ARS-119, marker ARSANN_PERF_PHASE0). Plain DOM, refreshed 4× a second; it collapses to one status line while a
 *  benchmark runs, so it covers as few pixels as possible. Touch targets are large enough for a phone. The panel itself never changes a scene. */
export function mountHud() {
  installCollector();
  const root = document.createElement('div'); root.id = 'arsann-perf'; root.setAttribute('data-lenis-prevent', ''); root.setAttribute('dir', 'ltr');
  root.style.cssText = 'position:fixed;left:6px;top:6px;z-index:2147483647;max-width:min(560px,calc(100vw - 12px));max-height:calc(100vh - 12px);overflow:auto;background:rgba(10,10,8,.86);color:#eee;font:11px/1.35 ui-monospace,Menlo,monospace;padding:6px 8px;border-radius:6px;pointer-events:auto;-webkit-text-size-adjust:none';
  root.innerHTML = `<div data-h style="display:flex;gap:6px;align-items:center"><b>PERF</b><span data-head style="flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis"></span><button data-act="toggle">–</button></div>
<div data-body><div data-l1></div><canvas data-graph width="440" height="70" style="width:220px;height:35px;display:block;margin:3px 0"></canvas><div data-l2></div><div data-rs></div><div data-l3></div>
<div data-status style="color:#f2c94c;margin:3px 0"></div>
<div data-btns style="display:flex;flex-wrap:wrap;gap:4px;margin:4px 0">
<button data-act="cp">Checkpoints quick</button><button data-act="cpall">All checkpoints</button><button data-act="mq">Matrix quick</button><button data-act="mf">Matrix full</button>
<button data-act="pn">Pass normal</button><button data-act="pf">Pass fast</button><button data-act="pr">Pass reverse</button><button data-act="soak">Soak 5 min</button>
<button data-act="send">Send to Mac</button><button data-act="copy">Copy</button><button data-act="dl">Download</button><button data-act="stop">Stop</button></div>
<pre data-out style="white-space:pre-wrap;margin:0;max-height:30vh;overflow:auto;color:#cfe"></pre></div>`;
  root.querySelectorAll('button').forEach(b => { b.style.cssText = 'font:inherit;color:#111;background:#ddd;border:0;border-radius:4px;padding:6px 8px;min-height:30px'; });
  document.body.appendChild(root);
  const $ = (k: string) => root.querySelector(`[data-${k}]`) as HTMLElement;
  let open = true; const body = $('body'); const out = $('out');
  const show = (t: string) => { out.textContent = t; };
  // every run saves into one file on the Mac after each step and again at the end (or on an error), so a run cut short still arrives
  const run = async (kind: string, f: () => Promise<unknown>) => { if (bench.status.running) return; setOpen(false); bench.beginLive(kind);
    try { const r = await f(); bench.results.push(r); show(bench.summaryText({ results: [r] })); } catch (e) { bench.logError(e); bench.status.running = false; show('error: ' + String(e)); }
    await autoSend(bench.live.id); setOpen(true); };
  const autoSend = async (id?: string) => { try { const r = await bench.upload(bench.report(), id); show(out.textContent + `\n→ saved on the Mac: ${r.file}`); } catch { show(out.textContent + '\n(not sent: no LAN upload here — use Copy or Download)'); } };
  addEventListener('error', e => bench.logError(e.error ?? e.message)); addEventListener('unhandledrejection', e => bench.logError(e.reason));
  const setOpen = (v: boolean) => { open = v; body.style.display = v ? '' : 'none'; ($('h').querySelector('[data-act=toggle]') as HTMLElement).textContent = v ? '–' : '+'; };
  root.addEventListener('click', e => {
    const a = (e.target as HTMLElement).closest('button')?.getAttribute('data-act'); if (!a) return; e.stopPropagation();
    if (a === 'toggle') setOpen(!open);
    else if (a === 'cp') void run('cp', () => bench.checkpoints());
    else if (a === 'cpall') void run('cpall', () => bench.checkpoints(bench.CHECKPOINTS.map(c => c.id)));
    else if (a === 'pn') void run('pass-normal', () => bench.pass('normal'));
    else if (a === 'pf') void run('pass-fast', () => bench.pass('fast'));
    else if (a === 'pr') void run('pass-reverse', () => bench.pass('reverse'));
    else if (a === 'soak') void run('soak', () => bench.soak(5));
    else if (a === 'mq') bench.startMatrix('quick');
    else if (a === 'mf') bench.startMatrix('full');
    else if (a === 'stop') bench.stop();
    else if (a === 'send') void bench.upload().then(r => show(`saved on the Mac: ${r.file}`), () => show('not sent: this server has no upload (use the LAN preview with PERF=1), or the Mac is not reachable'));
    else if (a === 'copy') void bench.copy().then(ok => show(ok ? 'summary copied' : bench.summaryText()));
    else if (a === 'dl') bench.download();
  });

  const g = ($('graph') as HTMLCanvasElement).getContext('2d')!;
  const fmt = (v: number | null | undefined, d = 1) => v == null || !Number.isFinite(v) ? '–' : v.toFixed(d);
  const window_ = (ms: number) => { const f = collector.frame(), now = performance.now(); const rs = rows(f - 900, f + 1); const first = rs.find(r => r.wall >= now - ms); return first ? first.frame : f; };
  const tick = () => {
    const P = collector.progress(), sp = story().spans, si = collector.sceneIndex(P), cp = bench.nearestCheckpoint(P);
    $('head').textContent = `${sp[si]?.id ?? '?'} · P ${P.toFixed(4)}${cp ? ` · ${cp.id}` : ''} · ${perf.config || 'baseline'} · q ${(() => { const q = qualitySummary(); return `${q.mode}${q.source === 'profile' ? '(auto)' : ''} ${q.fps}`; })()}${bench.status.running ? ' · ' + bench.status.text : ''}`;
    if (!open) return;
    const f = collector.frame(); const s1 = stats(window_(1000), f + 1), s5 = stats(window_(5000), f + 1, performance.now() - 5000, performance.now());
    $('l1').textContent = `fps ${fmt(s1.fps)} (1 s) ${fmt(s5.fps)} (5 s) · frame p50 ${fmt(s5.frameMs.p50)} p95 ${fmt(s5.frameMs.p95)} p99 ${fmt(s5.frameMs.p99)} max ${fmt(s5.frameMs.max, 0)} ms · dropped ${fmt(s5.droppedPct)} % · >50 ms ${s5.longFrames.over50} · vsync ${fmt(collector.interval())} ms`;
    const snap = snapshot(); const m = snap.memory.slice(-1)[0];
    $('l2').textContent = `main thread p50 ${fmt(s5.appMainThreadMs.p50)} p95 ${fmt(s5.appMainThreadMs.p95)} ms · instrumentation ${fmt(s5.instrumentationMs.p50, 2)} ms · JS heap ${m?.heapMB ?? 'n/a'} MB · GPU est ${snap.gpuMemory.total} MB (estimate) · LoAF ${s5.longAnimationFrames.count} (${s5.longAnimationFrames.blockingMs} ms blocking, 5 s)`;
    $('rs').innerHTML = s5.renderers.map(r => { const gm = r.gpuMs as { p50?: number | null; source: string };
      return `<div>${r.id}: ×${r.pixelRatio} ${r.drawingBuffer}${r.msaa ? ' msaa' : ''} · drawn ${r.framesDrawn}${r.drawFps ? ` (${fmt(r.drawFps)} fps)` : ''}${r.framesDrawnHidden ? ` (<b style="color:#f88">${r.framesDrawnHidden} hidden</b>)` : ''} · calls ${fmt(r.drawCalls, 0)} · tris ${(r.triangles / 1e6).toFixed(2)}M · cpu ${fmt(r.cpuSubmitMs.p50, 2)} ms · gpu ${gm.source === 'timer-query' ? fmt(gm.p50, 2) + ' ms' : 'n/a (no timer query)'}</div>`; }).join('');
    const T = window.__gpuTracker;
    $('l3').textContent = `contexts ${snap.contexts.adopted.length} live (${T?.contexts ?? '?'} created incl. probe, ${T?.lost ?? 0} lost) · programs linked ${T?.links.length ?? '?'} (5 s: ${s5.programsLinked ?? '?'}) · shader wait ${fmt(T?.waitMs, 0)} ms · ready ${Object.entries(snap.marks).map(([k, v]) => `${k} ${(v / 1000).toFixed(1)}s`).join(' ')}`;
    $('status').textContent = bench.status.text;
    // frame-time graph: last 220 frames, guides at 16.7 and 33.3 ms
    const rs = rows(f - 220, f + 1); g.clearRect(0, 0, 440, 70); g.fillStyle = '#444'; for (const ms of [16.7, 33.3]) g.fillRect(0, 70 - ms / 50 * 70, 440, 1);
    rs.forEach((r, i) => { const h = Math.min(70, r.dt / 50 * 70); g.fillStyle = r.dt > 34 ? '#ff5a4a' : r.dt > 17.5 ? '#f2b84b' : '#7fd39a'; g.fillRect(i * 2, 70 - h, 1.6, h); });
  };
  const id = window.setInterval(() => { try { tick(); } catch { /* keep the panel alive */ } }, 250);
  (window as unknown as { __perfBench?: typeof bench }).__perfBench = bench;
  const inMatrix = new URLSearchParams(location.search).get('bench') === 'matrix'; if (inMatrix) setOpen(false);   // keep the screen clear while the matrix measures
  void bench.resumeMatrix().then(async r => { if (inMatrix && !bench.status.running) setOpen(true); if (!r) return; bench.results.push(r); show(bench.summaryText({ results: [r] })); await autoSend(); });
  return () => { clearInterval(id); root.remove(); };
}
