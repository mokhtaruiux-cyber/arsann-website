'use client';
import { useEffect, useRef } from 'react';
import { DICT, type Lang } from '@/content/scene01';
import { scene01Progress } from '@/lib/scene01/progress';

/** Scene 01's progress: one line, filled as far as the reader is through the Earth (ARS-218, owner 2026-12-21: "we want it to be one
 *  not dashed and without numbers"; it was six checkpoint dashes and "01"). A press on the line goes to that point of the Earth.
 *  The fill is written straight to the DOM from the progress store (no React re-render while scrolling). */
export function SceneProgress({ lang }: { lang: Lang }) {
  const d = DICT[lang]; const fill = useRef<HTMLElement>(null);
  useEffect(() => {
    const apply = (p: number) => { if (fill.current) fill.current.style.transform = `scaleX(${Math.min(1, Math.max(0, p))})`; };
    apply(scene01Progress.ref.current); return scene01Progress.subscribe(apply);
  }, []);
  const go = (e: React.MouseEvent<HTMLButtonElement>) => {
    const r = e.currentTarget.getBoundingClientRect(), rtl = getComputedStyle(e.currentTarget).direction === 'rtl';
    const at = Math.min(1, Math.max(0, (rtl ? r.right - e.clientX : e.clientX - r.left) / r.width));
    scene01Progress.api?.scrollTo(at);
  };
  return (
    <nav className="s01-progress" aria-label={d.progressLabel}>
      <button type="button" className="s-line-btn" aria-label={d.progressLabel} onClick={go}><span className="s-line"><b ref={fill} /></span></button>
    </nav>
  );
}
