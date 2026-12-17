'use client';
import { GATE_LEAVE_VH, GATE_SHOW_MS, GATE_TIMEOUT_MS, readiness, type SceneId } from '@/lib/engine/readiness';
import { CITY, cityScene } from '@/lib/film/city';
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
import { scene01Progress, scene02Progress, scene03Progress, scene04Progress } from '@/lib/scene01/progress';
import { STILLS, type Still, type StillSet } from '@/lib/scene01/stills';
import { Scene03Content } from './Scene03Content';
import { Scene02Content } from './Scene02Content';
import { CAR_WARP, DIVE_WARP, EARTH_WARP } from '@/lib/scene01/warp';
import { SCALE, SECTORS, earthNight, earthOn, earthProgress, scale, sectors } from '@/lib/scene01/scale';
import { Scene03HorseCanvas } from './Scene03HorseCanvas';
import { Scene03BlenderCanvas } from './Scene03BlenderCanvas';
import { Scene03Film } from './Scene03Film';
import { readVariant } from '@/lib/recon/variant';
import { lengths, touchLayout } from '@/lib/story/scenes';
import { StudioMount } from '../studio/StudioMount';
import { PerfMount } from '../perf/PerfMount';
import { perf } from '@/lib/perf/flags';
import { feature } from '@/lib/engine/features';
import { lookahead } from '@/lib/engine/lookahead';
import { storyNav } from '@/lib/story/nav';
import { gfx } from '@/lib/engine/stability';
import { backendFor, chooseAgain, filmOnly, noWebGL } from '@/lib/engine/backend';
import { presentation, settlePresentation, subscribePresentation } from '@/lib/engine/presentation';
import { asset } from '@/lib/asset';
import { note } from '@/lib/beta/note';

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
type Mode = 'pending' | 'live' | 'nogl' | 'blocked' | FallbackReason;   // nogl: ARS-165, the story without WebGL; blocked: ARS-161 (?p6=-glfree), WebGL refused by the browser for a while after a loss
const subscribeMotion = (cb: () => void) => { const m = window.matchMedia('(prefers-reduced-motion: reduce)'); m.addEventListener('change', cb); return () => m.removeEventListener('change', cb); };
function envSnapshot(): Mode {
  const q = new URLSearchParams(window.location.search);
  if (q.get('motion') === 'reduce' || (q.get('motion') !== 'full' && window.matchMedia('(prefers-reduced-motion: reduce)').matches)) return 'reduced';
  if (feature('recover') && gfx.exhausted()) return feature('glfree') ? 'nogl' : 'webgl';   // ARS-161: two lost contexts this visit: no third attempt (ARS-165: the story without WebGL)
  if (q.get('webgl') === 'off') return 'webgl';
  // ARS-165: no WebGL here: the story without it, at once. That includes Chrome refusing it to the site for a while after a GPU-process
  // exit, whatever page or tab caused it (a block is per host; seen on the Realme 5 Pro when a page opened inside one). ?p6=-glfree
  // (ARS-161): after this visit's own loss, wait for WebGL (a value of its own: 'pending' is also the value before hydration, so React
  // would see no change and never start the wait); otherwise the still-image page
  if (!hasWebGL()) return !feature('recover') ? 'webgl' : feature('glfree') ? 'nogl' : gfx.recentLoss(BLOCKED_MAX_MS) ? 'blocked' : 'webgl';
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
/** ARS-161: after a lost context the GPU process restarts (~1 s on the Realme 5 Pro); the rebuild waits that long, then as long as Chrome
 *  refuses WebGL to the site (up to 2 minutes after a GPU-process exit), checking every 5 s; past BLOCKED_MAX_MS the still-image page */
const RECOVER_DELAY_MS = 1200, BLOCKED_CHECK_MS = 5000, BLOCKED_MAX_MS = 150_000;
export function Scene01Experience({ lang }: { lang: Lang }) {
  const env = useSyncExternalStore(subscribeMotion, envSnapshot, (): Mode => 'pending');
  const [forced, setForced] = useState<FallbackReason | null>(null);
  // ARS-161 (?p6=-recover): a lost WebGL context rebuilds the 3D page once (a new generation of it), in the same language at the same story
  // position; a second one this visit gives the still-image page (lib/engine/stability.ts). No reload either way.
  const [rebuild, setRebuild] = useState<{ gen: number; P: number | null }>({ gen: 0, P: null }); const recovering = useRef(false);
  // suspended: from the moment of the loss until the rebuild, the 3D is unmounted (every canvas, the Earth, the desert, the car world's
  // build, which is aborted): a lost page otherwise keeps working on the GPU (three.js asks Chrome to restore its contexts, the car world's
  // build goes on, the render loops run), and on the Realme 5 Pro that took the fresh GPU process down again 5.5 s later. The header,
  // the language switch and the scroll position stay.
  const [waiting, setWaiting] = useState(false); const [suspended, setSuspended] = useState(false);
  // ARS-165: WebGL is gone for the rest of this visit (lost here; see envSnapshot for a page opened while the browser refuses it)
  const [lostGl, setLostGl] = useState(false);
  // ARS-196: a page that cannot get a WebGL context although it expected one (a language switch keeps the earlier "WebGL works" answer, and
  // Chrome refuses the new page after a GPU fault) goes on without WebGL at the same place (ARS-165), not to the still-picture page
  const onFallback = useCallback((reason: FallbackReason) => {
    if (recovering.current && reason !== 'reduced') return;
    if (reason === 'assets' && feature('glfree') && !gfx.webglAllowed()) { noWebGL(); setLostGl(true); return; }
    setForced(current => current ?? reason);
  }, []);
  // ARS-189/190 (?p11=+logofix, +headfix): the candidate layout corrections are CSS rules under html[data-fix~=…]
  useEffect(() => { document.documentElement.dataset.fix = feature('headfix') ? 'head' : ''; }, []);
  useEffect(() => {
    if (!feature('recover')) return;
    gfx.watch(); let timer = 0;
    const off = gfx.subscribe((d, loss) => {
      window.clearTimeout(timer);
      // ARS-165 (?p6=-glfree: the ARS-161 rule below): the story goes on at once without WebGL, in place, after a first loss and a second
      // alike. The 3D goes in the same step (every canvas, the car world's build), which also keeps a lost page from working on the GPU.
      // Nothing waits for the browser to allow WebGL again (up to two minutes after a GPU-process exit) and no 3D is built again in this
      // visit, so the fresh GPU process is not taken down a second time either; the next visit starts live again.
      if (feature('glfree')) { recovering.current = true; setWaiting(false); setSuspended(false); noWebGL(); setLostGl(true); return; }
      if (d === 'static') { recovering.current = false; setWaiting(false); setForced(current => current ?? 'webgl'); return; }
      recovering.current = true; const t0 = Date.now(); setSuspended(true); setWaiting(true);
      const attempt = () => {
        if (gfx.webglAllowed()) {
          // the reader may have scrolled on while the page waited: rebuild where they are now (the text kept scrolling)
          const P = Date.now() - t0 > RECOVER_DELAY_MS + 500 ? storyNav.at() || loss.P : loss.P;
          chooseAgain(); setWaiting(false); setSuspended(false); setRebuild(r => ({ gen: r.gen + 1, P }));
          timer = window.setTimeout(() => { recovering.current = false; }, 8000); return;
        }
        if (Date.now() - t0 > BLOCKED_MAX_MS) { recovering.current = false; setWaiting(false); setSuspended(false); setForced(current => current ?? 'webgl'); return; }
        console.info('[gfx] the browser does not allow WebGL here yet (it blocks a site for a while after a GPU-process exit): waiting');
        timer = window.setTimeout(attempt, BLOCKED_CHECK_MS);
      };
      timer = window.setTimeout(attempt, RECOVER_DELAY_MS);
    });
    return () => { off(); window.clearTimeout(timer); };
  }, []);
  // ARS-161: a reload while Chrome still refuses WebGL after this visit's lost context: the page waits (the loader, the "preparing" note)
  // and checks every 5 s, as the in-place rebuild does; once WebGL is allowed it starts as usual, past BLOCKED_MAX_MS the still-image page
  const [unblocked, setUnblocked] = useState<boolean | null>(null);
  const blockedNow = env === 'blocked';
  useEffect(() => {
    if (!blockedNow) return;
    const t0 = Date.now(); let timer = 0;
    const check = () => {
      if (gfx.webglAllowed()) { webglOk = null; setUnblocked(true); return; }
      if (Date.now() - t0 > BLOCKED_MAX_MS) { setUnblocked(false); return; }
      timer = window.setTimeout(check, BLOCKED_CHECK_MS);
    };
    timer = window.setTimeout(check, 0); return () => window.clearTimeout(timer);
  }, [blockedNow]);
  const mode = forced ?? (lostGl ? 'nogl' : blockedNow ? (unblocked === true ? 'live' : unblocked === false ? 'webgl' : 'pending') : env);
  if (mode === 'nogl') noWebGL();   // before the scenes below choose how to draw (once; Scene 04: film only, else its picture sequence)
  if (mode !== 'pending' && mode !== 'live' && mode !== 'nogl') return <PerformanceFallback lang={lang} reason={mode} />;
  return <>
    <Scene01Live key={rebuild.gen} lang={lang} enabled={(mode === 'live' || mode === 'nogl') && !suspended} gl={mode !== 'nogl'} settleMs={lostGl ? RECOVER_DELAY_MS : 0} onFallback={onFallback} resumeAt={rebuild.P} />
    {(waiting || (blockedNow && unblocked === null)) && <div className="scene-hold" role="status">{lang === 'ar' ? 'جارٍ تجهيز المشهد' : 'Preparing the scene'}</div>}
  </>;
}

const stillSet = () => window.innerWidth / Math.max(1, window.innerHeight) < 0.8 ? STILLS.portrait : STILLS.wide;
const stillUrl = (set: StillSet, st: Still) => asset(`/stills/${set.dir}/${st.name}.webp`);
/** the still for the story's position: the Earth by Scene 01's own progress, the dive and the horse walk by their share of the scroll */
function stillAt(set: StillSet, upTo: StillsUpTo) {
  const s2 = scene02Progress.ref.current, s3 = scene03Progress.ref.current, s14 = scale.ref.current;
  // ARS-173: Scene 14 is the Earth at night: without WebGL its own pictures (the Earth renderer cannot always be started again); from
  // Scene 15 on (the city again, over this backdrop) its last one stays, as the live Earth does under the dark, never the desert's
  const night = s14 > 0 && set.stills.some(x => x.scene === 14);
  const scene = night ? 14 : upTo === 1 ? 1 : s3 > 0 ? 3 : s2 > (upTo === 'film' ? FILM_FADE_END : 0) ? 2 : 1, at = scene === 14 ? s14 : scene === 3 ? s3 : scene === 2 ? DIVE_WARP.inv(s2) : scene01Progress.ref.current;
  let best = set.stills[0], d = Infinity;
  for (const st of set.stills) if (st.scene === scene && Math.abs(st.at - at) < d) { d = Math.abs(st.at - at); best = st; }
  return best;
}
/** ARS-165, ARS-166: what the story without WebGL shows under Scenes 01-03 (owner 2026-12-16: pictures of today's live scenes, lib/scene01/stills.ts).
 *  The picture nearest the story's position fades in over the last one once decoded. The city names stay the live label layer: each Earth
 *  picture carries where its cities were, mapped here through the picture's cover crop to this screen. */
/** ARS-167: with the desert as film (the recovery's first choice), the pictures cover Scene 01 only (upTo 1): its last picture, the cloud
 *  cover, stays under the film's first frame (the same cloud cover) while the film fades in.
 *  ARS-169 (?p7=-filmrecover gives upTo 1 back): 'film' keeps that cloud cover only through the film's fade-in (the dive's first 6 %) and
 *  shows the reader's own scene after it. Under a film that has painted the pictures are covered; they show in the second or so after a
 *  loss, while the films come back once the GPU process has restarted, and that second is then the dive, the walk or the walk's last
 *  picture (the one the car fades in over), not Scene 01's clouds. The pictures preload with the set either way (about 0.5 MB). */
type StillsUpTo = 1 | 3 | 'film';
const FILM_FADE_END = 0.06;   // the desert box fades in over Scene 02's first 5 % (the deserts() rule below)
function StillBackdrop({ projection, upTo = 3, onShown }: { projection: React.RefObject<ProjectedCity[]>; upTo?: StillsUpTo; onShown?: () => void }) {
  const a = useRef<HTMLDivElement>(null), b = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const layers = [a.current, b.current]; if (!layers[0] || !layers[1]) return;
    let front = 1, shown: Still | null = null, set = stillSet(), z = 0, dead = false, timer = 0;
    const place = () => {
      const st = shown; if (!st?.labels) { projection.current = []; return; }
      const W = window.innerWidth, H = window.innerHeight, [cw, ch] = set.css, k = Math.max(W / cw, H / ch), ox = (W - cw * k) / 2, oy = (H - ch * k) / 2;
      projection.current = st.labels.map(([id, x, y, facing]) => ({ id, x: ox + x * k, y: oy + y * k, facing, inFront: true }));
    };
    const update = () => {
      const st = stillAt(set, upTo); if (st === shown) return; shown = st; const url = stillUrl(set, st); const im = new Image(); im.src = url;
      void im.decode().catch(() => {}).then(() => {
        if (dead || shown !== st) return; if (!im.naturalWidth) { shown = null; return; }   // ARS-179: not here; asked again with the next step
        const next = layers[1 - front]!, prev = layers[front]!; front = 1 - front;
        next.style.backgroundImage = `url("${url}")`; next.style.zIndex = String(++z); next.dataset.on = 'true'; place();
        window.clearTimeout(timer); timer = window.setTimeout(() => { if (layers[front] !== prev) delete prev.dataset.on; }, 700);
        onShown?.();
      });
    };
    const preload = () => set.stills.forEach(st => { new Image().src = stillUrl(set, st); });   // one set: about 0.5 MB
    const onResize = () => { const now = stillSet(); if (now !== set) { set = now; shown = null; preload(); update(); } else place(); };
    const offs = [scene01Progress.subscribe(update), scene02Progress.subscribe(update), scene03Progress.subscribe(update), scale.subscribe(update), sectors.subscribe(update)];
    window.addEventListener('resize', onResize); update(); preload();
    return () => { dead = true; window.clearTimeout(timer); offs.forEach(off => off()); window.removeEventListener('resize', onResize); projection.current = []; };
  }, [projection, upTo, onShown]);
  return <div className="s01-stills" aria-hidden="true"><div ref={a} /><div ref={b} /></div>;
}

