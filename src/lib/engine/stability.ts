/** ARS-161 (master plan §46.13): graphics stability policy.
 *
 *  A lost WebGL context is a stability event, not a frame-rate one. On the Realme 5 Pro (Chrome on ANGLE, Adreno 616) Chrome restarts its
 *  GPU process after any real context loss (exit code 34, GPU_EXIT_ON_CONTEXT_LOST: its driver workaround list does this for ANGLE and
 *  Adreno on Android), and every WebGL context on the page goes with it: the Earth, the desert and the car world at once.
 *
 *  This module
 *    - watches every canvas of the page for webglcontextlost (one listener on the document) and records each incident (contexts lost
 *      within 3 s are one incident) with what the engine was doing on the GPU at that moment (the car world's preparation phase) and the
 *      story position: for this visit (sessionStorage) and for this device (localStorage, kept 14 days, no personal data);
 *    - decides what follows, never by reloading the page:
 *        the first incident of a visit    the 3D page is rebuilt in place once, in the same language at the same story position, with the
 *                                         policy below applied to the rebuild. Chrome itself refuses WebGL to a site for up to 2 minutes
 *                                         after a GPU-process exit (it records two losses for the site: the guilty context and the live
 *                                         contexts at the exit; content/browser/gpu/gpu_data_manager_impl_private.cc, two losses within
 *                                         kBlockedDomainExpirationPeriod = 2 min). So the rebuild first checks that WebGL is allowed again
 *                                         (webglAllowed) and, until it is, the page keeps its text and position under the gate's
 *                                         "preparing" note; the browser's protection is respected, never bypassed;
 *        a second incident in the visit   the still-image page for the rest of the visit (no third attempt of the same initialisation);
 *    - tells the backend choice (lib/engine/backend.ts, ?film=auto) when this device has lost a context while the car world was being
 *      prepared or drawn: Scene 04 is then given as film where the film is allowed and decodes, so the failed preparation is not simply
 *      repeated in the same order.
 *  ?p6=-recover restores the earlier rule: the still-image page at the first loss. */
import { readiness } from '@/lib/engine/readiness';
import { feature } from '@/lib/engine/features';
import { scene02Progress, scene03Progress, scene04Progress } from '@/lib/scene01/progress';
export type GfxPhase = 'idle' | 'car:files' | 'car:build' | 'car:compile' | 'car:stages' | 'car:mirrors' | 'car:live' | 'desert:prepare';
/** ARS-167: where the reader was at the loss (the desert: Scenes 02-03, before the car has started) */
export type GfxWhere = 'earth' | 'desert' | 'car';
/** ARS-170: a named step of a renderer's preparation or drawing, on the page's clock (Date.now: the phone's own clock, as Android's records) */
export type GfxStage = { at: number; s: string };
export type GfxLoss = { at: number; P: number; phase: GfxPhase; canvases: string[]; film: boolean; ready?: string[]; where?: GfxWhere; stage?: string; trail?: GfxStage[] };
type Decision = 'recover' | 'static';

/** ARS-171: a live world that could not hold 30 fps at its lowest pixel ratio (lib/engine/adaptiveDpr.ts), kept 14 days like a loss */
export type GfxSlow = { at: number; world: 'desert' | 'car'; ms: number; dpr: number };
const VISIT = 'arsann-gfx-visit-v1', DEVICE = 'arsann-gfx-device-v1', SLOW = 'arsann-gfx-slow-v1', KEEP_MS = 14 * 86_400_000, SAME_INCIDENT_MS = 3000;
const store = (kind: 'session' | 'local'): Storage | null => { try { return typeof window === 'undefined' ? null : kind === 'session' ? window.sessionStorage : window.localStorage; } catch { return null; } };
const read = <T = GfxLoss>(s: Storage | null, k: string): T[] => { try { const v = JSON.parse(s?.getItem(k) ?? '[]'); return Array.isArray(v) ? v : []; } catch { return []; } };
const write = <T>(s: Storage | null, k: string, v: T[]) => { try { s?.setItem(k, JSON.stringify(v.slice(-8))); } catch { /* storage full or off: the policy then only lasts this page */ } };

