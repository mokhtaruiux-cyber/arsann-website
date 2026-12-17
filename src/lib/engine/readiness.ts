/** Which story scenes can actually draw. Scenes mark themselves; the scroll gate holds the story at a hand-off until the next scene is ready. */
/** 'carLive' (ARS-162): the live car world can draw. The same as 'car' while Scene 04 is live 3D; with Scene 04 as film, 'car' means the film
 *  can draw and 'carLive' is what Scene 05 waits for. */
/** `city:<scene>` (ARS-173): with the city as films or stills (lib/film/cityChain.ts), that scene's own picture is on screen-ready. */
export type SceneId = 'dive' | 'desert' | 'car' | 'carLive' | `city:${string}`;
const done = new Set<SceneId>(); const listeners = new Set<() => void>();
export const readiness = {
  mark(id: SceneId) { if (done.has(id)) return; done.add(id); listeners.forEach(l => l()); },
  unmark(id: SceneId) { if (done.delete(id)) listeners.forEach(l => l()); },
  has(id: SceneId) { return done.has(id); },
  subscribe(l: () => void) { listeners.add(l); return () => { listeners.delete(l); }; },
};
/** Longest the story may be held for a scene that does not arrive (ARS-125: the waits at one gate added up). After that the visitor goes through. */
export const GATE_TIMEOUT_MS = 15_000;
/** ARS-125: the gate's message shows once a wait at a gate has lasted this long (a scene that arrives sooner never flashes it). */
export const GATE_SHOW_MS = 350;
/** ARS-125: a reader this far before a gate (in vh of scroll, a third of a screen) has gone back: the wait there ends (its time still counts). */
export const GATE_LEAVE_VH = 33;
