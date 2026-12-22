/** ARS-120 Phase 1 and ARS-122 Phase 3 switches. Every change can be turned off from the address bar for side-by-side comparison and
 *  rollback, in every build (like ?scheduler=legacy):
 *    ?p1=off                     all Phase 1 changes off (the Phase 0 behaviour)
 *    ?p1=-handoff,-workerbuild   single changes off
 *    ?p3=off, ?p3=-freeze        the same for the Phase 3 draw-call milestone (docs/reports/DRAWCALL_MILESTONE_PLAN_2026-12-11.md)
 *    ?p4=off, ?p4=-lookahead     the same for the ARS-125 loading corrections (docs/audit/2026-12-11-loading)
 *    ?p5=off, ?p5=-desertcull    the same for the ARS-154 visibility corrections (master plan §46)
 *    ?p6=off, ?p6=-recover …     the same for the ARS-161/162 stability and hybrid resource rules (master plan §46.13, §46.14)
 *    ?p7=off, ?p7=-deserthold …  the same for the ARS-167 desert corrections and the desert film (master plan §46.18)
 *    ?p8=off, ?p8=-adaptive …    the same for the ARS-171 presentation choice A/B/C (master plan §47.1)
 *    ?p9=off, ?p9=-cityfilm …    the same for the ARS-173 city scene films, still fallbacks and their gates (master plan §47.6)
 *    ?p10=-touchmap, -soundbed   ARS-184 the finger's scroll lengths (on since ARS-188), ARS-185 the sound's floor (master plan §47.11)
 *    ?p12=-materials             ARS-199 the materials library in the engine (on since ARS-205, owner 2026-12-21; off: the look before)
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
  /** phone tuning (2026-12-22): the first mirror capture (its ~40 render-target programs linked in one go: 1.4-1.6 s on the vivo) waits
   *  until the story has stood still for 1.5 s (carScene), instead of landing mid-scroll in Scene 06-08 */
  mirroridle: true,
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
/** ARS-154 (?p5=off, ?p5=-pvsportrait …): visibility corrections after the 2026-12-15 audit (master plan §46.3, §46.5); turning one off
 *  restores the earlier rule. Pixel checks: the desert rule changes none; the portrait table stays within the 16:9 table's known residue of
 *  isolated far pixels (docs/audit/2026-12-11-scenes/PVS_TABLES.md §4). */
const PHASE5 = {
  /** the desert dive: the horse, the rider and everything they wear are left out of the picture and the sun's shadow while the whole group,
   *  its shadow included, is smaller than one pixel of the canvas (high in the dive on phones; never on a desktop) */
  desertcull: true,
  /** portrait screens use a visibility table made for a portrait camera (public/data/pvs-car-portrait.json): the film keeps its height on
   *  narrower screens, so a 3:4 camera at the same angular resolution sees a slice of the 16:9 view; wider screens keep the 16:9 table.
   *  Phone at Medium, whole car film: 212 → 177 draw calls and 3.8 → 3.2 M triangles per frame against the 16:9 table */
  pvsportrait: true,
};
/** ARS-161/162 (?p6=off, ?p6=-pacedcar …): graphics stability and hybrid-aware resource management (master plan §46.13, §46.14). The last three
 *  act only where Scene 04 is a film (?film=…); turning one off restores the earlier rule. */
const PHASE6 = {
  /** a lost WebGL context rebuilds the 3D page in place once (same language and story position); a second loss in the visit, or the
   *  switch off, gives the still-image page as before (lib/engine/stability.ts) */
  recover: true,
  /** ARS-165 (acceptance blocker 2026-12-15): after a lost WebGL context, or when the browser refuses WebGL after one (Chrome blocks the
   *  site for up to two minutes after a GPU-process exit; also a page opened without WebGL), the story goes on at once without WebGL, in
   *  place: the same text and position, Scene 01's stills under it, Scene 04 as its film (or its picture sequence). Nothing waits for
   *  WebGL and no 3D is built again in the visit. Off: the ARS-161 rule (wait for WebGL, up to 150 s behind "Preparing the scene", then
   *  rebuild the 3D page once; a page opened without WebGL gets the still-image page) */
  glfree: true,
  /** Scene 04 as film: the live car world Scene 05 needs is prepared during Scene 04 in small steps, only while the reader pauses (or once
   *  the reader is near Scene 05), never while the film is being scrolled; before: all at once from the middle of Scene 04 */
  pacedcar: true,
  /** Scene 04 as film: the story holds at Scene 05's start, like the other scene gates (same message, same time limit), until the live car
   *  world can draw; before: the film's last frame stood in until it could */
  livegate: true,
  /** Scene 04 as film: the film's decoded frames are released once the reader is two scenes past it (its files stay; coming back
   *  decodes again) */
  filmtrim: true,
};
/** ARS-167 (?p7=off, ?p7=-deserthold …): the desert (Scenes 02-03) after its own audit (master plan §46.18). Each item keeps the picture;
 *  turning one off restores the earlier rule. */
