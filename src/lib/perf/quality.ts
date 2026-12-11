import { perf } from '@/lib/perf/flags';

/** ARS-121 Phase 2: one owner of 3D quality (master plan §30, plan report §3.2).
 *
 *  ?quality=auto     the default (Phase 2 candidate): desktops keep today's rules with no benchmark; phones and tablets are profiled
 *                    (lib/perf/deviceProfile.ts) and only measurably weak ones (vivo V23e class) move to Medium, very weak ones to Low
 *  ?quality=legacy   today's per-scene rules everywhere, unchanged
 *  ?quality=ultra|high|medium|low   one preset, forced
 *  ?qaa=1|0|fxaa     anti-aliasing of the car and desert on top of any preset: MSAA, none, or FXAA after the frame (lib/engine/fxaa.ts)
 *  ?qfps=60|30       frame-rate target on top of any preset (60 = no lock; the 30 fps lock is kept for later, off in every preset)
 *
 *  It works in every build, like ?p1=. A preset only sets how many pixels each 3D canvas draws, whether it uses MSAA, and the frame-rate
 *  target. Geometry, textures, shaders, camera, timing, copy and the HTML text are the same at every preset; the HTML is never scaled.
 *  `dpr` is 3D pixels per CSS pixel; it never exceeds the screen's devicePixelRatio. `floor` is the lowest dpr the phone pixel-ratio
 *  controller (lib/engine/adaptiveDpr.ts) may step down to when a scene cannot hold its target. */
export type Tier = 'ultra' | 'high' | 'medium' | 'low';
export type Mode = 'legacy' | Tier;
export type RendererQuality = { dpr: number; msaa: boolean; fxaa: boolean; floor: number };
export type Quality = {
  mode: Mode;
  /** where the mode came from */
  source: 'default' | 'url' | 'profile';
  /** false only while ?quality=auto waits for the device profile (the values are legacy until then) */
  settled: boolean;
  /** frame-rate target: 30 draws every second vsync on a 60 Hz screen (lib/engine/scheduler.ts) */
  fps: 60 | 30;
  car: RendererQuality & { shadow: number };
  desert: RendererQuality & { shadow: number };
  /** the Earth canvas (R3F): upper bound of its pixel ratio, and the samples of its HDR composer target */
  earth: { dprMax: number; samples: number };
};

const PRESETS: Record<Tier, Omit<Quality, 'mode' | 'source' | 'settled'>> = {
  // Ultra = today's desktop values exactly (golden frames on the Mac must not change)
  ultra:  { fps: 60, car: { dpr: 1.5,  msaa: true,  fxaa: false, floor: 1,    shadow: 1024 }, desert: { dpr: 1.5,  msaa: true,  fxaa: false, floor: 1,    shadow: 3072 }, earth: { dprMax: 2,    samples: 2 } },
  // High = today's phone values (iPhone 13+, recent flagships); every phone today gets the Earth's low texture tier: 1.5, no MSAA
  high:   { fps: 60, car: { dpr: 1.6,  msaa: true,  fxaa: false, floor: 1,    shadow: 1024 }, desert: { dpr: 1.5,  msaa: true,  fxaa: false, floor: 1,    shadow: 2048 }, earth: { dprMax: 1.5,  samples: 0 } },
  // Medium: the provisional default for vivo-class phones (owner, 2026-12-11). Set per renderer from the vivo runs (Phase 2 report §5):
  //  - car world: FXAA instead of MSAA (faster there, edges still smoothed); the desert keeps MSAA (it costs the desert nothing measurable);
  //    the Earth keeps today's phone values;
  //  - car and desert hold one pixel ratio for the whole sequence (dpr = floor): on the vivo every preset settled at its floor anyway, after
  //    visible steps down in the middle of the hand-off and the drive. Only weak profiled phones get Medium, so nothing sharper is lost.
  medium: { fps: 60, car: { dpr: 0.85, msaa: false, fxaa: true,  floor: 0.85, shadow: 1024 }, desert: { dpr: 0.85, msaa: true,  fxaa: false, floor: 0.85, shadow: 2048 }, earth: { dprMax: 1.5,  samples: 0 } },
  // Low: the alternative performance tier. FXAA (measured free at Low on the vivo) instead of no anti-aliasing; fixed pixel ratio 0.75.
  // The 30 fps lock is off (it halved the Earth and desert on the vivo); ?qfps=30 keeps it testable
  low:    { fps: 60, car: { dpr: 0.75, msaa: false, fxaa: true,  floor: 0.75, shadow: 1024 }, desert: { dpr: 0.75, msaa: false, fxaa: true,  floor: 0.75, shadow: 2048 }, earth: { dprMax: 1.25, samples: 0 } },
};

export const coarse = () => typeof window !== 'undefined' && matchMedia('(pointer: coarse)').matches;
const phoneSized = () => coarse() && Math.min(screen.width, screen.height) < 900;

