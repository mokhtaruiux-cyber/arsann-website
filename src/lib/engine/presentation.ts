/** ARS-171 (master plan §47.1): the presentation configuration of a visit, chosen once, from what this device can do.
 *
 *    A  full real-time: the Earth, the desert and the car world live (desktops and laptops always; capable, stable phones)
 *    B  the Earth live; the desert (Scenes 02-03) and Scene 04 as interactive films; no live car world (weaker or unstable phones: the
 *       conservative fallback, validated on the Realme 5 Pro, §46.19)
 *    C  the Earth and the desert live; Scene 04 as film; no live car world (phones that draw the desert reliably but not the car world)
 *
 *  Signals. None of them builds a heavy scene to find out:
 *    - the screen: the films are recorded 9:16, so only a portrait stage can show them as recorded; a wider one keeps the live scenes (a film
 *      would be cut at the top and bottom). The screen is a precondition of a film, never a measure of the device;
 *    - video decoding: a variant of each film that this browser's WebCodecs decodes (lib/film/filmPlayer.ts pickVariant, the films' own
 *      variants.json), checked with VideoDecoder.isConfigSupported;
 *    - representative GPU performance: the device profile's benchmark (lib/perf/deviceProfile.ts: ~0.3-1 s on a tiny context of its own,
 *      cached 7 days), the same score that gives weak phones the Medium preset. Measured: Mac M2 Pro 0.15-0.18, Realme 5 Pro 6.5,
 *      vivo V23e 13.5-21.8;
 *    - graphics stability: a WebGL context lost here while the desert or the car world was being prepared or drawn, this visit or within
 *      14 days (lib/engine/stability.ts);
 *    - measured drawing: a live desert or car world that could not hold 30 fps at its lowest pixel ratio on this device within 14 days
 *      (lib/engine/adaptiveDpr.ts records it), so a slow world is not built again on the next visit.
 *  No device or GPU names are matched. A heavy world is drawn live only where the measurements justify it; where they cannot (a weak or
 *  unmeasurable GPU, a recorded loss, a recorded slow world) its film is shown.
 *
 *  The address bar still decides when it names films (?film=desert, s04, s04-only, auto: lib/engine/backend.ts), and ?film=A|B|C or
 *  ?film=none (= A) force a configuration. ?p8=-adaptive restores the ARS-169 default: every chapter live unless the address asks.
 *  Desktops and laptops never run the benchmark or the decoder check: they are A, exactly as before (desktop Ultra unchanged).
 *
 *  ARS-173 (owner 2026-12-16, master plan §47.6):
 *    - a recorded loss or slow world is never built live again on this device, desktops and laptops included: that world is shown as its
 *      film where the film can be shown (a portrait stage, a decodable variant), else as its scenes' still pictures ('still'; ?p9=-citystill
 *      gives back ARS-171, where such a world stayed live). A missing decoder is never a reason to rebuild a world that failed here;
 *    - the limits are configurable: NEXT_PUBLIC_PRESENT_LIMITS at build time and ?plimits= in the address (both "desert:6,car:2");
 *    - the automatic choice is off unless the build is made for it (features.ts PHASE8.adaptive, NEXT_PUBLIC_ARSANN_FILMS=1). */
import { feature } from '@/lib/engine/features';
import { gfx } from '@/lib/engine/stability';
import { asset } from '@/lib/asset';

export type Config = 'A' | 'B' | 'C';
export type Signals = {
  coarse: boolean; portrait: boolean;
  /** the variant of each film this browser decodes (null: none) */
  decodes: { desert: string | null; s04: string | null };
  /** the device profile's benchmark (ms per megapixel per pass, lower is faster; null: it could not time this GPU, or did not answer) */
  score: number | null;
  memoryGB: number | null;
  desertUnstable: boolean; carUnstable: boolean; desertSlow: boolean; carSlow: boolean;
};
export type Presentation = { config: Config; desert: 'realtime' | 'film' | 'still'; city: 'realtime' | 'film' | 'still'; why: string; signals: Signals | null };

/** Live desert and car world need a benchmark score below these (provisional, like the Medium limit; to be calibrated with the V30 Lite,
 *  the V23e and an iPhone, master plan §47.1). desertLive is the profile's own "measurably weak" limit (AUTO_LIMITS.medium): the phones
 *  that get the Medium preset get the films. carLive is stricter: the car world is the heaviest world per frame and the biggest download
 *  (Mac, phone size: 180 shader programs and 22 MB against the desert's 76 and 7.7 MB, §46.19.3). */
