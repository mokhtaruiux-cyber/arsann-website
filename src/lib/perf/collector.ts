import type * as THREE from 'three';
import { scheduler } from '@/lib/engine/scheduler';
import { registry } from '@/lib/engine/registry';
import { readiness, type SceneId } from '@/lib/engine/readiness';
import { lengths, touchLayout } from '@/lib/story/scenes';
import { asset } from '@/lib/asset';
import { canvasVisible, onAdopt, perf, type Adopted } from './flags';
import { features } from '@/lib/engine/features';
import { qualitySummary } from '@/lib/perf/quality';

/** Phase 0 frame collector (ARS-119). Loaded only in a diagnostics build with ?hud=1 (see flags.ts). Marker: ARSANN_PERF_PHASE0.
 *  It never draws or changes a scene: it wraps each adopted renderer's render() to count CPU submit time, draw calls and triangles, brackets the
 *  same calls with GPU timer queries where the browser offers them (EXT_disjoint_timer_query_webgl2: desktop Chrome yes, Android Chrome no),
 *  and records one row per scheduler frame in a ring buffer. Everything it reports says whether it is measured, estimated or unavailable. */

const CAP = 7200;            // frames kept (two minutes at 60 Hz)
const R = 4;                 // renderer slots per frame
const IDS = ['earth', 'desert', 'car'];
type Gl = WebGL2RenderingContext;
type TimerExt = { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number };
type RState = { id: string; slot: number; renderer: THREE.WebGLRenderer; gl: Gl; ext: TimerExt | null; depth: number; active: boolean;
  pending: { q: WebGLQuery; frame: number }[]; visFrame: number; vis: boolean };

export type FrameRing = ReturnType<typeof makeRing>;
function makeRing() {
  return {
    frame: new Int32Array(CAP).fill(-1), wall: new Float64Array(CAP), dt: new Float32Array(CAP), app: new Float32Array(CAP), instr: new Float32Array(CAP),
    P: new Float32Array(CAP), scene: new Int8Array(CAP),
    cpu: new Float32Array(CAP * R), gpu: new Float32Array(CAP * R).fill(NaN), calls: new Uint32Array(CAP * R), tris: new Uint32Array(CAP * R),
    renders: new Uint8Array(CAP * R), hidden: new Uint8Array(CAP * R),
  };
}

const ring = makeRing();
const states: RState[] = [];
const cur = { cpu: new Float32Array(R), calls: new Uint32Array(R), tris: new Uint32Array(R), renders: new Uint8Array(R), hidden: new Uint8Array(R), instr: 0 };
let lastWall = 0, frameCount = 0, interval = 0; const dtProbe: number[] = [];
const loafs: { start: number; dur: number; block: number; scripts: string[] }[] = []; let loafKind: 'long-animation-frame' | 'longtask' | 'unavailable' = 'unavailable';
const marks: Record<string, number> = {};
const memSeries: { t: number; heapMB: number | null; gpuEstMB: number; textures: number; geometries: number; programs: number }[] = [];
const boot = { evidence: {} as Record<string, unknown> };
// a phone pauses a page whose screen is off or whose app is in the background: such time is recorded so a measurement over it is flagged
const hiddenSpans: [number, number][] = []; let hiddenSince: number | null = null;
export function pageHiddenMs(t0: number, t1: number) { let ms = 0; const spans = hiddenSince === null ? hiddenSpans : [...hiddenSpans, [hiddenSince, performance.now()] as [number, number]];
  for (const [a, b] of spans) ms += Math.max(0, Math.min(b, t1) - Math.max(a, t0)); return Math.round(ms); }

const compact = () => matchMedia('(max-width: 820px), (pointer: coarse)').matches;
export const story = () => lengths(compact(), touchLayout());
const ars = () => (window as unknown as { __arsann?: { progress(): number; jump(P: number): void; splits(): number[] } }).__arsann;
export const progress = () => ars()?.progress() ?? 0;
export function sceneIndex(P: number) { const s = story().spans; for (let i = 0; i < s.length; i++) if (P < s[i].end || i === s.length - 1) return i; return 0; }

