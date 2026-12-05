'use client';
import { useEffect, useRef } from 'react';
import { CHECKPOINTS, DICT, type Lang } from '@/content/scene01';
import { scene01Progress } from '@/lib/scene01/progress';

/** Where each checkpoint's message starts to appear on the Earth timeline (lib/scene01/timeline.ts): the lit tick is the message on screen. */
const MESSAGE_FROM = [0, 0.10, 0.30, 0.58, 0.71, 0.82];
const activeTick = (p: number) => { let a = 0; MESSAGE_FROM.forEach((m, i) => { if (p >= m) a = i; }); return a; };

/** Six checkpoint buttons (44px touch targets) + numeric label. Active state is written straight to the DOM from the progress store (no React re-render while scrolling). */
export function SceneProgress({ lang }: { lang: Lang }) {
  const d = DICT[lang]; const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const apply = (p: number) => { const a = activeTick(p); box.current?.querySelectorAll<HTMLButtonElement>('button').forEach((b, i) => { b.dataset.active = String(i === a); if (i === a) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); }); };
    apply(scene01Progress.ref.current); return scene01Progress.subscribe(apply);
  }, []);
  return (
    <nav ref={box} className="s01-progress" aria-label={d.progressLabel}>
      <span className="s01-progress-num" aria-hidden="true">{lang === 'ar' ? '٠١' : '01'}</span>
      <div className="s01-ticks">{CHECKPOINTS.map((c, i) => <button key={c} type="button" data-active={i === 0} aria-label={`${d.goTo} ${lang === 'ar' ? new Intl.NumberFormat('ar').format(c) : c}%`} onClick={() => scene01Progress.api?.scrollTo(c / 100)}><i /></button>)}</div>
    </nav>
  );
}
