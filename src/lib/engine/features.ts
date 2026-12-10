/** ARS-120 Phase 1 switches. Every Phase 1 change can be turned off from the address bar for side-by-side comparison and rollback, in every
 *  build (like ?scheduler=legacy):
 *    ?p1=off                     all Phase 1 changes off (the Phase 0 behaviour)
 *    ?p1=-handoff,-earthgate     single changes off
 *    ?p1=+pvs                    an experiment on (pvs and earthgate are off by default)
 *  Defaults are the values below. Item 1 (one shader program per task) was removed after the vivo runs; a diagnostics build with
 *  ?perf=noparallelext (lib/perf/flags.ts) still lets a Mac compile shaders the way that phone does. */
const DEFAULTS = {
  /** experiment: the car's preparation pauses while the Earth is on screen (item 2). Off: it holds the whole build, not only GPU work, so when
   *  the scroll gate (ARS-116) parks the story at the end of the Earth waiting for the desert, the car waits too, until the reader scrolls
   *  again (vivo pass reverse: car ready at 97 s instead of 13 s). No Earth gain was measured on the vivo. ?p1=+earthgate */
  earthgate: false,
  /** the desert holds its last frame while the car fades in over it (item 3) */
  handoff: true,
  /** the car's merged batches are made in the decode worker (item 4) */
  workerbuild: true,
  /** experiment: precomputed visibility along the car film (item 5, needs owner approval before production use) */
  pvs: false,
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