/** Today's rules (before Phase 2), computed exactly as the scenes did. `earthLow` is the Earth's texture tier (lib/recon/config.ts pickTier). */
function legacy(): Omit<Quality, 'mode' | 'source' | 'settled'> {
  const aa = perf.on('aa');
  return {
    fps: 60,
    car: { dpr: phoneSized() ? 1.6 : 1.5, msaa: aa, fxaa: false, floor: 1, shadow: 1024 },
    desert: { dpr: 1.5, msaa: aa, fxaa: false, floor: 1, shadow: coarse() ? 2048 : 3072 },
    earth: { dprMax: NaN, samples: NaN },   // NaN: the Earth keeps its own tier rule (dpr 1.5 / 2, samples 0 / 2)
  };
}

let chosen: Quality | null = null;
let profileTier: Mode | null = null;

/** localStorage key of the device profile (lib/perf/deviceProfile.ts writes it; read here synchronously so a repeat visit is settled at once) */
export const PROFILE_KEY = 'arsann.profile.v2';   // v2: the auto policy changed (19019ae); v1 picks are not reused
function cachedTier(): Mode | null {
  try {
    if (new URLSearchParams(window.location.search).get('profile') === 'fresh') return null;
    const c = JSON.parse(localStorage.getItem(PROFILE_KEY) ?? 'null') as { tier?: string; screen?: string; at?: string } | null;
    if (c?.at && Date.now() - Date.parse(c.at) >= 7 * 864e5) return null;   // stale: the profile is measured again
    const screenStr = `${screen.width}x${screen.height}@${window.devicePixelRatio || 1}`;
    return c && c.screen === screenStr && c.tier && (c.tier in PRESETS || c.tier === 'legacy') ? c.tier as Mode : null;
  } catch { return null; }
}

/** The device profile reports its pick here. Renderers that already read `quality()` keep what they got: quality never changes where the
 *  reader can see it, so a later pick only applies to renderers made after it. */
export function setProfileTier(t: Mode) { profileTier = t; }

export function requestedMode(): string {
  if (typeof window === 'undefined') return 'legacy';
  return (new URLSearchParams(window.location.search).get('quality') ?? 'auto').toLowerCase();
}

export function quality(): Quality {
  if (chosen) return chosen;
  if (typeof window === 'undefined') return { mode: 'legacy', source: 'default', settled: false, ...legacy() };
  const req = requestedMode();
  let mode: Mode = 'legacy', source: Quality['source'] = 'default';
  if (req in PRESETS) { mode = req as Tier; source = 'url'; }
  else if (req === 'auto' && !coarse()) source = 'profile';   // desktops and laptops: today's rules (= Ultra), no benchmark
  else if (req === 'auto') { profileTier ??= cachedTier(); if (profileTier) { mode = profileTier; source = 'profile'; } }
  const base = mode === 'legacy' ? legacy() : PRESETS[mode];
  const cap = (q: RendererQuality) => ({ ...q, dpr: Math.min(window.devicePixelRatio || 1, q.dpr), floor: Math.min(window.devicePixelRatio || 1, q.floor) });
  const settled = !(req === 'auto' && coarse() && !profileTier);
  const q: Quality = { mode, source, settled, fps: base.fps, car: { ...base.car, ...cap(base.car) }, desert: { ...base.desert, ...cap(base.desert) }, earth: base.earth };
  const qaa = new URLSearchParams(window.location.search).get('qaa');
  if (mode !== 'legacy' && (qaa === '1' || qaa === '0' || qaa === 'fxaa')) for (const r of [q.car, q.desert]) { r.msaa = qaa === '1'; r.fxaa = qaa === 'fxaa'; }
  const qfps = new URLSearchParams(window.location.search).get('qfps');
  if (mode !== 'legacy' && (qfps === '60' || qfps === '30')) q.fps = qfps === '60' ? 60 : 30;
  // diagnostics switches (?perf=noaa) still win, so Phase 0's isolation runs keep working on top of a preset
  if (perf.off('aa')) { for (const r of [q.car, q.desert]) { r.msaa = false; r.fxaa = false; } if (mode !== 'legacy') q.earth.samples = 0; }
  // ?quality=auto before the profile has answered: legacy now, the profile's tier once it reports (never cached half-way)
  if (settled) chosen = q;
  return q;
}

/** True when the 3D canvases draw at desktop Ultra values: ?quality=ultra, or today's rules on a desktop or laptop. Changes that alter
 *  pixels, however slightly, stay off here (ARS-122: desktop Ultra frames stay identical). */
export function desktopUltra(): boolean {
  const q = quality();
  return q.mode === 'ultra' || (q.mode === 'legacy' && !coarse());
}

/** For result files and the diagnostics panel. */
export function qualitySummary() {
  const q = quality();
  return { mode: q.mode, source: q.source, settled: q.settled, fps: q.fps, car: `${q.car.dpr}${q.car.msaa ? ' msaa' : q.car.fxaa ? ' fxaa' : ''}`, desert: `${q.desert.dpr}${q.desert.msaa ? ' msaa' : q.desert.fxaa ? ' fxaa' : ''}`, earth: Number.isNaN(q.earth.dprMax) ? 'tier rule' : `${q.earth.dprMax} s${q.earth.samples}` };
}