function adoptRenderer(a: Adopted) {
  if (states.some(s => s.renderer === a.renderer)) return;
  const slot = Math.max(0, IDS.indexOf(a.id)) % R; const gl = a.renderer.getContext() as Gl;
  const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2') as TimerExt | null;
  const st: RState = { id: a.id, slot, renderer: a.renderer, gl, ext, depth: 0, active: false, pending: [], visFrame: -1, vis: true };
  states.push(st);
  const render = a.renderer.render.bind(a.renderer); const info = a.renderer.info;
  a.renderer.render = (scene, camera) => {
    const t0 = performance.now(); const f = scheduler.frame.frame;
    if (st.visFrame !== f) { st.visFrame = f; st.vis = canvasVisible(a.renderer.domElement); }
    let q: WebGLQuery | null = null;
    if (st.ext && st.depth === 0 && !st.active) { q = gl.createQuery(); if (q) { gl.beginQuery(st.ext.TIME_ELAPSED_EXT, q); st.active = true; } }
    st.depth++; const c0 = info.render.calls, t0r = info.render.triangles; const before = performance.now(); let inner = 0;
    try { render(scene, camera); } finally {
      inner = performance.now() - before; st.depth--;
      if (q && st.ext) { gl.endQuery(st.ext.TIME_ELAPSED_EXT); st.active = false; st.pending.push({ q, frame: f }); if (st.pending.length > 96) { const old = st.pending.shift(); if (old) gl.deleteQuery(old.q); } }
      const auto = info.autoReset;
      cur.calls[slot] += auto ? info.render.calls : Math.max(0, info.render.calls - c0); cur.tris[slot] += auto ? info.render.triangles : Math.max(0, info.render.triangles - t0r);
      cur.cpu[slot] += inner; cur.renders[slot] = Math.min(255, cur.renders[slot] + 1); if (!st.vis) cur.hidden[slot] = 1;
      cur.instr += performance.now() - t0 - inner;
    }
  };
}

function pollGpu() {
  for (const st of states) {
    if (!st.ext || !st.pending.length) continue; const gl = st.gl;
    const disjoint = gl.getParameter(st.ext.GPU_DISJOINT_EXT);
    while (st.pending.length) {
      const p = st.pending[0]; if (!gl.getQueryParameter(p.q, gl.QUERY_RESULT_AVAILABLE)) break;
      st.pending.shift();
      if (!disjoint) { const ms = gl.getQueryParameter(p.q, gl.QUERY_RESULT) / 1e6; const i = p.frame % CAP; if (ring.frame[i] === p.frame) { const k = i * R + st.slot; ring.gpu[k] = (Number.isNaN(ring.gpu[k]) ? 0 : ring.gpu[k]) + ms; } }
      gl.deleteQuery(p.q);
    }
  }
}

