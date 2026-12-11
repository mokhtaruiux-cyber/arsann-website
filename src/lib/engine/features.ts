/** ARS-120 Phase 1 and ARS-122 Phase 3 switches. Every change can be turned off from the address bar for side-by-side comparison and
 *  rollback, in every build (like ?scheduler=legacy):
 *    ?p1=off                     all Phase 1 changes off (the Phase 0 behaviour)
 *    ?p1=-handoff,-workerbuild   single changes off
 *    ?p3=off, ?p3=-freeze        the same for the Phase 3 draw-call milestone (docs/reports/DRAWCALL_MILESTONE_PLAN_2026-12-11.md)
 *    ?p4=off, ?p4=-lookahead     the same for the ARS-125 loading corrections (docs/audit/2026-12-11-loading)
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
  /** W1: the street's pieces (which cast no shadow) sit in one group that the sun's shadow pass skips instead of visiting each of them */
  shadowwalk: true,
  /** W5: the street's pieces sit in 250 m cells; a cell outside the camera's view is skipped whole instead of testing each piece.
   *  Off (?p3=+cellcull: on): the cell groups themselves cost scene-walk time in every car chapter, culling on or off (Mac, mean of 800 frames:
   *  overview 0.289 -> 0.355 ms, hardware 0.141 -> 0.198 ms); the vivo gains seen in two chapters came from single outlier legs. */
  cellcull: false,
  /** W7: the Kingdom Centre's reflective materials use the scene's prefiltered sky instead of having three convert sky.webp a second time
   *  inside the car's first shader compile (a 0.84 s wait on the vivo) */
  ktenv: true,
  /** W7: the car's shadow-pass programs compile with the rest of its shaders instead of linking in the first car frame (the hand-off) */
  shadowdepth: true,
  /** W7: the desert's pre-warm compiles and uses the programs its first frames need (shadow type, transmission pass, meshes out of view) */
  desertwarm: true,
  /** W7: the car's warm-up also uses each material's render-target program (and the sky's) before the mirror captures, instead of the
   *  first capture face waiting for all of them after the car is on screen.
   *  Off (?p3=+rtwarm: on): on the vivo (no parallel compile) it uses each of those programs in the step that links it, before the car's
   *  "compile cube" step has linked them in the background, so every link is waited out in full: waiting at first use 0.9-1.2 s -> 2.3 s,
   *  worst frame 0.73-1.05 s -> 1.8-1.9 s (ABBA, hand-off dwell). The Mac gain (28 programs no longer first used inside a capture) did not
   *  carry over. What remains without it is the sky's program, which no compile covers (0.45-0.48 s inside the first capture face). */
  rtwarm: false,
  /** W6: each gold light trail of the city overview is one draw instead of one per strand (5-10) */
  trailmerge: true,
  /** W2: the street's instanced pieces, cut into cells, are drawn as one instanced draw per geometry and material (the visible cells' instances) */
  instmerge: true,
  /** W5: the visibility table keeps the list of pieces to leave out while the film stays within the same table samples */
  pvsmemo: true,
  /** W3a: the street's vertex-coloured palette is one material per group, each part bringing its roughness and metalness on its vertices
   *  (an index into a table of the exact values its own material had); the distance-limited street materials (walls, roofs, tanks, dark
   *  windows, leaves...) join a second static palette, batched per distance class and still culled by distance. Needs the merged
   *  visibility table (both variants' ids, pvs.ts `versions`). Phone presets only: it moves which of two coplanar faces wins on some
   *  window frames (0.1-0.4 % of a frame's pixels), so desktop Ultra keeps one material per step unless ?p3=+onepalette asks for it. */
  onepalette: true,
  /** W9 (?p3=-audiogate: off): the sound loops set their volumes and filter frequencies only while the audio context runs. Until the
   *  visitor's first tap the context is suspended, its clock stays at 0 and Chrome keeps every queued setTargetAtTime event: the ~15 calls
   *  made per frame then cost more and more (vivo, 16 parameters: 0.08 ms per frame at first, 2.0 ms after 1,000 frames, 8.4 ms after 3,000).
   *  Nothing is heard while suspended, and the first running frame sets every target from that moment, as before. */
  audiogate: true,
};
/** ARS-125 (?p4=off, ?p4=-lookahead …): loading and readiness corrections after the vivo V30 Lite report (docs/audit/2026-12-11-loading). */
const PHASE4 = {
  /** the scroll gate's wait is a state: its message no longer goes off after every swipe at a scene that is not ready, and its timeout
   *  counts the time actually waited there (off: the previous rule, which read the scroll position every frame) */
  gatewait: true,
  /** network-only look-ahead: once the loader has closed, the next scenes' files download in story order, one at a time, into the
   *  browser's caches (the desert's model, then the car world's first-view files, the later scenes, the car's last stages). Nothing is
   *  decoded, built or drawn early: each scene still prepares when its own rules say so, from files that are already here */
  lookahead: true,
  /** the car's visibility table applies as soon as every stage is built (the full piece list exists then), not after the mirror captures:
   *  a first visit no longer draws the whole city through the warm-up and the captures, which never use the table anyway */
  pvsearly: true,
};
const GROUPS = { p1: Object.keys(DEFAULTS), p3: Object.keys(PHASE3), p4: Object.keys(PHASE4) } as const;
export type Feature = keyof typeof DEFAULTS | keyof typeof PHASE3 | keyof typeof PHASE4;

let parsed: Record<Feature, boolean> | null = null;
const asked = new Set<Feature>();
function read(): Record<Feature, boolean> {
  if (parsed) return parsed;
  const out: Record<Feature, boolean> = { ...DEFAULTS, ...PHASE3, ...PHASE4 };
  if (typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search);
    for (const [name, keys] of Object.entries(GROUPS) as [keyof typeof GROUPS, readonly string[]][]) {
      const raw = params.get(name) ?? '';
      // a '+' typed in the address bar arrives as a space (form encoding), so ' pvs' means '+pvs'
      for (const part of raw.split(',').map(s => s.replace(/^ +(?=[a-z])/i, '+').trim().toLowerCase()).filter(Boolean)) {
        if (part === 'off') (keys as Feature[]).forEach(k => { out[k] = false; });
        else if (part[0] === '-' || part[0] === '+') { const k = part.slice(1) as Feature; if (keys.includes(k)) { out[k] = part[0] === '+'; asked.add(k); } }
      }
    }
  }
  parsed = out;
  return out;
}

export const feature = (k: Feature) => read()[k];
/** true when the address bar named this switch (+name or -name), not just left it at its default */
export const featureAsked = (k: Feature) => { read(); return asked.has(k); };
export const features = () => ({ ...read() });
