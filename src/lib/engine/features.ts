/** ARS-120 Phase 1 switches. Every Phase 1 change can be turned off from the address bar for side-by-side comparison and rollback, in every
 *  build (like ?scheduler=legacy):
 *    ?p1=off                     all Phase 1 changes off (the Phase 0 behaviour)
 *    ?p1=-handoff,-workerbuild   single changes off
 *  Defaults are the values below. Items 1 (one shader program per task) and 2 (car preparation paused at the Earth) were removed after
 *  the vivo runs; a diagnostics build with ?perf=noparallelext (lib/perf/flags.ts) still compiles shaders on a Mac the way that phone does. */
const DEFAULTS = {
  /** the desert holds its last frame while the car fades in over it (item 3) */
  handoff: true,
  /** the car's merged batches are made in the decode worker (item 4) */
  workerbuild: true,
  /** precomputed visibility along the car film (item 5; table: public/data/pvs-car.json, a derived file, see docs/audit/2026-12-10-phase1/DERIVATIVES.md) */
  pvs: true,
};
export type Feature = keyof typeof DEFAULTS;

let parsed: Record<Feature, boolean> | null = null;
function read(): Record<Feature, boolean> {
  if (parsed) return parsed;
  const out = { ...DEFAULTS };
  if (typeof window !== 'undefined') {
    const raw = new URLSearchParams(window.location.search).get('p1') ?? '';
    // a '+' typed in the address bar arrives as a space (form encoding), so ' pvs' means '+pvs'
    for (const part of raw.split(',').map(s => s.replace(/^ +(?=[a-z])/i, '+').trim().toLowerCase()).filter(Boolean)) {
      if (part === 'off') (Object.keys(out) as Feature[]).forEach(k => { out[k] = false; });
      else if (part[0] === '-' || part[0] === '+') { const k = part.slice(1) as Feature; if (k in out) out[k] = part[0] === '+'; }
    }
  }
  parsed = out;
  return out;
}

export const feature = (k: Feature) => read()[k];
export const features = () => ({ ...read() });