let phase: GfxPhase = 'idle', film = false, watching = false, last: GfxLoss | null = null;
const trail: GfxStage[] = [];
const listeners = new Set<(d: Decision, loss: GfxLoss) => void>();
let lostAt = 0;
// diagnostics builds only (NEXT_PUBLIC_PERF): ?gfxblock=<s> makes webglAllowed() answer "blocked" for s seconds after a loss, to test the
// wait without a real GPU-process exit (a forced WEBGL_lose_context loss is not reported to the browser, so Chrome does not block it)
const simulatedBlockMs = () => { if (!process.env.NEXT_PUBLIC_PERF || typeof window === 'undefined') return 0; return 1000 * (Number(new URLSearchParams(window.location.search).get('gfxblock')) || 0); };
const position = () => { try { return (window as unknown as { __arsann?: { progress(): number } }).__arsann?.progress() ?? 0; } catch { return 0; } };
const name = (c: EventTarget | null) => { const el = c as HTMLElement | null; return (el?.parentElement?.className || el?.className || 'canvas').toString().split(' ')[0].slice(0, 24); };

export const gfx = {
  /** what the engine is doing on the GPU now (the car world's preparation sets it), recorded with a loss */
  setPhase(p: GfxPhase) { phase = p; },
  phase: () => phase,
  /** ARS-170: the step the desert's preparation (or drawing) is in now; the last 12 steps go with a loss, so a GPU fault can be laid against
   *  the step that was running (the driver's fault comes about half a second before the page hears of the loss, §46.12) */
  stage(s: string) { const prev = trail.at(-1), beat = s.startsWith('desert:draw');
    if (beat && prev?.s.startsWith('desert:draw')) trail[trail.length - 1] = { at: Date.now(), s };   // drawing notes replace each other: the steps stay in the record
    else trail.push({ at: Date.now(), s }); if (trail.length > 60) trail.splice(0, trail.length - 60); },
  trail: () => trail.slice(),
  /** Scene 04 drawn by its film in this page (recorded with a loss) */
  setFilm(on: boolean) { film = on; },
  visitLosses: () => read(store('session'), VISIT),
  deviceLosses: () => read(store('local'), DEVICE).filter(l => Date.now() - l.at < KEEP_MS),
  /** this device lost a context while the car world was being prepared or drawn, this visit or within 14 days */
  carUnstable: () => [...gfx.visitLosses(), ...gfx.deviceLosses()].some(l => l.phase.startsWith('car:')),
  /** ARS-167: this device lost a context while the desert was being prepared, or while the reader was in it (no car preparation going on),
   *  this visit or within 14 days */
  desertUnstable: () => [...gfx.visitLosses(), ...gfx.deviceLosses()].some(l => l.phase === 'desert:prepare' || (l.where === 'desert' && !l.phase.startsWith('car:'))),
  /** ARS-171: a live desert or car world could not hold 30 fps here at its lowest pixel ratio (recorded once per page per world) */
  slow(world: GfxSlow['world'], ms: number, dpr: number) {
    if (!feature('slowrecord') || gfx.slowRecords().some(r => r.world === world && Date.now() - r.at < 60_000)) return;
    write(store('local'), SLOW, [...gfx.slowRecords(), { at: Date.now(), world, ms: +ms.toFixed(1), dpr }]);
    console.info(`[gfx] the live ${world} could not hold 30 fps here (${ms.toFixed(1)} ms a frame at pixel ratio ${dpr}): recorded, the next visit shows it as film (ARS-171)`);
  },
  slowRecords: () => read<GfxSlow>(store('local'), SLOW).filter(r => Date.now() - r.at < KEEP_MS),
  /** ARS-171: this device has a slow record for this world within 14 days (off with ?p8=-slowrecord) */
  slowIn: (world: GfxSlow['world']) => feature('slowrecord') && gfx.slowRecords().some(r => r.world === world),
  /** a loss this visit within the last `ms` (Chrome may still be refusing WebGL to the site: a reload then waits instead of giving up) */
  recentLoss: (ms: number) => gfx.visitLosses().some(l => Date.now() - l.at < ms),
  /** two incidents this visit: the still-image page from now on, also after a reload in this tab */
  exhausted: () => gfx.visitLosses().length >= 2,
  subscribe(l: (d: Decision, loss: GfxLoss) => void) { listeners.add(l); return () => { listeners.delete(l); }; },
  /** a context was lost on `canvas` (also called by the document listener; a second canvas within 3 s joins the same incident) */
  lost(canvas: string) {
    const now = Date.now();
    if (last && now - last.at < SAME_INCIDENT_MS) { if (!last.canvases.includes(canvas)) last.canvases.push(canvas); gfx.save(); return; }
    last = { at: now, P: +position().toFixed(4), phase, canvases: [canvas], film, ready: (['dive', 'desert', 'car', 'carLive'] as const).filter(id => readiness.has(id)),
      where: scene04Progress.ref.current > 0 ? 'car' : scene02Progress.ref.current > 0 || scene03Progress.ref.current > 0 ? 'desert' : 'earth',
      stage: trail.at(-1)?.s, trail: trail.slice(-12) };
    lostAt = now;
    write(store('session'), VISIT, [...gfx.visitLosses(), last]);
    write(store('local'), DEVICE, [...gfx.deviceLosses(), last]);
    const d: Decision = gfx.visitLosses().length >= 2 ? 'static' : 'recover';
    console.warn(`[gfx] WebGL context lost (${canvas}) during ${phase} at story ${last.P} (ready: ${last.ready?.join(', ') || 'none'}): ${feature('glfree') ? 'the story goes on without WebGL, same position (ARS-165)' : d === 'recover' ? 'rebuilding the 3D page once, same position' : 'second loss this visit, still-image page'}`);
    listeners.forEach(f => f(d, last!));
  },
  /** may this page create a WebGL context now? A fresh check (a throwaway context, released at once): false while Chrome blocks WebGL
   *  for this site after a GPU-process exit (about 2 minutes) */
  webglAllowed() {
    if (lostAt && Date.now() - lostAt < simulatedBlockMs()) return false;
    try { const gl = document.createElement('canvas').getContext('webgl2'); if (!gl) return false; gl.getExtension('WEBGL_lose_context')?.loseContext(); return true; } catch { return false; }
  },
  /** rewrite the current incident (more canvases joined it) */
  save() { if (!last) return; const v = gfx.visitLosses(), d = gfx.deviceLosses(); if (v.length) v[v.length - 1] = last; if (d.length) d[d.length - 1] = last; write(store('session'), VISIT, v); write(store('local'), DEVICE, d); },
  /** one listener on the document for every canvas of the page (context-loss events do not bubble; the capture phase sees them all).
   *  The engine's own teardown also loses contexts on purpose (three.js forceContextLoss() in the car world's dispose, React Three Fiber
   *  when the Earth unmounts, e.g. on a language switch), and removes the canvas with it; a real loss leaves the canvas on the page. So a
   *  loss counts only if its canvas is still on the page a moment later. */
  watch() {
    if (watching || typeof document === 'undefined') return; watching = true;
    document.addEventListener('webglcontextlost', e => { const c = e.target as Element | null; setTimeout(() => { if (c?.isConnected) gfx.lost(name(c)); }, 80); }, true);
  },
};
// diagnostics builds only: the record and the stage trail, read by the phone harness (docs/audit/2026-12-16-desert/harness/desert-fault.mjs)
if (typeof window !== 'undefined' && process.env.NEXT_PUBLIC_PERF) (window as unknown as { __gfx?: typeof gfx }).__gfx = gfx;