const PHASE7 = {
  /** ARS-170 (diagnostics builds only, off by default: ?p7=+desertstep): the desert's preparation one stage at a time, 1.5 s apart, each
   *  stage named in the graphics record, so a GPU fault can be laid against a single stage */
  desertstep: false,
  /** the walk's animation channels that never change (1,306 of 1,699: bones the walk does not move) are set once when the model loads and
   *  no longer evaluated every frame; the 393 that move play as before, so every pose is the same */
  deserthold: true,
  /** ARS-169: once WebGL is gone for the visit (lost, or refused by the browser after a loss), the desert and Scene 04 continue as their
   *  films even when the address bar asked for none, wherever the film's files exist and the browser decodes them; otherwise the still
   *  pictures and Scene 04's picture sequence, as before. In the second or so after a loss (the films come back once the GPU process
   *  has restarted) the still pictures show the reader's own scene, and a film made mid-chapter starts at the reader's frame. */
  filmrecover: true,
};
/** ARS-171 (?p8=off, ?p8=-adaptive …): the visit's presentation configuration (master plan §47.1). Off restores the ARS-169 default. */
const PHASE8 = {
  /** with no ?film= in the address, phones get configuration A, B or C from their measured capability, stability and video decoding
   *  (lib/engine/presentation.ts); off: every chapter live unless the address asks for a film. Desktops are A either way. */
  // ARS-173 (owner 2026-12-16: "keep the automatic hybrid selection disabled on the published site until the complete journey is supported
  // and approved"): on only in a build made for it (NEXT_PUBLIC_ARSANN_FILMS=1: scripts/perf/build.sh with FILMS=1, which also refuses to
  // build if a film is missing or corrupt). The published workflow does not set it: production stays every chapter live. ?p8=+adaptive
  // turns it on in any build for review.
  adaptive: process.env.NEXT_PUBLIC_ARSANN_FILMS === '1',
  /** a live desert or car world that cannot hold 30 fps at its lowest pixel ratio on a phone is recorded on this device for 14 days
   *  (lib/engine/adaptiveDpr.ts), so the next visit shows that world as film; off: nothing is recorded (earlier records are ignored) */
  slowrecord: true,
};
/** ARS-173 (?p9=off, ?p9=-cityfilm …): the city as films scene by scene, the still fallbacks, their gates (master plan §47.6) */
const PHASE9 = {
  /** with the films alone (B, C), each city scene plays its own film (lib/film/cityChain.ts) and a scene without one shows its own stills;
   *  off: ARS-171 (Scene 04's last frame stays under Scenes 05-16) */
  cityfilm: true,
  /** a world that must not be drawn live here and has no film here (a wide screen or no decoder, after a recorded loss or slow world)
   *  shows its scenes' still pictures; Scene 14 has its own stills once WebGL is gone; off: ARS-171 (such a world stays live) */
  citystill: true,
  /** the scroll gate holds the reader at a city scene's start until that scene's own picture is ready (GATE_TIMEOUT_MS at most) */
  citygate: true,
};
/** ARS-184/185 (?p10=-touchmap, ?p10=-soundbed): the reader's comfort on phones (master plan §47.11) */
const PHASE10 = {
  /** touch screens: each scene has its own scroll length for a finger (lib/story/scenes.ts `touch`), shorter where the camera travels far
   *  with little to read; the scenes' own timelines (camera, text, frames) are unchanged. On since ARS-188 (owner 2026-12-17); off: every
   *  scene keeps 0.55 of its desktop length (COMPACT), the mapping before. A mouse or trackpad is never affected */
  touchmap: true,
  /** the sound keeps its floor when the reader stops: the garage keeps more of the city's hum, and the car's own sound settles over about a
   *  second instead of stopping at once; off: the ARS-074 mix (the garage at a quarter of the city bed, the car's sound gone in ~0.4 s) */
  soundbed: true,
};
/** ARS-189.. (?p11=+headfix, +spikefix, +desertfix): visual corrections, each approved by the owner before it is on (the fourth, the logo's
 *  shape on narrow phones, is now part of the ARS-193 header in site.css); each is its own commit and flag (master plan §47.12) */
