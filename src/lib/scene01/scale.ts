/** Scene 14 "Across the Kingdom" (ARS-145, owner 2026-12-14): our Scene 01 Earth again, over the Kingdom at night, with counters.
 *  Nothing new is loaded: the Earth canvas has stayed mounted (paused) since the dive, so it only has to draw again. The car's last
 *  frame (Scene 13, the garage at street level) goes dark, the car hides, and the Earth comes up out of the dark with a slow pull-back.
 *  Everything here is a function of Scene 14's progress; with Scene 14 at 0 the Earth reads Scene 01's progress exactly as before. */
import { scene01Progress, storyProgress } from './progress';

export const scale = storyProgress('scale');
/** Scene 15 "Sectors" (ARS-146, owner 2026-12-14): the Earth goes into the dark, the city film takes its place under it and comes up out of it,
 *  seen from high above. With Scene 15 at 0 everything below reads exactly as in Scene 14. */
export const sectors = storyProgress('sectors');
/** Scene 16 "The corridor" (ARS-147, owner 2026-12-14): Scene 15's last view goes into the dark; under it the film cuts to the desert road
 *  (film frame 14 of 330) and the dark lifts off the road at dusk. With Scene 16 at 0 everything reads exactly as in Scene 15. */
export const corridor = storyProgress('corridor');
/** ARS-151: Scene 17, the final card over Scene 16's last view. Scene 16's heading goes over 0-0.12; the card's line rises in over 0.08-0.3, the lockup over 0.2-0.38, the buttons and contact line over 0.3-0.48. */
export const final = storyProgress('final');
export const FINAL = { out16: [0, 0.12] as [number, number], head: [0.08, 0.3] as [number, number], mark: [0.2, 0.38] as [number, number], cta: [0.3, 0.48] as [number, number] };
const ss = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export const SCALE = {
  dark: [0, 0.1] as [number, number],     // the garage fades into the night; at the end of it the car hides and the Earth takes its place
  wake: 0.06,                             // the Earth canvas draws again from here (hidden under the car until 0.1), so the two renderers overlap only briefly
  lift: [0.1, 0.22] as [number, number],  // the dark lifts off the Earth
  labels: [0.14, 0.26] as [number, number],
  /** Scene 01's Earth progress: from the Kingdom close-up (0.855) back to "Every place, connected" (0.80), with its border, markers and arcs */
  earth: [0.855, 0.8] as [number, number],
};
export const SECTORS = {
  dark: [0, 0.03] as [number, number],    // the Earth, Scene 14's heading and counters and the city names go into the dark
  cut: 0.03,                               // fully dark: the Earth pauses and hides, the car film (Scene 15's high view) shows under the dark
  lift: [0.035, 0.08] as [number, number], // the dark lifts off the city while the camera is still high (film frames ~18-43 of the 70-frame descent)
};
export const CORRIDOR = {
  dark: [0, 0.03] as [number, number],    // Scene 15's view, its card and its labels go into the dark (film frames ~0-9, held on Scene 15's last view)
  lift: [0.05, 0.1] as [number, number],  // the dark lifts off the road (film frames ~16-32; the cut to the road is frame 14, inside the dark)
};
/** the car is hidden from here on (the dark layer fully covers it) */
export const carGone = () => scale.ref.current >= SCALE.dark[1] && sectors.ref.current < SECTORS.cut;
/** the Earth draws (Scene 14 and the start of Scene 15, until the dark covers it) */
export const earthOn = () => scale.ref.current >= SCALE.wake && sectors.ref.current < SECTORS.cut;
/** opacity of the dark layer between the garage and the Earth */
export const darkness = (p = scale.ref.current, q = sectors.ref.current, r = corridor.ref.current) => Math.max(ss(SCALE.dark[0], SCALE.dark[1], p) * (1 - ss(SCALE.lift[0], SCALE.lift[1], p)),
  q > 0 ? ss(SECTORS.dark[0], SECTORS.dark[1], q) * (1 - ss(SECTORS.lift[0], SECTORS.lift[1], q)) : 0,
  r > 0 ? ss(CORRIDOR.dark[0], CORRIDOR.dark[1], r) * (1 - ss(CORRIDOR.lift[0], CORRIDOR.lift[1], r)) : 0);
/** the progress the Earth renders: Scene 01's, or Scene 14's view while Scene 14 is on */
export const earthProgress = { get current() { const p = scale.ref.current; return p > 0 ? SCALE.earth[0] + (SCALE.earth[1] - SCALE.earth[0]) * ss(SCALE.dark[1], 1, p) : scene01Progress.ref.current; } };
/** 0 day (Scene 01), 1 night (Scene 14): only the sun's direction changes */
export const earthNight = { get current() { return scale.ref.current > 0 ? 1 : 0; } };
