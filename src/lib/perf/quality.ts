import { perf } from '@/lib/perf/flags';

/** ARS-121 Phase 2: one owner of 3D quality (master plan §30, plan report §3.2).
 *
 *  ?quality=legacy   today's per-scene rules, unchanged (the default until the owner approves the presets)
 *  ?quality=ultra|high|medium|low   one preset for every renderer
 *  ?quality=auto     the preset the device profile picks (lib/perf/deviceProfile.ts)
 *  ?qaa=1|0          MSAA on / off for the car and desert on top of any preset (for side-by-side reviews and timing)
 *  ?qfps=60|30       frame-rate target on top of any preset (60 = no lock)
 *
 *  It works in every build, like ?p1=. A preset only sets how many pixels each 3D canvas draws, whether it uses MSAA, and the frame-rate
 *  target. Geometry, textures, shaders, camera, timing, copy and the HTML text are the same at every preset; the HTML is never scaled.
 *  `dpr` is 3D pixels per CSS pixel; it never exceeds the screen's devicePixelRatio. `floor` is the lowest dpr the phone pixel-ratio
 *  controller (lib/engine/adaptiveDpr.ts) may step down to when a scene cannot hold its target. */
export type Tier = 'ultra' | 'high' | 'medium' | 'low';
export type Mode = 'legacy' | Tier;
export type RendererQuality = { dpr: number; msaa: boolean; floor: number };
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
  ultra:  { fps: 60, car: { dpr: 1.5,  msaa: true,  floor: 1,    shadow: 1024 }, desert: { dpr: 1.5,  msaa: true,  floor: 1,    shadow: 3072 }, earth: { dprMax: 2,    samples: 2 } },
  // High = today's phone values (iPhone 13+, recent flagships); every phone today gets the Earth's low texture tier: 1.5, no MSAA
  high:   { fps: 60, car: { dpr: 1.6,  msaa: true,  floor: 1,    shadow: 1024 }, desert: { dpr: 1.5,  msaa: true,  floor: 1,    shadow: 2048 }, earth: { dprMax: 1.5,  samples: 0 } },
  medium: { fps: 60, car: { dpr: 1.25, msaa: true,  floor: 0.85, shadow: 1024 }, desert: { dpr: 1.25, msaa: true,  floor: 0.85, shadow: 2048 }, earth: { dprMax: 1.5,  samples: 0 } },
  // Low (vivo V23e class): owner decisions 1 (no MSAA) and 2 (locked 30 fps, pixel ratio about 1.0) of the Phase 0 report §9
  low:    { fps: 30, car: { dpr: 1,    msaa: false, floor: 0.75, shadow: 1024 }, desert: { dpr: 1,    msaa: false, floor: 0.75, shadow: 2048 }, earth: { dprMax: 1.25, samples: 0 } },
};

const coarse = () => typeof window !== 'undefined' && matchMedia('(pointer: coarse)').matches;
const phoneSized = () => coarse() && Math.min(screen.width, screen.height) < 900;

/** Today's rules (before Phase 2), computed exactly as the scenes did. `earthLow` is the Earth's texture tier (lib/recon/config.ts pickTier). */
function legacy(): Omit<Quality, 'mode' | 'source' | 'settled'> {
  const aa = perf.on('aa');
  return {
    fps: 60,
    car: { dpr: phoneSized() ? 1.6 : 1.5, msaa: aa, floor: 1, shadow: 1024 },
    desert: { dpr: 1.5, msaa: aa, floor: 1, shadow: coarse() ? 2048 : 3072 },
    earth: { dprMax: NaN, samples: NaN },   // NaN: the Earth keeps its own tier rule (dpr 1.5 / 2, samples 0 / 2)
  };
}

let chosen: Quality | null = null;
let profileTier: Tier | null = null;

/** localStorage key of the device profile (lib/perf/deviceProfile.ts writes it; read here synchronously so a repeat visit is settled at once) */
export const PROFILE_KEY = 'arsann.profile.v1';
function cachedTier(): Tier | null {
  try {
    if (new URLSearchParams(window.location.search).get('profile') === 'fresh') return null;
    const c = JSON.parse(localStorage.getItem(PROFILE_KEY) ?? 'null') as { tier?: string; screen?: string; at?: string } | null;
    if (c?.at && Date.now() - Date.parse(c.at) >= 7 * 864e5) return null;   // stale: the profile is measured again
    const screenStr = `${screen.width}x${screen.height}@${window.devicePixelRatio || 1}`;
    return c && c.screen === screenStr && c.tier && c.tier in PRESETS ? c.tier as Tier : null;
  } catch { return null; }
}

/** The device profile reports its pick here. Renderers that already read `quality()` keep what they got: quality never changes where the
 *  reader can see it, so a later pick only applies to renderers made after it. */
export function setProfileTier(t: Tier) { profileTier = t; }

export function requestedMode(): string {
  if (typeof window === 'undefined') return 'legacy';
  return (new URLSearchParams(window.location.search).get('quality') ?? 'legacy').toLowerCase();
}

export function quality(): Quality {
  if (chosen) return chosen;
  if (typeof window === 'undefined') return { mode: 'legacy', source: 'default', settled: false, ...legacy() };
  const req = requestedMode();
  let mode: Mode = 'legacy', source: Quality['source'] = 'default';
  if (req in PRESETS) { mode = req as Tier; source = 'url'; }
  else if (req === 'auto') { profileTier ??= cachedTier(); if (profileTier) { mode = profileTier; source = 'profile'; } }
  const base = mode === 'legacy' ? legacy() : PRESETS[mode];
  const cap = (q: RendererQuality) => ({ ...q, dpr: Math.min(window.devicePixelRatio || 1, q.dpr), floor: Math.min(window.devicePixelRatio || 1, q.floor) });
  const settled = !(req === 'auto' && !profileTier);
  const q: Quality = { mode, source, settled, fps: base.fps, car: { ...base.car, ...cap(base.car) }, desert: { ...base.desert, ...cap(base.desert) }, earth: base.earth };
  const qaa = new URLSearchParams(window.location.search).get('qaa');
  if (mode !== 'legacy' && (qaa === '1' || qaa === '0')) { q.car.msaa = qaa === '1'; q.desert.msaa = qaa === '1'; }
  const qfps = new URLSearchParams(window.location.search).get('qfps');
  if (mode !== 'legacy' && (qfps === '60' || qfps === '30')) q.fps = qfps === '60' ? 60 : 30;
  // diagnostics switches (?perf=noaa) still win, so Phase 0's isolation runs keep working on top of a preset
  if (perf.off('aa')) { q.car.msaa = false; q.desert.msaa = false; if (mode !== 'legacy') q.earth.samples = 0; }
  // ?quality=auto before the profile has answered: legacy now, the profile's tier once it reports (never cached half-way)
  if (settled) chosen = q;
  return q;
}

/** For result files and the diagnostics panel. */
export function qualitySummary() {
  const q = quality();
  return { mode: q.mode, source: q.source, settled: q.settled, fps: q.fps, car: `${q.car.dpr}${q.car.msaa ? ' msaa' : ''}`, desert: `${q.desert.dpr}${q.desert.msaa ? ' msaa' : ''}`, earth: Number.isNaN(q.earth.dprMax) ? 'tier rule' : `${q.earth.dprMax} s${q.earth.samples}` };
}
