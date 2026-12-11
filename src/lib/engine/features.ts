/** ARS-120 Phase 1 and ARS-122 Phase 3 switches. Every change can be turned off from the address bar for side-by-side comparison and
 *  rollback, in every build (like ?scheduler=legacy):
 *    ?p1=off                     all Phase 1 changes off (the Phase 0 behaviour)
 *    ?p1=-handoff,-workerbuild   single changes off
 *    ?p3=off, ?p3=-freeze        the same for the Phase 3 draw-call milestone (docs/reports/DRAWCALL_MILESTONE_PLAN_2026-12-11.md)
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
const PHASE3 = {
  /** W5: the car world's static pieces keep the matrix they were placed with; the page no longer rebuilds 2,500 matrices every frame */
  freeze: true,
  /** W1: the sun's shadow map is drawn again only when something that casts a shadow (or the sun) moved, appeared or disappeared */
  shadowidle: true,
  /** W5: the visibility table keeps the list of pieces to leave out while the film stays within the same table samples */
  pvsmemo: true,
};
const GROUPS = { p1: Object.keys(DEFAULTS), p3: Object.keys(PHASE3) } as const;
export type Feature = keyof typeof DEFAULTS | keyof typeof PHASE3;

let parsed: Record<Feature, boolean> | null = null;
function read(): Record<Feature, boolean> {
  if (parsed) return parsed;
  const out: Record<Feature, boolean> = { ...DEFAULTS, ...PHASE3 };
  if (typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search);
    for (const [name, keys] of Object.entries(GROUPS) as [keyof typeof GROUPS, readonly string[]][]) {
      const raw = params.get(name) ?? '';
      // a '+' typed in the address bar arrives as a space (form encoding), so ' pvs' means '+pvs'
      for (const part of raw.split(',').map(s => s.replace(/^ +(?=[a-z])/i, '+').trim().toLowerCase()).filter(Boolean)) {
        if (part === 'off') (keys as Feature[]).forEach(k => { out[k] = false; });
        else if (part[0] === '-' || part[0] === '+') { const k = part.slice(1) as Feature; if (keys.includes(k)) out[k] = part[0] === '+'; }
      }
    }
  }
  parsed = out;
  return out;
}

export const feature = (k: Feature) => read()[k];
export const features = () => ({ ...read() });