const PHASE11 = {
  /** short phone screens (at most 640 px wide and high): the Scene 03 headline is smaller and lower, clear of the man and the horse */
  headfix: true,
  /** Scene 09, car frame 1295 (scene frame 95): for that one frame the car stands 1 m above the road and the camera tips about 5 degrees
   *  after it; on: both are halfway between the frames either side (the exported file untouched). The film needs that frame recorded again */
  spikefix: true,
  /** the desert from the air: the flat horizon plane under the dunes won the depth test against them in places (a flat patch with no
   *  shadows, film frames 191-192); on: the plane is pushed back in depth only (nothing moves). The desert film needs recording again */
  desertfix: true,
};
/** ARS-199 (?p12=-materials to switch off): the materials library (~/ARSANN/materials through scripts/materials/encode.mjs, lib/materials)
 *  in the engine. ARS-205, owner 2026-12-21: "turn on the materials look in all scenes by default". Without public/materials (a build
 *  made without running the encoder) the engine keeps the look before, silently (carLook.ts) */
const PHASE12 = {
  materials: true,
  /** owner, 2026-12-21: Scene 01's sun as a real sun (disc, glare, spikes, ghosts) where the globe's light comes from; off: the warm glow */
  realsun: true,
  /** owner, 2026-12-21: the landing starts high over the horse (ARS-211), 40 vh; off: the 12 km dive over bare sand, 80 vh */
  shortdive: true,
  /** owner, 2026-12-21: "every scene should end with 3 scrolls" (ARS-214): a scene's length is at most THREE_SCROLLS (lib/story/scenes.ts);
   *  the horse scene first, 280 -> 150 vh. Off: the lengths before */
  threescrolls: true,
  /** owner, 2026-12-21 (master plan §50.6): the stand-in town loaded by area along the film (lib/scene04/townStream.ts); off: built whole */
  townstream: true,
  /** owner, 2026-12-21 (master plan §50: "make them yourself"): real kit buildings in place of the stand-in houses along the route
   *  (lib/scene04/townKit.ts); off: the stand-ins as before */
  townkit: true,
  // phone tuning (2026-12-22, measurement switch): the library's maps on the kit's buildings (?p12=-kitlook: their plain colours only)
  kitlook: true,
};
const GROUPS = { p1: Object.keys(DEFAULTS), p3: Object.keys(PHASE3), p4: Object.keys(PHASE4), p5: Object.keys(PHASE5), p6: Object.keys(PHASE6), p7: Object.keys(PHASE7), p8: Object.keys(PHASE8), p9: Object.keys(PHASE9), p10: Object.keys(PHASE10), p11: Object.keys(PHASE11), p12: Object.keys(PHASE12) } as const;
export type Feature = keyof typeof DEFAULTS | keyof typeof PHASE3 | keyof typeof PHASE4 | keyof typeof PHASE5 | keyof typeof PHASE6 | keyof typeof PHASE7 | keyof typeof PHASE8 | keyof typeof PHASE9 | keyof typeof PHASE10 | keyof typeof PHASE11 | keyof typeof PHASE12;

let parsed: Record<Feature, boolean> | null = null;
const asked = new Set<Feature>();
function read(): Record<Feature, boolean> {
  if (parsed) return parsed;
  const out: Record<Feature, boolean> = { ...DEFAULTS, ...PHASE3, ...PHASE4, ...PHASE5, ...PHASE6, ...PHASE7, ...PHASE8, ...PHASE9, ...PHASE10, ...PHASE11, ...PHASE12 };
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