const parseLimits = (raw: string | null | undefined) => { const out: { desertLive?: number; carLive?: number } = {};
  for (const part of (raw ?? '').split(',')) { const [k, v] = part.split(':').map(x => x.trim()), n = Number(v); if (!(n > 0)) continue; if (k === 'desert') out.desertLive = n; else if (k === 'car') out.carLive = n; }
  return out; };
export const PRESENT_LIMITS = { desertLive: 6, carLive: 2, ...parseLimits(process.env.NEXT_PUBLIC_PRESENT_LIMITS) };
/** ARS-173: the limits for this page: the build's, then ?plimits=desert:N,car:N */
export function presentLimits() { return typeof window === 'undefined' ? PRESENT_LIMITS : { ...PRESENT_LIMITS, ...parseLimits(new URLSearchParams(window.location.search).get('plimits')) }; }

/** the widest screen (width / height) a film is shown on: its own 9:16 (ARS-155) */
export const FILM_MAX_ASPECT = 9 / 16 + 0.005;
/** width / height of the box the scenes are drawn in: the fixed stage (100% × 100lvh, the large viewport). The browser's address bar only
 *  overlays it, so the window's own height is not the picture's shape (ARS-158). */
export function stageAspect() {
  const stage = document.querySelector('.s01-stage');
  let h = stage?.getBoundingClientRect().height ?? 0;
  if (!h) { const d = document.createElement('div'); d.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:100lvh;visibility:hidden;pointer-events:none';
    document.body.appendChild(d); h = d.getBoundingClientRect().height; d.remove(); }
  return window.innerWidth / Math.max(1, h || window.innerHeight);
}

/** The policy itself: signals in, configuration out (no side effects; the reasons say which signal decided). */
export function decide(s: Signals, L = PRESENT_LIMITS, stills = true): Presentation {
  // a world that is not drawn live: its film where it can be shown as recorded, else its still pictures (ARS-173)
  const kind = (f: string | null) => (s.portrait && f ? 'film' : 'still') as 'film' | 'still';
  const out = (config: Config, why: string): Presentation => ({ config, desert: config === 'B' ? kind(s.decodes.desert) : 'realtime', city: config === 'A' ? 'realtime' : kind(s.decodes.s04), why, signals: s });
  const filmable = s.coarse && s.portrait && !!s.decodes.desert && !!s.decodes.s04;
  if (!filmable) {
    // ARS-173: a loss or a slow world recorded here is never built live again, whatever the screen or the decoder
    const dr = [s.desertUnstable ? 'a WebGL context was lost here in the desert' : '', s.desertSlow ? 'the live desert could not hold 30 fps here' : ''].filter(Boolean);
    const cr = [s.carUnstable ? 'a WebGL context was lost here in the car world' : '', s.carSlow ? 'the live car world could not hold 30 fps here' : ''].filter(Boolean);
    const how = (f: string | null) => kind(f) === 'film' ? 'its film' : 'its still pictures (no film can be shown here)';
    if (stills && dr.length) return out('B', `${dr.join('; ')}: the desert and the city as ${how(s.decodes.desert)}`);
    if (stills && cr.length) return out('C', `${cr.join('; ')}: the city as ${how(s.decodes.s04)}`);
    if (!s.coarse) return out('A', 'a desktop or laptop: full real-time');
    if (!s.portrait) return out('A', 'a screen wider than 9:16: the films would be cut, the scenes stay live');
    return out('A', 'no film variant this browser decodes: the scenes stay live');
  }
  const desert = [
    s.score === null ? 'the GPU benchmark could not time this device' : s.score >= L.desertLive ? `GPU benchmark ${s.score} (the desert needs below ${L.desertLive})` : '',
    s.desertUnstable ? 'a WebGL context was lost here in the desert' : '',
    s.desertSlow ? 'the live desert could not hold 30 fps here' : '',
  ].filter(Boolean);
  if (desert.length) return out('B', desert.join('; '));
  const car = [
    s.score !== null && s.score >= L.carLive ? `GPU benchmark ${s.score} (the car world needs below ${L.carLive})` : '',
    s.carUnstable ? 'a WebGL context was lost here in the car world' : '',
    s.carSlow ? 'the live car world could not hold 30 fps here' : '',
  ].filter(Boolean);
  if (car.length) return out('C', car.join('; '));
  return out('A', `GPU benchmark ${s.score}, no loss or slow world recorded: full real-time`);
}

