/** ARS-151: story navigation. The menu's scene index, the header items and the final card's buttons jump to a scene: a short fade to
 *  charcoal, a jump to where that scene's heading is in (StoryScene.land), and the fade back. The scroll controller supplies `jump` and
 *  `open` (the scroll gate: a jump never goes past a scene that cannot draw yet) and Scene01Experience supplies the live scenes' spans.
 *  A jump the gate holds lands at the gate, where the gate's own message shows, and carries on to the scene once the gate opens (the
 *  scene is ready, or the gate's timeout), unless the reader scrolls away meanwhile. */
import { STORY } from './scenes';

type Span = { id: string; start: number; end: number };
/** `reach` (ARS-176): where a jump to P would stop now (the first gate not open yet, or P) */
export const storyNav: { jump: ((P: number) => number) | null; open: ((P: number) => boolean) | null; reach: ((P: number) => number) | null; spans: Span[]; at: () => number; /** ARS-184: the position by scene, index + fraction (ScrollController) */ canon: () => number } = { jump: null, open: null, reach: null, spans: [], at: () => 0, canon: () => 0 };

/** live scenes in story order, numbered by their place in the whole story (01-17, the same numbers as the scene eyebrows) */
export const liveScenes = () => STORY.map((s, i) => ({ ...s, n: i + 1 })).filter(s => storyNav.spans.some(x => x.id === s.id));

export const isLive = (id: string) => storyNav.spans.some(s => s.id === id);

/** story fraction where a jump to this scene lands, or null when the scene is not live */
export function landAt(id: string) {
  const s = storyNav.spans.find(x => x.id === id); if (!s) return null;
  return s.start + (STORY.find(x => x.id === id)?.land ?? 0) * (s.end - s.start);
}

/** the live scene at the current story position */
export function currentScene() { const P = storyNav.at(); return storyNav.spans.find(s => P < s.end || s.end === 1)?.id ?? null; }

const FADE_MS = 260, SETTLE_MS = 160, WAIT_MS = 200, MOVED = 0.002;
let busy = false, waiting = 0, queued: string | null = null;
const reduce = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
/** fade to charcoal, jump, fade back; returns where the jump landed */
function veiled(P: number, done: (at: number) => void) {
  const veil = document.querySelector<HTMLElement>('[data-veil]'), jump = storyNav.jump; if (!jump) return;
  if (!veil || reduce()) { done(jump(P)); return; }
  // the veil is out of the page (display none) except during a jump, so it never becomes a layer over the scenes
  busy = true; veil.style.display = 'block'; void veil.offsetWidth; veil.dataset.on = 'true';
  window.setTimeout(() => {
    const at = jump(P);
    // time for the scenes to draw their new position, then the veil lifts (a timer: frames can stall in a background tab)
    window.setTimeout(() => {
      veil.dataset.on = 'false'; busy = false; window.setTimeout(() => { if (veil.dataset.on === 'false') veil.style.display = 'none'; }, FADE_MS + 40);
      done(at); if (queued) { const q = queued; queued = null; goToScene(q); }
    }, SETTLE_MS);
  }, FADE_MS);
}
export function goToScene(id: string) {
  const P = landAt(id); if (P === null || !storyNav.jump) return;
  if (busy) { queued = id; return; }   // a second choice during a jump: the latest one wins
  window.clearInterval(waiting);
  proceed(P);
}
/** ARS-176: jump to a story position (the language switch's hand-over), the way a menu jump goes */
export function goToProgress(P: number) {
  if (!storyNav.jump || !(P > 0)) return;
  window.clearInterval(waiting); proceed(Math.min(1, P));
}
/** ARS-176: held at a gate, a jump carries on as far as the gates then allow and waits there, until it reaches P (unless the reader
 *  scrolls away from where it stopped). It used to wait where it first stopped for every gate up to P to open, but a scene is prepared only
 *  when the reader is near it: a jump from Scene 01 to 12 on a fresh page stayed at Scene 04's start (found 2026-12-16, journey-rc.mjs). */
function proceed(P: number) {
  veiled(P, at => {
    if (at >= P - MOVED / 4) return;
    waiting = window.setInterval(() => {
      if (Math.abs(storyNav.at() - at) > MOVED || !storyNav.jump) { window.clearInterval(waiting); return; }
      const reach = storyNav.reach ? storyNav.reach(P) : storyNav.open?.(P) ? P : at;
      if (reach > at + MOVED / 4) { window.clearInterval(waiting); proceed(P); }
    }, WAIT_MS);
  });
}
