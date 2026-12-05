'use client';
import gsap from 'gsap';

/** Text entrance from the motion study (docs/reports/MOTION_STUDY_ENDUROSAT_AND_SCENE_LOADING_2026-12-05.md): words rise from behind
 *  a hard edge when their block appears, and the text itself lights up letter by letter (the colour sweep: 0.4 s, 0.01 s per letter),
 *  at full speed whatever the scroll speed (time-based, not scrubbed); the block's own scrubbed fade still handles the exit.
 *  Arabic sweeps word by word, never letter by letter (letter splitting breaks Arabic joining). Reduced motion: no movement, the fade alone.
 *  Screen readers get the whole text once; the split copy is hidden from them. */
const ARABIC = /[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/u;
export function RiseWords({ text, part = 'head' }: { text: string; part?: 'head' | 'sub' }) {
  const words = ARABIC.test(text);
  return <>
    <span className="s01-sr">{text}</span>
    <span aria-hidden="true">{text.split(/(\s+)/u).map((w, i) => w.trim()
      ? <span key={i} className="s01-word-mask"><span className="s01-rise" data-rise={part}>{words
          ? <span className="s01-ch" data-sweep={part}>{w}</span>
          : Array.from(w).map((c, k) => <span key={k} className="s01-ch" data-sweep={part}>{c}</span>)}</span></span>
      : w)}</span>
  </>;
}

const SWEEP = { from: 0.14, duration: 0.4, ease: 'power1.inOut', letter: 0.01, word: 0.05 };
const RISE = { from: 115, duration: 0.8, ease: 'expo.out', stagger: 0.06, subDelay: 0.1 };

/** Returns `set(visible)`: call it whenever the block's visibility may have changed; it plays the rise once per appearance. */
export function riseController(block: HTMLElement, part: 'head' | 'sub' | 'all' = 'all') {
  const pick = (p: string) => Array.from(block.querySelectorAll<HTMLElement>(`[data-rise="${p}"]`));
  const head = part === 'sub' ? [] : pick('head'), sub = part === 'head' ? [] : pick('sub'), all = [...head, ...sub];
  const sweepOf = (p: string) => Array.from(block.querySelectorAll<HTMLElement>(`[data-sweep="${p}"]`));
  const headCh = part === 'sub' ? [] : sweepOf('head'), subCh = part === 'head' ? [] : sweepOf('sub'), chars = [...headCh, ...subCh];
  const step = (list: HTMLElement[]) => list.length && list[0].textContent!.length > 1 ? SWEEP.word : SWEEP.letter;
  const reduce = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  // GSAP warns "target not found" for an empty list (Arabic blocks have no letter spans, some blocks have no sub line)
  const to = (t: HTMLElement[], v: gsap.TweenVars) => { if (t.length) gsap.to(t, v); }, set = (t: HTMLElement[], v: gsap.TweenVars) => { if (t.length) gsap.set(t, v); }, kill = (t: HTMLElement[]) => { if (t.length) gsap.killTweensOf(t); };
  let shown = false;
  if (!reduce) { set(all, { yPercent: RISE.from }); set(chars, { opacity: SWEEP.from }); }
  return {
    set(visible: boolean) {
      if (visible === shown || reduce || !all.length) return; shown = visible;
      kill(all); kill(chars);
      if (!visible) { set(all, { yPercent: RISE.from }); set(chars, { opacity: SWEEP.from }); return; }
      to(headCh, { opacity: 1, duration: SWEEP.duration, ease: SWEEP.ease, stagger: step(headCh), delay: 0.08 });
      to(subCh, { opacity: 1, duration: SWEEP.duration, ease: SWEEP.ease, stagger: step(subCh), delay: 0.08 + (head.length ? RISE.subDelay : 0) });
      to(head, { yPercent: 0, duration: RISE.duration, ease: RISE.ease, stagger: RISE.stagger });
      to(sub, { yPercent: 0, duration: RISE.duration, ease: RISE.ease, stagger: RISE.stagger, delay: head.length ? RISE.subDelay : 0 });
    },
    kill() { kill(all); kill(chars); },
  };
}