function sampleMemory() {
  const m = (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory;
  let textures = 0, geometries = 0, programs = 0;
  for (const s of states) { textures += s.renderer.info.memory.textures; geometries += s.renderer.info.memory.geometries; programs += s.renderer.info.programs?.length ?? 0; }
  memSeries.push({ t: Math.round(performance.now()), heapMB: m ? +(m.usedJSHeapSize / 1048576).toFixed(1) : null, gpuEstMB: gpuEstimateMB().total, textures, geometries, programs });
  if (memSeries.length > 1800) memSeries.shift();
}

/** Allocation-level GPU memory estimate: textures and renderbuffers from the WebGL tracker (ARSANN Studio's), plus each canvas's default
 *  framebuffer (colour + depth/stencil, ×samples when antialiased, + resolve). Driver overhead and compression padding are not included. */
export function gpuEstimateMB() {
  const T = window.__gpuTracker; const byCtx = T ? T.mem() : {}; let alloc = 0; for (const v of Object.values(byCtx)) alloc += v;
  let fb = 0; for (const s of states) { const g = s.gl; if (g.isContextLost()) continue; const px = g.drawingBufferWidth * g.drawingBufferHeight; const aa = g.getContextAttributes()?.antialias; fb += px * 8 * (aa ? 5 : 1) / 1048576; }
  return { total: +(alloc + fb).toFixed(1), allocations: +alloc.toFixed(1), defaultFramebuffers: +fb.toFixed(1), byContext: byCtx, source: T ? 'allocation-estimate' : 'unavailable' };
}

function post() {
  const t0 = performance.now(); const f = scheduler.frame; const i = f.frame % CAP;
  const dt = lastWall ? f.wall - lastWall : 0; lastWall = f.wall; frameCount++;
  if (dt > 0 && dtProbe.length < 240) { dtProbe.push(dt); if (dtProbe.length === 240) { const s = [...dtProbe].sort((a, b) => a - b); interval = s[Math.floor(s.length * 0.2)]; } }
  const P = progress();
  ring.frame[i] = f.frame; ring.wall[i] = f.wall; ring.dt[i] = dt; ring.app[i] = t0 - f.wall; ring.P[i] = P; ring.scene[i] = sceneIndex(P);
  for (let s = 0; s < R; s++) { const k = i * R + s; ring.cpu[k] = cur.cpu[s]; ring.calls[k] = cur.calls[s]; ring.tris[k] = cur.tris[s]; ring.renders[k] = cur.renders[s]; ring.hidden[k] = cur.hidden[s]; ring.gpu[k] = NaN; }
  cur.cpu.fill(0); cur.calls.fill(0); cur.tris.fill(0); cur.renders.fill(0); cur.hidden.fill(0);
  pollGpu();
  if ((frameCount & 31) === 0) watchMarks();
  if ((frameCount % 60) === 0) sampleMemory();
  ring.instr[i] = cur.instr + (performance.now() - t0); cur.instr = 0;
}

function watchMarks() {
  const now = Math.round(performance.now());
  if (!marks.earthReady && document.querySelector('.s01-canvas[data-ready="true"]')) marks.earthReady = now;
  if (!marks.loaderGone && !document.querySelector('.arsann-loader')) marks.loaderGone = now;
}

/** Frame rows between two scheduler frames (inclusive start, exclusive end), oldest first; rows that the ring has overwritten are skipped. */
export function rows(from: number, to: number) {
  const out: { frame: number; wall: number; dt: number; app: number; instr: number; P: number; scene: number; r: { cpu: number; gpu: number; calls: number; tris: number; renders: number; hidden: number }[] }[] = [];
  for (let fr = Math.max(from, to - CAP + 1); fr < to; fr++) {
    const i = fr % CAP; if (ring.frame[i] !== fr) continue;
    out.push({ frame: fr, wall: ring.wall[i], dt: ring.dt[i], app: ring.app[i], instr: ring.instr[i], P: ring.P[i], scene: ring.scene[i],
      r: Array.from({ length: R }, (_, s) => { const k = i * R + s; return { cpu: ring.cpu[k], gpu: ring.gpu[k], calls: ring.calls[k], tris: ring.tris[k], renders: ring.renders[k], hidden: ring.hidden[k] }; }) });
  }
  return out;
}

const q = (a: number[], p: number) => { if (!a.length) return NaN; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
const r1 = (v: number) => Number.isFinite(v) ? +v.toFixed(2) : null;

/** Statistics over a frame range. Frame time = interval between scheduler frames (what the viewer gets); app = main-thread time of the
 *  scheduler tick (input → render submit → post); cpu/gpu per renderer = render() submit time and timer-query time. */
export function stats(from: number, to: number, t0?: number, t1?: number, keep?: (r: ReturnType<typeof rows>[number]) => boolean) {
  const rs = rows(from, to).filter(r => r.dt > 0 && (!keep || keep(r))); const dts = rs.map(r => r.dt); const iv = interval || 16.7;
  const mean = dts.reduce((a, b) => a + b, 0) / Math.max(1, dts.length);
  const dropped = rs.reduce((a, r) => a + Math.max(0, Math.round(r.dt / iv) - 1), 0);
  const sd = Math.sqrt(dts.reduce((a, b) => a + (b - mean) ** 2, 0) / Math.max(1, dts.length));
  const per = states.map(st => {
    const k = st.slot; const drawn = rs.filter(r => r.r[k].renders > 0); const gp = drawn.map(r => r.r[k].gpu).filter(v => Number.isFinite(v));
    const g = st.gl; const pr = st.renderer.getPixelRatio();
    // ARS-121: time between this renderer's draws (the 3D frame rate; under a 30 fps lock the scheduler still ticks every vsync)
    const gaps = drawn.slice(1).map((r, i) => r.wall - drawn[i].wall).filter(d => d > 0 && d < 250); const gm = gaps.reduce((a, b) => a + b, 0) / Math.max(1, gaps.length);
    return { id: st.id, framesDrawn: drawn.length, framesDrawnHidden: drawn.filter(r => r.r[k].hidden).length,
      drawIntervalMs: { p50: r1(q(gaps, 0.5)), p95: r1(q(gaps, 0.95)), p99: r1(q(gaps, 0.99)), max: r1(Math.max(0, ...gaps)) }, drawFps: gaps.length ? r1(1000 / gm) : null,
      cpuSubmitMs: { p50: r1(q(drawn.map(r => r.r[k].cpu), 0.5)), p95: r1(q(drawn.map(r => r.r[k].cpu), 0.95)) },
      gpuMs: st.ext ? { p50: r1(q(gp, 0.5)), p95: r1(q(gp, 0.95)), samples: gp.length, source: 'timer-query' } : { source: 'unavailable' },
      drawCalls: r1(q(drawn.map(r => r.r[k].calls), 0.5)), triangles: Math.round(q(drawn.map(r => r.r[k].tris), 0.5) || 0),
      pixelRatio: +pr.toFixed(3), drawingBuffer: g.isContextLost() ? 'lost' : `${g.drawingBufferWidth}x${g.drawingBufferHeight}`, msaa: !!g.getContextAttributes()?.antialias };
  });
  const lf = t0 !== undefined && t1 !== undefined ? loafs.filter(l => l.start >= t0 && l.start < t1) : [];
  const T = window.__gpuTracker; const links = T && t0 !== undefined && t1 !== undefined ? T.links.filter(l => l.at >= t0 && l.at < t1).length : null;
  return {
    frames: rs.length, refreshIntervalMs: r1(iv),
    frameMs: { mean: r1(mean), p50: r1(q(dts, 0.5)), p95: r1(q(dts, 0.95)), p99: r1(q(dts, 0.99)), max: r1(Math.max(0, ...dts)), sd: r1(sd) },
    fps: r1(1000 / mean), droppedFrames: dropped, droppedPct: r1(100 * dropped / Math.max(1, dropped + rs.length)),
    longFrames: { over33: dts.filter(d => d > 33.4).length, over50: dts.filter(d => d > 50).length, over100: dts.filter(d => d > 100).length },
    appMainThreadMs: { p50: r1(q(rs.map(r => r.app), 0.5)), p95: r1(q(rs.map(r => r.app), 0.95)) },
    instrumentationMs: { p50: r1(q(rs.map(r => r.instr), 0.5)), p95: r1(q(rs.map(r => r.instr), 0.95)), source: 'self-timed' },
    renderers: per,
    longAnimationFrames: { source: loafKind, count: lf.length, blockingMs: Math.round(lf.reduce((a, l) => a + l.block, 0)), worst: lf.sort((a, b) => b.dur - a.dur).slice(0, 3) },
    pageHiddenMs: t0 !== undefined && t1 !== undefined ? pageHiddenMs(t0, t1) : null,
    programsLinked: links,
  };
}

export function device() {
  const g = states[0]?.gl ?? (document.createElement('canvas').getContext('webgl2') as Gl | null);
  const dbg = g?.getExtension('WEBGL_debug_renderer_info');
  const nav = navigator as Navigator & { deviceMemory?: number; connection?: { effectiveType?: string; downlink?: number; saveData?: boolean } };
  return {
    userAgent: navigator.userAgent, gpu: g ? String(g.getParameter(dbg ? dbg.UNMASKED_RENDERER_WEBGL : g.RENDERER)) : 'no webgl2', gpuVendor: g && dbg ? String(g.getParameter(dbg.UNMASKED_VENDOR_WEBGL)) : null,
    maxTextureSize: g?.getParameter(g.MAX_TEXTURE_SIZE) ?? null, maxSamples: g?.getParameter(g.MAX_SAMPLES) ?? null,
    timerQuery: !!g?.getExtension('EXT_disjoint_timer_query_webgl2'), parallelCompile: !!g?.getExtension('KHR_parallel_shader_compile'), floatTargets: !!g?.getExtension('EXT_color_buffer_float'),
    cores: navigator.hardwareConcurrency ?? null, deviceMemoryGB: nav.deviceMemory ?? null, connection: nav.connection ? { type: nav.connection.effectiveType, downlink: nav.connection.downlink, saveData: nav.connection.saveData } : null,
    screen: `${screen.width}x${screen.height}`, viewport: `${innerWidth}x${innerHeight}`, dpr: devicePixelRatio, refreshIntervalMs: r1(interval), compactLayout: compact(),
    lang: document.documentElement.lang, reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
    phase1: features(),   // ARS-120 / ARS-122: which Phase 1 and Phase 3 changes were on (?p1=, ?p3=)
    quality: qualitySummary(),   // ARS-121: the quality preset in use (?quality=)
  };
}

export function snapshot() {
  const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
  const car = registry.get('car')?.info?.();
  return {
    at: new Date().toISOString(), config: perf.config || 'baseline', url: location.pathname + location.search,
    marks: { ...marks }, navigation: nav ? { responseEnd: Math.round(nav.responseEnd), domContentLoaded: Math.round(nav.domContentLoadedEventEnd), load: Math.round(nav.loadEventEnd), transferKB: Math.round(nav.transferSize / 1024), type: nav.type } : null,
    carTimings: car ?? null, carMeasures: performance.getEntriesByType('measure').filter(m => m.name.startsWith('car:')).map(m => ({ name: m.name, ms: Math.round(m.duration), at: Math.round(m.startTime) })).slice(-40),
    contexts: { tracked: window.__gpuTracker?.contexts ?? null, lost: window.__gpuTracker?.lost ?? null, adopted: states.map(s => ({ id: s.id, lost: s.gl.isContextLost() })), note: 'tracked includes the boot WebGL probe, which is released at once' },
    shader: { programsLinkedTotal: window.__gpuTracker?.links.length ?? null, linkWaitMs: window.__gpuTracker?.waitMs ?? null, slowWaits: window.__gpuTracker?.waits.slice(-20) ?? null },
    gpuMemory: gpuEstimateMB(), memory: memSeries.slice(-600), boot: boot.evidence,
  };
}

export const collector = { ring, rows, stats, snapshot, device, gpuEstimateMB, states: () => states, marks, interval: () => interval, frame: () => scheduler.frame.frame, progress, sceneIndex, story };

let installed = false;
export function installCollector() {
  if (installed || typeof window === 'undefined') return collector; installed = true;
  onAdopt(adoptRenderer);
  if (document.hidden) hiddenSince = performance.now();
  document.addEventListener('visibilitychange', () => { if (document.hidden) hiddenSince ??= performance.now(); else if (hiddenSince !== null) { hiddenSpans.push([hiddenSince, performance.now()]); hiddenSince = null; } });
  scheduler.add('post', post, 10_000, 'perf-collector');
  readiness.subscribe(() => { for (const id of ['dive', 'desert', 'car'] as SceneId[]) if (readiness.has(id) && !marks[id]) marks[id] = Math.round(performance.now()); });
  try { const po = new PerformanceObserver(l => { for (const e of l.getEntries()) { const x = e as PerformanceEntry & { blockingDuration?: number; scripts?: { sourceURL?: string; invoker?: string; duration: number }[] };
      loafs.push({ start: Math.round(e.startTime), dur: Math.round(e.duration), block: Math.round(x.blockingDuration ?? Math.max(0, e.duration - 50)), scripts: [...(x.scripts ?? [])].sort((a, b) => b.duration - a.duration).slice(0, 2).map(s => `${Math.round(s.duration)}ms ${(s.invoker ?? '').slice(0, 60)} ${(s.sourceURL ?? '').split('/').pop()}`) });
      if (loafs.length > 500) loafs.shift(); } });
    if (PerformanceObserver.supportedEntryTypes?.includes('long-animation-frame')) { po.observe({ type: 'long-animation-frame', buffered: true }); loafKind = 'long-animation-frame'; }
    else if (PerformanceObserver.supportedEntryTypes?.includes('longtask')) { po.observe({ type: 'longtask', buffered: true }); loafKind = 'longtask'; } } catch { /* unavailable */ }
  // cold / warm evidence: HTTP cache use of this document, the scene cache (car files) and how often this device has opened a diagnostics build
  void (async () => { try {
    let visits = 0; try { visits = +(localStorage.getItem('arsann-perf-visits') ?? 0) + 1; localStorage.setItem('arsann-perf-visits', String(visits)); } catch { /* storage blocked */ }
    const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
    let sceneCacheFiles: number | null = null; try { if ('caches' in window) sceneCacheFiles = (await caches.keys()).includes('arsann-scenes') ? (await (await caches.open('arsann-scenes')).keys()).length : 0; } catch { /* unavailable */ }   // null: no Cache Storage (plain http on the LAN is not a secure context)
    let sha: string | null = null; try { sha = (await (await fetch(asset('/version.json'), { cache: 'no-store' })).json()).sha ?? null; } catch { /* dev server */ }
    Object.assign(boot.evidence, { diagnosticsVisitsOnThisDevice: visits, documentFromHttpCache: nav ? nav.transferSize === 0 : null, sceneCacheFilesAtBoot: sceneCacheFiles, buildSha: sha, likely: sceneCacheFiles === null ? (visits > 1 ? 'warm (HTTP cache only; scene cache unavailable over http)' : 'cold') : sceneCacheFiles ? 'warm' : 'cold' });
  } catch { /* evidence is best effort */ } })();
  (window as unknown as { __perfCollector?: typeof collector }).__perfCollector = collector;
  return collector;
}
