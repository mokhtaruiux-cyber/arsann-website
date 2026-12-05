'use client';
import gsap from 'gsap';

/** Text entrance from the motion study (docs/reports/MOTION_STUDY_ENDUROSAT_AND_SCENE_LOADING_2026-12-05.md): words rise from behind
 *  a hard edge when their block appears, at full speed whatever the scroll speed (time-based, not scrubbed); the block's own scrubbed
 *  fade still handles the exit. Words only, never letters (Arabic joining). Reduced motion: no movement, the fade alone. */
export function RiseWords({ text, part = 'head' }: { text: string; part?: 'head' | 'sub' }) {
  return text.split(/(\s+)/u).map((w, i) => w.trim()
    ? <span key={i} className="s01-word-mask"><span className="s01-rise" data-rise={part}>{w}</span></span>
    : w);
}

const RISE = { from: 115, duration: 0.8, ease: 'expo.out', stagger: 0.06, subDelay: 0.1 };

/** Returns `set(visible)`: call it whenever the block's visibility may have changed; it plays the rise once per appearance. */
export function riseController(block: HTMLElement, part: 'head' | 'sub' | 'all' = 'all') {
  const pick = (p: string) => Array.from(block.querySelectorAll<HTMLElement>(`[data-rise="${p}"]`));
  const head = part === 'sub' ? [] : pick('head'), sub = part === 'head' ? [] : pick('sub'), all = [...head, ...sub];
  const reduce = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let shown = false;
  if (!reduce) gsap.set(all, { yPercent: RISE.from });
  return {
    set(visible: boolean) {
      if (visible === shown || reduce || !all.length) return; shown = visible;
      gsap.killTweensOf(all);
      if (!visible) { gsap.set(all, { yPercent: RISE.from }); return; }
      gsap.to(head, { yPercent: 0, duration: RISE.duration, ease: RISE.ease, stagger: RISE.stagger });
      gsap.to(sub, { yPercent: 0, duration: RISE.duration, ease: RISE.ease, stagger: RISE.stagger, delay: head.length ? RISE.subDelay : 0 });
    },
    kill() { gsap.killTweensOf(all); },
  };
}
