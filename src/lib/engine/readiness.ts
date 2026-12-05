/** Which story scenes can actually draw. Scenes mark themselves; the scroll gate holds the story at a hand-off until the next scene is ready. */
export type SceneId = 'dive' | 'desert' | 'car';
const done = new Set<SceneId>(); const listeners = new Set<() => void>();
export const readiness = {
  mark(id: SceneId) { if (done.has(id)) return; done.add(id); listeners.forEach(l => l()); },
  unmark(id: SceneId) { if (done.delete(id)) listeners.forEach(l => l()); },
  has(id: SceneId) { return done.has(id); },
  subscribe(l: () => void) { listeners.add(l); return () => { listeners.delete(l); }; },
};
/** Longest the story may be held for a scene that does not arrive. After that the visitor goes through. */
export const GATE_TIMEOUT_MS = 15_000;
