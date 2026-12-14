'use client';
import { GATE_LEAVE_VH, GATE_SHOW_MS, GATE_TIMEOUT_MS, readiness, type SceneId } from '@/lib/engine/readiness';
import { Component, type ReactNode, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { ArsannLoader } from './ArsannLoader';
import { ExperienceCanvas } from './ExperienceCanvas';   // static import: three.js + the canvas ride in the first parallel JS download instead of a second, later request (the canvas only ever renders on the client: `enabled` is false on the server)
import { ScrollController } from './ScrollController';
import { Scene01Content } from './Scene01Content';
import { SceneLabels } from './SceneLabels';
import { SceneProgress } from './SceneProgress';
import { SiteHeader } from './SiteHeader';
import { PerformanceFallback, type FallbackReason } from './PerformanceFallback';
import type { ProjectedCity, ReconStats } from './EarthScene';
import type { Lang } from '@/content/scene01';
import { scene01Progress, scene02Progress, scene04Progress } from '@/lib/scene01/progress';
import { Scene03Content } from './Scene03Content';
import { Scene02Content } from './Scene02Content';
import { CAR_WARP, DIVE_WARP, EARTH_WARP } from '@/lib/scene01/warp';
import { SCALE, SECTORS, earthNight, earthOn, earthProgress, scale, sectors } from '@/lib/scene01/scale';
import { Scene03HorseCanvas } from './Scene03HorseCanvas';
import { Scene03BlenderCanvas } from './Scene03BlenderCanvas';
import { readVariant } from '@/lib/recon/variant';
import { lengths } from '@/lib/story/scenes';
import { StudioMount } from '../studio/StudioMount';
import { PerfMount } from '../perf/PerfMount';
import { perf } from '@/lib/perf/flags';
import { feature } from '@/lib/engine/features';
import { lookahead } from '@/lib/engine/lookahead';

let webglOk: boolean | null = null;
function hasWebGL() {
  if (webglOk === null) {
    try {
      const gl = document.createElement('canvas').getContext('webgl2');
      webglOk = !!gl && gl.getParameter(gl.MAX_TEXTURE_SIZE) >= 2048;
      gl?.getExtension('WEBGL_lose_context')?.loseContext();
    } catch { webglOk = false; }
  }
  return webglOk;
}
/** Scroll length per scene in vh. Phones get ~55 % of the desktop length: a normal swipe then moves the story a clear step instead of needing very long drags. */
// Owner 2026-12-05: less scroll for the same story (Earth 700 -> 560 with its end clouds halved by EARTH_WARP; landing 260 -> 150 by DIVE_WARP; horse 450 -> 400).
// Lengths and hand-offs now come from the one story list (lib/story/scenes.ts); same numbers while scenes 1–4 are the live ones.
const LATER = (spans: ReturnType<typeof lengths>['spans']) => spans.slice(spans.findIndex(s => s.id === 'car') + 1);
const isCompact = () => window.matchMedia('(max-width: 820px), (pointer: coarse)').matches;
const subscribeCompact = (cb: () => void) => { const m = window.matchMedia('(max-width: 820px), (pointer: coarse)'); m.addEventListener('change', cb); return () => m.removeEventListener('change', cb); };
type Mode = 'pending' | 'live' | FallbackReason;
const subscribeMotion = (cb: () => void) => { const m = window.matchMedia('(prefers-reduced-motion: reduce)'); m.addEventListener('change', cb); return () => m.removeEventListener('change', cb); };
function envSnapshot(): Mode {
  const q = new URLSearchParams(window.location.search);
  if (q.get('motion') === 'reduce' || (q.get('motion') !== 'full' && window.matchMedia('(prefers-reduced-motion: reduce)').matches)) return 'reduced';
  if (q.get('webgl') === 'off' || !hasWebGL()) return 'webgl';
  return 'live';
}

class CanvasBoundary extends Component<{ children: ReactNode; onError: () => void }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { this.props.onError(); }
  render() { return this.state.failed ? null : this.props.children; }
}

