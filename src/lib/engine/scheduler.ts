import gsap from 'gsap';
import { quality } from '@/lib/perf/quality';

/** The authoritative application frame scheduler (slice D, master plan §7/§17).
 *  One callback on gsap.ticker (the only application-owned requestAnimationFrame) runs every application task in a fixed order each frame:
 *    input    → Lenis advances the scroll position
 *    progress → the normalized story progress is smoothed and published (DOM timelines/overlays update synchronously from it)
 *    scene    → scene/camera state (reserved; current scenes update inside their render task, before drawing)
 *    render   → each WebGL renderer / canvas draws at most once, only if it has something new to show
 *    post     → work that needs this frame's camera result (HTML city labels), diagnostics
 *  Ambient animation time (cloud drift, arc pulses, dive clouds) comes from one clock that is clamped per frame (no jump after a hidden tab) and can be
 *  frozen for deterministic captures (ARSANN Studio, visual regression).
 *  `?scheduler=legacy` restores the previous independent loops for comparison (each component keeps its legacy path).
 *  ARS-121 frame pacing: when the quality preset targets 30 fps, the render phase runs at most every ~33 ms (every second vsync on a 60 Hz
 *  screen, every third at 90 Hz, every fourth at 120 Hz); input, progress (scroll, story, HTML text) and post still run on every vsync. A late
 *  frame costs one longer interval, then the cadence settles again (no 16/50 ms alternation). At 60 fps nothing is skipped (as before). */
export type Phase = 'input' | 'progress' | 'scene' | 'render' | 'post';
const PHASES: Phase[] = ['input', 'progress', 'scene', 'render', 'post'];
export type FrameInfo = { frame: number; /** seconds, monotonic (gsap ticker) */ time: number; /** seconds since previous frame, clamped to 0.05 */ dt: number; /** seconds of ambient animation time (freezable) */ ambient: number; /** ms, performance.now() at frame start */ wall: number };
type Task = { fn: (f: FrameInfo) => void; order: number; id: string };

let legacyCache: boolean | null = null;
const isLegacy = () => { if (typeof window === 'undefined') return false; legacyCache ??= new URLSearchParams(window.location.search).get('scheduler') === 'legacy'; return legacyCache; };

type RendererStat = { renders: number; skipped: number; duplicate: number; lastFrame: number };
function createScheduler() {
  const tasks: Record<Phase, Task[]> = { input: [], progress: [], scene: [], render: [], post: [] };
  let attached = false, frame = 0, ambient = 0, frozen: number | null = null, last: FrameInfo = { frame: 0, time: 0, dt: 0, ambient: 0, wall: 0 };
  const phaseMs: Record<Phase, number> = { input: 0, progress: 0, scene: 0, render: 0, post: 0 };
  const renderers = new Map<string, RendererStat>();
  const counters = { frames: 0, framesWithRender: 0, hidden: 0, resumes: 0, wasHidden: false, paced: 0 };
  let paceMs = -1, lastRenderWall = -1e9;   // -1: not read yet (quality() needs the window)
  const tick = (time: number, deltaMs: number) => {
    const wall = performance.now(); const dt = Math.min(0.05, Math.max(0, deltaMs / 1000));
    if (frozen === null) ambient += dt;
    frame++; counters.frames++; last = { frame, time, dt, ambient: frozen ?? ambient, wall };
    if (counters.wasHidden) { counters.wasHidden = false; counters.resumes++; }
    let rendered = false;
    if (paceMs < 0) { const q = quality(); if (q.settled) paceMs = q.fps === 30 ? 1000 / 30 : 0; }
    const renderDue = paceMs <= 0 || frozen !== null || wall - lastRenderWall >= paceMs - 4;
    if (renderDue) lastRenderWall = wall; else counters.paced++;
    for (const p of PHASES) {
      if (p === 'render' && !renderDue) continue;
      const t0 = performance.now();
      const list = tasks[p];
      for (let i = 0; i < list.length; i++) list[i].fn(last);
      const ms = performance.now() - t0; phaseMs[p] = phaseMs[p] * 0.9 + ms * 0.1;
      if (p === 'render') for (const r of renderers.values()) if (r.lastFrame === frame) rendered = true;
    }
    if (rendered) counters.framesWithRender++;
  };
  const attach = () => {
    if (attached || typeof window === 'undefined') return; attached = true; gsap.ticker.add(tick);
    document.addEventListener('visibilitychange', () => { if (document.hidden) { counters.hidden++; counters.wasHidden = true; } });
  };
  return {
    /** true when ?scheduler=legacy: components must use their previous independent loops. */
    get legacy() { return isLegacy(); },
    /** Register a task. Lower `order` runs first within a phase. Returns the unregister function. */
    add(phase: Phase, fn: (f: FrameInfo) => void, order = 0, id = '') { attach(); const t = { fn, order, id }; const l = tasks[phase]; l.push(t); l.sort((a, b) => a.order - b.order); return () => { const i = l.indexOf(t); if (i >= 0) l.splice(i, 1); }; },
    /** The current frame (safe to read anywhere). */
    get frame(): FrameInfo { return last; },
    /** Ambient animation time in seconds: the frozen value when frozen. Legacy code paths do not use it. */
    ambient(): number { return frozen ?? ambient; },
    freeze(at?: number) { frozen = at ?? (frozen ?? ambient); },
    unfreeze() { if (frozen !== null) { ambient = frozen; frozen = null; } },
    get frozen() { return frozen !== null; },
    /** Renderers report each draw (or each skipped frame) so ownership and redundant work can be measured. */
    markRender(id: string) { const r = renderers.get(id) ?? { renders: 0, skipped: 0, duplicate: 0, lastFrame: -1 }; if (r.lastFrame === frame) r.duplicate++; r.renders++; r.lastFrame = frame; renderers.set(id, r); },
    markSkip(id: string) { const r = renderers.get(id) ?? { renders: 0, skipped: 0, duplicate: 0, lastFrame: -1 }; r.skipped++; renderers.set(id, r); },
    stats() { return { frames: counters.frames, framesWithRender: counters.framesWithRender, paced: counters.paced, targetFps: paceMs > 0 ? 30 : 60, hidden: counters.hidden, resumes: counters.resumes, renderers: Object.fromEntries(renderers), phaseMs: { ...phaseMs }, tasks: Object.fromEntries(PHASES.map(p => [p, tasks[p].map(t => t.id || '?')])), legacy: isLegacy() }; },
    resetStats() { counters.frames = 0; counters.framesWithRender = 0; counters.paced = 0; renderers.clear(); },
  };
}

export const scheduler = createScheduler();
export type Scheduler = typeof scheduler;
if (typeof window !== 'undefined') (window as unknown as { __engine?: Scheduler }).__engine = scheduler;   // read-only diagnostics for the perf harness and ARSANN Studio