function Scene01Live({ lang, enabled, gl = true, settleMs = 0, onFallback, resumeAt = null }: { lang: Lang; enabled: boolean; gl?: boolean; settleMs?: number; onFallback: (reason: FallbackReason) => void; resumeAt?: number | null }) {
  const compact = useSyncExternalStore(subscribeCompact, isCompact, () => true); const touch = useSyncExternalStore(subscribeCompact, touchLayout, () => false); const L = lengths(compact, compact && touch); const later = useMemo(() => LATER(L.spans), [L.spans]); const [ready, setReady] = useState(false); const [shell, setShell] = useState(false); const [earthPaused, setEarthPaused] = useState(false); const [scaleOn, setScaleOn] = useState(false); const [variant] = useState(() => readVariant());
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
  const onLost = useCallback(() => { if (!feature('recover')) onFallback('webgl'); }, [onFallback]);   // ARS-161: with recovery, lib/engine/stability.ts decides
  const onAssetError = useCallback(() => onFallback('assets'), [onFallback]);
  useEffect(() => { (window as unknown as { __scrollTo?: (p: number) => void }).__scrollTo = p => scene01Progress.api?.scrollTo(p, true); return () => { delete (window as unknown as { __scrollTo?: unknown }).__scrollTo; }; }, []);
  const [mount2, setMount2] = useState(false); const s2box = useRef<HTMLDivElement>(null); const s3box = useRef<HTMLDivElement>(null);
  const blender = useSyncExternalStore(noSub, readBlenderFlag, () => true); // default since owner approval; ?scene03=old restores the previous canvas // Scenes 02 and 03 share one desert renderer.
  // ARS-167: the desert as film (lib/engine/backend.ts): the live desert renderer is never mounted. If the film cannot start (no variant
  // this browser decodes, files missing), the live desert takes its place before the reader gets there (or, without WebGL, the pictures)
  const [desertFilmFailed, setDesertFilmFailed] = useState(false); const onDesertFilmFail = useCallback(() => { console.warn('[film] desert: the film could not start; the live desert instead'); setDesertFilmFailed(true); }, []);
  // ARS-171: the visit's configuration A/B/C (lib/engine/presentation.ts) is worked out while the Earth loads; the desert, the car world and
  // the look-ahead downloads wait for it, so a phone given the films never starts the live worlds' files or renderers
  const presented = useSyncExternalStore(subscribePresentation, () => presentation() !== null, () => false);
  useEffect(() => { void settlePresentation(); }, []);
  const desertFilm = enabled && (presented || !gl) && !desertFilmFailed && backendFor('desert') === 'film';
  // ARS-173 (master plan §47.6): no safe live desert and no film here (a recorded loss or slow desert on a wide screen or without a decoder):
  // the dive and the horse walk as their still pictures (the same pictures as the story without WebGL), the Earth still live
  const desertStill = enabled && gl && presented && backendFor('desert') === 'still';
  const stillProjection = useRef<ProjectedCity[]>([]);
  const onDesertStill = useCallback(() => { readiness.mark('dive'); readiness.mark('desert'); }, []);
  // ARS-179: the pictures that stand in while the desert's film cannot be had; on screen only once one of them has arrived
  const standProjection = useRef<ProjectedCity[]>([]); const [standShown, setStandShown] = useState(false);
  const onStand = useCallback(() => { setStandShown(true); onDesertStill(); }, [onDesertStill]);
  const desertStandIn = <div style={{ position: 'absolute', inset: 0, visibility: standShown ? 'visible' : 'hidden' }}><StillBackdrop projection={standProjection} upTo={3} onShown={onStand} /></div>;
  useEffect(() => {
    if (!ready || !enabled || loading || !gl || !presented) return;   // ARS-165: the story without WebGL loads no 3D files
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
  }, [ready, enabled, loading, gl, presented]);
  // ARS-165: the story without WebGL: nothing to wait for (the loader of a page opened that way closes at once); after a loss on this
  // page, the scenes' content (Scene 04's film decoder among them) comes back once the GPU process has restarted (settleMs, about 1 s
  // on the Realme 5 Pro); a short note says the story goes on without 3D (ARS-166, owner 2026-12-16: the gate's own pill, no spinner, 4 s)
  const [settled, setSettled] = useState(false); const [glNoteDone, setGlNoteDone] = useState(false); const noGl = enabled && !gl;
  useEffect(() => {
    if (!noGl) return;
    const t1 = window.setTimeout(() => setSettled(true), settleMs), t2 = window.setTimeout(() => setGlNoteDone(true), 4000);
    return () => { window.clearTimeout(t1); window.clearTimeout(t2); };
  }, [noGl, settleMs]);
  useEffect(() => { storyNav.spans = L.spans; }, [L.spans]);
  // ARS-175: the controlled beta's anonymous measurements (lib/beta/telemetry.ts); only a build made with NEXT_PUBLIC_BETA_METRICS loads them
  useEffect(() => { if (!process.env.NEXT_PUBLIC_BETA_METRICS) return; let stop: (() => void) | null = null, gone = false;
    void import('@/lib/beta/telemetry').then(m => { if (!gone) stop = m.startTelemetry(lang); }); return () => { gone = true; stop?.(); }; }, [lang]);
  // ARS-161: after a rebuild, take the reader back to where the lost context found them: through the gates as each scene becomes ready
  // (the gate's own message shows while it waits), and stop as soon as the reader scrolls on their own, or after a minute
  useEffect(() => {
    if (resumeAt === null || loading || !enabled) return;
    const t0 = performance.now(); let landed = -1;
    const id = window.setInterval(() => {
      const at = storyNav.at();
      if (Math.abs(at - resumeAt) < 0.002 || performance.now() - t0 > 60_000 || (landed >= 0 && Math.abs(at - landed) > 0.002)) { window.clearInterval(id); return; }
      landed = storyNav.jump?.(resumeAt) ?? -1;
    }, 400);
    return () => window.clearInterval(id);
  }, [resumeAt, loading, enabled]);   // ARS-151: the scene index and the jumps use the live scenes' spans for this layout
  // Scroll gate: the story holds at a hand-off until the next scene can draw, and never longer than GATE_TIMEOUT_MS.
  // ARS-125 (?p4=-gatewait: the previous rule): a wait is a state, not a reading of the scroll position. The scroll controller puts an
  // over-scroll back to the gate, so "past the gate" was true only while a finger moved: the message went off after every swipe and came
  // back with the next one, and its timeout restarted each time (live, vivo V30 Lite; trace: 4 messages in 12 s at one unready gate).
  // Now a wait starts when the reader reaches the gate of a scene that cannot draw yet, and ends only when that scene is ready, when the
  // reader goes clearly back, or when the waits at this gate add up to GATE_TIMEOUT_MS (the gate then stays open for that scene). The
  // message shows once a wait has lasted GATE_SHOW_MS, so a scene that arrives within that time never flashes it.
  const [holding, setHolding] = useState(false); const heldSince = useRef(0); const split = L.split, split3 = L.split3;
  // ARS-162 (?p6=-livegate): with Scene 04 as film, Scene 05 (the first live car scene) is a gate of its own: the story holds at its start
  // until the live car world can draw, like the other gates (same message, same time limit, never past GATE_TIMEOUT_MS)
  const paidAt = later[0]?.start ?? 1, liveGate = enabled && backendFor('s04') === 'film' && feature('livegate');
  // ARS-173 (?p9=-citygate): with the city as films or stills (lib/film/cityChain.ts), the story holds at a city scene's start until that
  // scene's own picture is ready (its film's first frame, or its still): the reader waits on the previous scene's last frame (the same
  // camera path), never on an empty or unrelated picture; a jump waits only for the scene it lands in
  const cityGate = enabled && feature('citygate') && (backendFor('s04') === 'still' || (backendFor('s04') === 'film' && filmOnly() && feature('cityfilm')));
  const cityNeed = useCallback((wanted: number): [SceneId, number] | null => {
    // a reader held at a scene's gate (just before its start) is that scene's, not the one before: otherwise a jump over scenes never
    // prepared would be pulled back gate after gate (found 2026-12-16: a jump from Scene 05 to 17 ended at Scene 15's start)
    let at: string | null = null; for (const l of later) if (wanted >= l.start - 0.0005) at = l.id;
    const i = at ? cityScene(at) : -1; if (i < 1) return null;
    const id: SceneId = `city:${CITY[i].scene}`, start = later.find(l => l.id === CITY[i].scene)?.start;
    return readiness.has(id) || start == null ? null : [id, start - 0.0004];
  }, [later]);
  const wait = useRef<{ id: SceneId | null; since: number; waited: number; open: Set<SceneId> }>({ id: null, since: 0, waited: 0, open: new Set() });
  const leave = GATE_LEAVE_VH / L.total;   // "clearly back": this much of a screen before the gate, as a fraction of the story
  // ARS-165: the story without WebGL has no scene to wait for: the gate opens. The gate stays the same function (the scroll controller is
  // re-created when it changes, and that briefly published position 0: the first poster and Scene 01's copy flashed for about a second)
  // (the same for Scene 05's live gate: Scene 04 becomes a film at that switch, which changed liveGate and with it the gate)
  const glOn = useRef(gl), liveGateOn = useRef(liveGate), cityGateOn = useRef(cityGate); useEffect(() => { glOn.current = gl; liveGateOn.current = liveGate; cityGateOn.current = cityGate; }, [gl, liveGate, cityGate]);
  const gate = useCallback((wanted: number) => {
    if (!glOn.current) { heldSince.current = 0; setHolding(false); return 1; }
    const desert: SceneId = blender ? 'desert' : 'dive';
    if (!feature('gatewait')) {
      let limit = 1;
      if (!readiness.has(desert)) limit = split * 0.995;   // under Scene 01's cloud cover
      else if (!readiness.has('car')) limit = split3;
      else if (liveGateOn.current && !readiness.has('carLive')) limit = paidAt - 0.0004;
      if (wanted <= limit) { heldSince.current = 0; setHolding(false); return 1; }
      setMount2(true);
      heldSince.current ||= performance.now();
      if (performance.now() - heldSince.current > GATE_TIMEOUT_MS) { note('gate:timeout', 'blender'); setHolding(false); return 1; }
      setHolding(true); return limit;
    }
    const w = wait.current, now = performance.now();
    // the same gates as before: the desert under Scene 01's cloud cover, then the car at the end of the horse walk
    const need: [SceneId, number] | null = !readiness.has(desert) ? [desert, split * 0.995] : !readiness.has('car') ? ['car', split3]
      : liveGateOn.current && !readiness.has('carLive') ? ['carLive', paidAt - 0.0004] : cityGateOn.current ? cityNeed(wanted) : null;
    if (!need || w.open.has(need[0])) { w.id = null; w.since = 0; w.waited = 0; setHolding(false); return 1; }
    const [id, limit] = need;
    if (w.id !== id) { w.id = id; w.since = 0; w.waited = 0; }
    if (wanted > limit) { setMount2(true); if (!w.since) w.since = now; }   // at the gate (or pushing past it): waiting
    else if (w.since && limit - wanted > leave) { w.waited += now - w.since; w.since = 0; }   // clearly back: no longer waiting here
    const waited = w.waited + (w.since ? now - w.since : 0);
    if (waited > GATE_TIMEOUT_MS) { note('gate:timeout', id); w.open.add(id); w.since = 0; setHolding(false); return 1; }
    setHolding(!!w.since && waited >= GATE_SHOW_MS);
    return wanted > limit ? limit : 1;
  }, [blender, split, split3, leave, paidAt, cityNeed]);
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
    {loading && <ArsannLoader lang={lang} ready={ready || noGl} onDismiss={dismissLoader} />}
    <ScrollController gate={enabled ? gate : undefined} lengthVh={L.total} split={L.split} split2={L.split2} split3={L.split3} later={later} warp4={CAR_WARP} warp1={EARTH_WARP} warp2={DIVE_WARP} touch={compact} locked={loading}>
      <div className="s01-poster" data-hidden={ready || !gl} aria-hidden="true" />
      <div className="s01-canvas" data-ready={ready || noGl} data-shell={shell}>
        {enabled && gl && <CanvasBoundary onError={onAssetError}><ExperienceCanvas sunGlow onShell={onShell} paused={earthPaused && !scaleOn} variant={variant} progressRef={earthProgress} nightRef={earthNight} projection={projection} onReady={onReady} onContextLost={onLost} onAssetError={onAssetError} onStats={onStats} /></CanvasBoundary>}
      </div>
      {enabled && !gl && <StillBackdrop projection={projection} upTo={desertFilm ? (feature('filmrecover') ? 'film' : 1) : 3} />}
      <div className="s01-sun" aria-hidden="true" />
      {enabled && <div ref={s2box} className="s02-canvas" aria-hidden="true">{gl && mount2 && !blender && !desertStill && <Scene03HorseCanvas />}</div>}
      {enabled && ((gl && blender) || desertFilm) && <div ref={s3box} className="s02-canvas" aria-hidden="true" style={{ visibility: 'hidden', opacity: 0 }}>{desertFilm ? (gl ? mount2 : settled) && <Scene03Film onFail={onDesertFilmFail} standIn={desertStandIn} /> : desertStill ? mount2 && <StillBackdrop projection={stillProjection} upTo={3} onShown={onDesertStill} /> : mount2 && <Scene03BlenderCanvas />}</div>}
      {enabled && <Scene02Content lang={lang} />}
      {enabled && (gl ? ready && !loading && mount2 : !loading && settled) && <Scene03Content key={gl ? 'gl' : 'nogl'} lang={lang} />}
      <SceneLabels projection={projection} lang={lang} variant={variant} />
      <Scene01Content lang={lang} />
      <SiteHeader lang={lang} />
      <SceneProgress lang={lang} />
      {holding && gl && <div className="scene-hold" role="status">{lang === 'ar' ? 'جارٍ تجهيز المشهد التالي' : 'Preparing the next scene'}</div>}
      {noGl && !glNoteDone && <div className="scene-hold" data-still="" role="status">{lang === 'ar' ? 'نتابع دون الرسوم ثلاثية الأبعاد' : 'Continuing without 3D'}</div>}
    </ScrollController>
    <StudioMount />
    <PerfMount />
    </>
  );
}