const within = <T,>(p: Promise<T>, ms: number, fallback: T) => Promise.race([p, new Promise<T>(r => setTimeout(() => r(fallback), ms))]);

/** ARS-179: what this browser can decode must not depend on the network. When a film's list does not arrive (failed, or not within
 *  2.5 s), the shipped films' own two codecs are asked about instead: a slow phone given the films must not be sent to the live worlds
 *  because a download failed. A film that is not there at all (404) still means none. */
async function filmFor(pick: typeof import('@/lib/film/filmPlayer').pickVariant, base: string): Promise<string | null> {
  let lost = false;
  const got = await within<Awaited<ReturnType<typeof pick>> | 'slow'>(pick(base, null, () => { lost = true; }), 2500, 'slow');
  if (got !== 'slow' && !(got === null && lost)) return got?.variant ?? null;
  for (const [variant, codec] of [['hevc-540-g6', 'hvc1.1.6.L93.B0'], ['h264-540-g6', 'avc1.64001f']])
    try { if ((await VideoDecoder.isConfigSupported({ codec, codedWidth: 540, codedHeight: 1080 })).supported) return variant; } catch { /* not this one */ }
  return null;
}

async function signals(): Promise<Signals> {
  const coarse = matchMedia('(pointer: coarse)').matches;
  const nav = navigator as Navigator & { deviceMemory?: number };
  const s: Signals = { coarse, portrait: false, decodes: { desert: null, s04: null }, score: null, memoryGB: nav.deviceMemory ?? null,
    desertUnstable: gfx.desertUnstable(), carUnstable: gfx.carUnstable(), desertSlow: gfx.slowIn('desert'), carSlow: gfx.slowIn('car') };
  if (!coarse) return s;   // desktops: no benchmark, no decoder check (A, as before)
  s.portrait = stageAspect() <= FILM_MAX_ASPECT;
  if (!s.portrait) return s;
  const [film, profile] = await Promise.all([
    import('@/lib/film/filmPlayer').then(async m => typeof VideoDecoder === 'function'
      ? { desert: await filmFor(m.pickVariant, asset('/film/desert')), s04: await filmFor(m.pickVariant, asset('/film/s04')) }
      : { desert: null, s04: null }).catch(() => ({ desert: null, s04: null })),
    within(import('@/lib/perf/deviceProfile').then(m => m.profileDevice()), 3000, null).catch(() => null),
  ]);
  s.decodes = film; s.score = profile?.score ?? null;
  return s;
}

let result: Presentation | null = null, pending: Promise<Presentation> | null = null;
const subs = new Set<() => void>();
const publish = (p: Presentation) => {
  result = p; console.info(`[present] configuration ${p.config}: ${p.why}`);
  if (process.env.NEXT_PUBLIC_PERF) (window as unknown as { __presentation?: Presentation }).__presentation = p;   // diagnostics builds: read by the harness
  subs.forEach(f => f()); return p;
};

/** true when the automatic choice applies: on, no film named in the address bar (a forced configuration is resolved by backend.ts) */
export const adaptive = () => feature('adaptive');
/** the visit's configuration, or null while it is being worked out (a first visit on a phone: the benchmark, at most about 3 s, usually
 *  over long before the Earth is ready) */
export const presentation = () => result;
export function subscribePresentation(f: () => void) { subs.add(f); return () => { subs.delete(f); }; }
/** Work out the configuration once per page (later calls share it). Off (?p8=-adaptive): every chapter live, at once. */
export function settlePresentation(): Promise<Presentation> {
  if (pending) return pending;
  if (typeof window === 'undefined') return Promise.resolve({ config: 'A', desert: 'realtime', city: 'realtime', why: 'server', signals: null });
  pending = adaptive()
    ? signals().then(s => decide(s, presentLimits(), feature('citystill'))).catch(e => ({ config: 'A' as const, desert: 'realtime' as const, city: 'realtime' as const, why: `the signals failed (${String(e)}): live`, signals: null })).then(publish)
    : Promise.resolve(publish({ config: 'A', desert: 'realtime', city: 'realtime', why: 'automatic choice off (?p8=-adaptive): every chapter live unless the address asks', signals: null }));
  return pending;
}