/** Orchestrates Scene 01: persistent canvas + scroll owner + HTML layers. Decides live vs still-image fallback from device capability (never from user-agent sniffing). */
const noSub = () => () => {}; const readBlenderFlag = () => new URLSearchParams(window.location.search).get('scene03') !== 'old';
export function Scene01Experience({ lang }: { lang: Lang }) {
  const env = useSyncExternalStore(subscribeMotion, envSnapshot, (): Mode => 'pending');
  const [forced, setForced] = useState<FallbackReason | null>(null);
  const onFallback = useCallback((reason: FallbackReason) => setForced(current => current ?? reason), []);
  const mode = forced ?? env;
  if (mode !== 'pending' && mode !== 'live') return <PerformanceFallback lang={lang} reason={mode} />;
  return <Scene01Live lang={lang} enabled={mode === 'live'} onFallback={onFallback} />;
}

function Scene01Live({ lang, enabled, onFallback }: { lang: Lang; enabled: boolean; onFallback: (reason: FallbackReason) => void }) {
  const compact = useSyncExternalStore(subscribeCompact, isCompact, () => true); const L = lengths(compact); const later = useMemo(() => LATER(L.spans), [L.spans]); const [ready, setReady] = useState(false); const [shell, setShell] = useState(false); const [earthPaused, setEarthPaused] = useState(false); const [scaleOn, setScaleOn] = useState(false); const [variant] = useState(() => readVariant());
  const projection = useRef<ProjectedCity[]>([]); const lowFps = useRef(0);
  const onStats = useCallback((s: ReconStats) => {
    if (!document.hidden && s.quality === 'low' && s.tier === 'low' && s.frames >= 30 && s.fps < 20) {
      if (++lowFps.current >= 3) onFallback('perf');
    } else lowFps.current = 0;
  }, [onFallback]);
  const onReady = useCallback(() => setReady(true), []); const onShell = useCallback(() => setShell(true), []);
  const [loading, setLoading] = useState(true);
  const dismissLoader = useCallback(() => setLoading(false), []);
  // Run after ScrollController creates/recreates Lenis (including compact layout changes).
  useLayoutEffect(() => {
    if (loading) scene01Progress.api?.stop();
    else scene01Progress.api?.start();
  }, [loading, compact]);
  const onLost = useCallback(() => onFallback('webgl'), [onFallback]);
  const onAssetError = useCallback(() => onFallback('assets'), [onFallback]);
  useEffect(() => { (window as unknown as { __scrollTo?: (p: number) => void }).__scrollTo = p => scene01Progress.api?.scrollTo(p, true); return () => { delete (window as unknown as { __scrollTo?: unknown }).__scrollTo; }; }, []);
  const [mount2, setMount2] = useState(false); const s2box = useRef<HTMLDivElement>(null); const s3box = useRef<HTMLDivElement>(null);
  const blender = useSyncExternalStore(noSub, readBlenderFlag, () => true); // default since owner approval; ?scene03=old restores the previous canvas // Scenes 02 and 03 share one desert renderer.
  useEffect(() => {
    if (!ready || !enabled || loading) return;
    if (perf.on('preload')) lookahead();   // ARS-125: the next scenes' files start downloading now (network only; lib/engine/lookahead.ts)
    const c = (navigator as Navigator & { connection?: { downlink?: number; effectiveType?: string; saveData?: boolean } }).connection;
    const slow = c?.saveData || ['slow-2g', '2g', '3g'].includes(c?.effectiveType ?? '') || (c?.downlink ?? 10) < 3;
    let idleId: number | undefined;
    const mount = () => setMount2(true);
    // Every link preloads the next scene; constrained links just start later so the Earth keeps the bandwidth first.
    const timer = perf.off('preload') ? undefined : window.setTimeout(() => {
      if (window.requestIdleCallback) idleId = window.requestIdleCallback(mount, { timeout: 1500 });
      else mount();
    }, slow ? 8000 : 1200);
    const approaching = (p: number) => { if (p > 0.55) mount(); };
    const off = scene01Progress.subscribe(approaching);
    approaching(scene01Progress.ref.current);
    return () => { clearTimeout(timer); if (idleId !== undefined) window.cancelIdleCallback(idleId); off(); };
  }, [ready, enabled, loading]);
  // Scroll gate: the story holds at a hand-off until the next scene can draw, and never longer than GATE_TIMEOUT_MS.
  // ARS-125 (?p4=-gatewait: the previous rule): a wait is a state, not a reading of the scroll position. The scroll controller puts an
  // over-scroll back to the gate, so "past the gate" was true only while a finger moved: the message went off after every swipe and came
  // back with the next one, and its timeout restarted each time (live, vivo V30 Lite; trace: 4 messages in 12 s at one unready gate).
  // Now a wait starts when the reader reaches the gate of a scene that cannot draw yet, and ends only when that scene is ready, when the
  // reader goes clearly back, or when the waits at this gate add up to GATE_TIMEOUT_MS (the gate then stays open for that scene). The
  // message shows once a wait has lasted GATE_SHOW_MS, so a scene that arrives within that time never flashes it.
  const [holding, setHolding] = useState(false); const heldSince = useRef(0); const split = L.split, split3 = L.split3;
  const wait = useRef<{ id: SceneId | null; since: number; waited: number; open: Set<SceneId> }>({ id: null, since: 0, waited: 0, open: new Set() });
  const leave = GATE_LEAVE_VH / L.total;   // "clearly back": this much of a screen before the gate, as a fraction of the story
  const gate = useCallback((wanted: number) => {
    const desert: SceneId = blender ? 'desert' : 'dive';
    if (!feature('gatewait')) {
      let limit = 1;
      if (!readiness.has(desert)) limit = split * 0.995;   // under Scene 01's cloud cover
      else if (!readiness.has('car')) limit = split3;
      if (wanted <= limit) { heldSince.current = 0; setHolding(false); return 1; }
      setMount2(true);
      heldSince.current ||= performance.now();
      if (performance.now() - heldSince.current > GATE_TIMEOUT_MS) { setHolding(false); return 1; }
      setHolding(true); return limit;
    }
    const w = wait.current, now = performance.now();
    // the same gates as before: the desert under Scene 01's cloud cover, then the car at the end of the horse walk
    const need: [SceneId, number] | null = !readiness.has(desert) ? [desert, split * 0.995] : !readiness.has('car') ? ['car', split3] : null;
    if (!need || w.open.has(need[0])) { w.id = null; w.since = 0; w.waited = 0; setHolding(false); return 1; }
    const [id, limit] = need;
    if (w.id !== id) { w.id = id; w.since = 0; w.waited = 0; }
    if (wanted > limit) { setMount2(true); if (!w.since) w.since = now; }   // at the gate (or pushing past it): waiting
    else if (w.since && limit - wanted > leave) { w.waited += now - w.since; w.since = 0; }   // clearly back: no longer waiting here
    const waited = w.waited + (w.since ? now - w.since : 0);
    if (waited > GATE_TIMEOUT_MS) { w.open.add(id); w.since = 0; setHolding(false); return 1; }
    setHolding(!!w.since && waited >= GATE_SHOW_MS);
    return wanted > limit ? limit : 1;
  }, [blender, split, split3, leave]);
  useEffect(() => {
    if (!enabled) return; const ss_ = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
    const root = document.documentElement; root.dataset.sky = 'space';
    const offPause = scene02Progress.subscribe(p => setEarthPaused(prev => { const next = p > 0.06; return prev === next ? prev : next; }));
    const updSky = () => { const next = scene04Progress.ref.current > 0.66 ? 'space' : scene01Progress.ref.current > 0.9 || scene02Progress.ref.current > 0.02 ? 'day' : 'space'; /* the last third of the car drive is the dark Smart Parking garage: light text again */ if (root.dataset.sky !== next) root.dataset.sky = next; };   // header flips to daylight tokens as the clouds fill the frame
    const labFade = () => { const s = scale.ref.current; if (s > 0) { root.style.setProperty('--labels-o', String(ss_(SCALE.labels[0], SCALE.labels[1], s) * (1 - ss_(SECTORS.dark[0], SECTORS.dark[1], sectors.ref.current)))); return; }   // ARS-145: back with the Earth in Scene 14 (ARS-146: into the dark with it as Scene 15 starts)
      const t = Math.min(1, Math.max(0, (scene01Progress.ref.current - 0.86) / 0.09)); root.style.setProperty('--labels-o', String(1 - t * t * (3 - 2 * t))); };   // city labels fade out as the clouds cover the globe
    const offLab = scene01Progress.subscribe(labFade);
    const earth = () => { labFade(); const on = earthOn(); setScaleOn(prev => prev === on ? prev : on); };   // the Earth draws again just before the car hands over to it, until Scene 15's dark covers it
    const offScale1 = scale.subscribe(earth), offScale2 = sectors.subscribe(earth); const offScale = () => { offScale1(); offScale2(); };
    const offSky1 = scene01Progress.subscribe(updSky), offSky2 = scene02Progress.subscribe(updSky), offSky3 = scene04Progress.subscribe(updSky); const offSky = () => { offSky1(); offSky2(); offSky3(); };
    // ARS-145: in Scene 14 the deserts stay hidden once the car has gone (the Earth is back on top), so they neither show nor render;
    // ARS-146: and through Scene 15 (the car film covers the screen again), where the city names stay under the --labels-o rule (0)
    const deserts = (p: number) => { const el = s2box.current; if (!el) return; const gone = scale.ref.current >= SCALE.dark[1], shown = gone ? 0 : ss_(0, 0.05, p), on = p > 0 && !gone; el.parentElement?.setAttribute('data-s14', String(gone)); el.style.opacity = String(shown); el.style.visibility = on ? 'visible' : 'hidden'; const b = s3box.current; if (b) { b.style.opacity = String(shown); b.style.visibility = on ? 'visible' : 'hidden'; }   /* one desert from the dive to the walk */ const st = el.parentElement; st?.setAttribute('data-s2', String(p > 0)); st?.style.setProperty('--s2-scrim', String(1 - ss_(0.02, 0.40, p))); st?.style.setProperty('--s2-text', String(1 - ss_(0, 0.06, p))); };
    const off2a = scene02Progress.subscribe(deserts);
    const off2b = scale.subscribe(() => deserts(scene02Progress.ref.current));
    const off2 = () => { off2a(); off2b(); };
    return () => { off2(); offSky(); offLab(); offScale(); root.style.removeProperty('--labels-o'); offPause(); delete root.dataset.sky; };
  }, [enabled, blender]);
  return (
    <>
    {loading && <ArsannLoader lang={lang} ready={ready} onDismiss={dismissLoader} />}
    <ScrollController gate={enabled ? gate : undefined} lengthVh={L.total} split={L.split} split2={L.split2} split3={L.split3} later={later} warp4={CAR_WARP} warp1={EARTH_WARP} warp2={DIVE_WARP} touch={compact} locked={loading}>
      <div className="s01-poster" data-hidden={ready} aria-hidden="true" />
      <div className="s01-canvas" data-ready={ready} data-shell={shell}>
        {enabled && <CanvasBoundary onError={onAssetError}><ExperienceCanvas sunGlow onShell={onShell} paused={earthPaused && !scaleOn} variant={variant} progressRef={earthProgress} nightRef={earthNight} projection={projection} onReady={onReady} onContextLost={onLost} onAssetError={onAssetError} onStats={onStats} /></CanvasBoundary>}
      </div>
      <div className="s01-sun" aria-hidden="true" />
      {enabled && <div ref={s2box} className="s02-canvas" aria-hidden="true">{mount2 && !blender && <Scene03HorseCanvas />}</div>}
      {enabled && blender && <div ref={s3box} className="s02-canvas" aria-hidden="true" style={{ visibility: 'hidden', opacity: 0 }}>{mount2 && <Scene03BlenderCanvas />}</div>}
      {enabled && <Scene02Content lang={lang} />}
      {enabled && ready && !loading && mount2 && <Scene03Content lang={lang} />}
      <SceneLabels projection={projection} lang={lang} variant={variant} />
      <Scene01Content lang={lang} />
      <SiteHeader lang={lang} />
      <SceneProgress lang={lang} />
      {holding && <div className="scene-hold" role="status">{lang === 'ar' ? 'جارٍ تجهيز المشهد التالي' : 'Preparing the next scene'}</div>}
    </ScrollController>
    <StudioMount />
    <PerfMount />
    </>
  );
}
