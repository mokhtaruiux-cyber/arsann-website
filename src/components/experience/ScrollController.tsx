'use client';
import { useLayoutEffect, useRef, type ReactNode } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { scene01Progress, scene02Progress, scene03Progress, scene04Progress, storyProgress } from '@/lib/scene01/progress';
import { scheduler } from '@/lib/engine/scheduler';
import { IDENTITY, type Warp } from '@/lib/scene01/warp';
import { goToProgress, storyNav } from '@/lib/story/nav';

/** Story position carried across a re-creation of the controller on the same page (the compact/desktop layout switch at 820 px changes the scroll length). */
let carried: { path: string; c: number } | null = null;   // c: the story position by scene (ARS-184: see toCanon)

/** Owns smooth scrolling (Lenis), the story progress and its publication. One scroll owner: Lenis is driven by gsap.ticker and feeds ScrollTrigger.
 *  The stage is position:fixed in CSS from the first paint (no pin that switches to fixed once scrolling starts); a spacer element provides the scroll length (ARS-008).
 *  Everything is created inside a gsap.context and torn down on unmount (route change / language switch / fallback). */
/** Scenes after the car that are live, with their share of the story (lib/story/scenes.ts lengths().spans). Empty: the car scene runs to the end, as before. */
const NONE: { id: string; start: number; end: number }[] = [];
export function ScrollController({ lengthVh, split = 1, split2 = 1, split3 = 1, later = NONE, warp4 = IDENTITY, touch = false, locked = false, children, onTimelineProgress, gate, warp1 = IDENTITY, warp2 = IDENTITY }: { lengthVh: number; /** how Scene 01 / Scene 02 progress follows their scroll share */ warp1?: Warp; warp2?: Warp; /** end of Scene 02's share (Scene 03 takes the rest) */ split2?: number; /** end of Scene 03's share (Scene 04 takes the rest) */ split3?: number; /** live scenes after the car, in order */ later?: { id: string; start: number; end: number }[]; /** how Scene 04 (car film) progress follows its scroll share */ warp4?: Warp; /** phone / touch: snappier damping */ touch?: boolean; /** share of the scroll length that belongs to Scene 01 (the rest drives Scene 02) */ split?: number; locked?: boolean; children: ReactNode; onTimelineProgress?: (p: number) => void; /** furthest story fraction that may be shown now, given where the visitor has scrolled to (1 = no limit) */ gate?: (wanted: number) => number }) {
  const stage = useRef<HTMLDivElement>(null); const spacer = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = stage.current, sp = spacer.current; if (!el || !sp) return; gsap.registerPlugin(ScrollTrigger);
    const prevRestoration = history.scrollRestoration; history.scrollRestoration = 'manual';
    const lenis = new Lenis({ autoRaf: false, lerp: 0.1, smoothWheel: true, wheelMultiplier: 1 });   // Lenis defaults (the feel of Framer-built sites): one trackpad swipe moves the story as far as the page would
    // Frame ownership (slice D): Lenis runs in the scheduler's input phase, the progress smoothing/publication in its progress phase, both before any renderer.
    const legacyLoop = scheduler.legacy; gsap.ticker.lagSmoothing(0); lenis.on('scroll', ScrollTrigger.update);
    const tick = (t: number) => lenis.raf(t * 1000);
    const offTick = legacyLoop ? (gsap.ticker.add(tick), () => gsap.ticker.remove(tick)) : scheduler.add('input', f => tick(f.time), 0, 'lenis');
    let st: ScrollTrigger | null = null; const timers: number[] = [];
    // Extra damping on the published progress: the scenes follow a critically-damped version of the scroll, so wheel notches and trackpad flicks never step the camera.
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches; let target = 0, cur = 0, started = false, lastPub = -1;
    const cl = (x: number) => Math.min(1, Math.max(0, x));
    // ARS-184: a story position by scene, `index + fraction of that scene` (e.g. 8.37), which means the same picture whatever the scenes'
    // scroll lengths (desktop, compact, a finger's ARS-184 lengths). A position kept across a layout change or a language switch is kept
    // this way; a fraction of the whole story would land elsewhere once the scenes' shares differ.
    const edges = [0, split, split2, split3, ...later.map(L => L.start), 1].filter((x, i, a) => i === 0 || x > a[i - 1] || i === a.length - 1);
    const toCanon = (P: number) => { let i = 0; while (i < edges.length - 2 && P >= edges[i + 1]) i++; const a = edges[i], b = edges[i + 1]; return i + (b > a ? Math.min(1, Math.max(0, (P - a) / (b - a))) : 0); };
    const fromCanon = (c: number) => { const i = Math.max(0, Math.min(edges.length - 2, Math.floor(c))); return edges[i] + Math.min(1, c - i) * (edges[i + 1] - edges[i]); }; const publishAll = (P: number) => { const e = warp1.f(Math.min(1, P / split)); scene01Progress.publish(e); scene02Progress.publish(split < 1 ? warp2.f(cl((P - split) / (split2 - split))) : 0); scene03Progress.publish(split2 < 1 ? cl((P - split2) / (split3 - split2)) : 0); const end4 = later.length ? later[0].start : 1; scene04Progress.publish(split3 < 1 ? warp4.f(cl((P - split3) / (end4 - split3))) : 0); for (const L of later) storyProgress(L.id).publish(cl((P - L.start) / (L.end - L.start))); onTimelineProgress?.(e); lastPub = P; };
    // One smoothing stage (ARS-011): wheel/trackpad input is already smoothed by Lenis, so the scenes follow it directly. A follow stage remains for touch (native momentum,
    // not smoothed by Lenis) and for discontinuities Lenis does not animate (scrollbar drag, keyboard, find-in-page), so the camera never teleports. ?smooth=legacy restores the previous double smoothing.
    const legacySmoothing = new URLSearchParams(window.location.search).get('smooth') === 'legacy';
    const damp = (_t: number, dtMs: number) => { if (!started || reduce) return;
      const goal = gate ? Math.min(target, gate(target)) : target;
      // ARS-116: while the gate holds, the page stops there too. It used to scroll on underneath (live, phone at 30 Mbps: 3.9 screens of
      // swiping did nothing for 4.4 s) and the story then raced to catch up (jumps of 6-13 % of the story). Now scrolling past the gate is
      // taken back at once, so nothing is wasted and the story carries on from the gate when it opens.
      if (goal < target && st && !reduce) { const px = st.start + goal * (st.end - st.start) + 2; if ((lenis.targetScroll ?? lenis.scroll) > px) { lenis.scrollTo(px, { immediate: true, force: true }); target = goal; } }
      const rate = touch ? 16 : legacySmoothing || Math.abs(goal - cur) > 0.02 ? 9 : 0;
      if (!rate) { cur = goal; if (cur !== lastPub) publishAll(cur); return; }
      const k = 1 - Math.exp(-Math.min(0.05, dtMs / 1000) * rate); const nxt = cur + (goal - cur) * k; cur = Math.abs(goal - nxt) < 2e-5 ? goal : nxt; if (cur !== lastPub) publishAll(cur); };
    const offDamp = legacyLoop ? (gsap.ticker.add(damp), () => gsap.ticker.remove(damp)) : scheduler.add('progress', f => damp(f.time, f.dt * 1000), 0, 'progress');
    // Story length in px from the SMALL viewport height (100svh): it does not change when mobile browser toolbars collapse or expand, so the story position cannot drift with them.
    const probe = document.createElement('div'); probe.setAttribute('aria-hidden', 'true'); probe.style.cssText = 'position:fixed;top:0;left:0;width:0;height:100vh;height:100svh;visibility:hidden;pointer-events:none'; document.body.appendChild(probe);
    // ARS-183: the page's scroll length (the spacer) and the story's length come from ONE measurement. They used to be measured apart (the
    // spacer in CSS svh, the story from this probe, falling back to innerHeight when the probe read 0); on the Realme the story was once
    // measured at 617 px a screen against the spacer's 561, so the page ended at 91 % of the story and Scenes 11-12 could not be scrolled to.
    // A reading of 0 (a page laid out before it has a viewport) is never used: the last good one is kept and measured again when it can be.
    let vhPx = 0, unsure = false, recheck = 0;
    const measure = () => {
      const h = probe.offsetHeight; unsure = !(h > 0); vhPx = h > 0 ? h : (vhPx || window.innerHeight);
      const px = Math.round(lengthVh / 100 * vhPx); sp.style.height = `calc(100vh + ${px}px)`; sp.style.height = `calc(100lvh + ${px}px)`;
      if (unsure && !recheck) { const again = () => { recheck = 0; if (probe.offsetHeight > 0 && probe.offsetHeight !== vhPx) ScrollTrigger.refresh(); else if (!(probe.offsetHeight > 0)) recheck = requestAnimationFrame(again); }; recheck = requestAnimationFrame(again); }
    };
    measure();
    const lengthPx = () => Math.round(lengthVh / 100 * vhPx);
    const onShow = () => { if (!document.hidden && probe.offsetHeight > 0 && probe.offsetHeight !== vhPx) ScrollTrigger.refresh(); };
    document.addEventListener('visibilitychange', onShow);
    const ctx = gsap.context(() => { st = ScrollTrigger.create({ trigger: sp, start: 'top top', end: () => `+=${lengthPx()}`, invalidateOnRefresh: true, scrub: true, onUpdate: s => { target = s.progress; if (!started) { started = true; cur = target; } if (reduce) { cur = target; publishAll(cur); } } }); }, el);
    // The story position is a fraction of the scroll length, not a pixel offset (ARS-009). Lengths are in vh, so a resize or a phone rotation
    // changes the pixel length; ScrollTrigger keeps the pixel offset by default, which teleported the story. Keep the fraction instead.
    let keepP: number | null = null;
    // lenis.resize() first: Lenis measures the document asynchronously and would otherwise clamp to the previous scroll limit.
    const toFraction = (p: number) => { if (!st) return; lenis.resize(); lenis.scrollTo(st.start + p * (st.end - st.start), { immediate: true, force: true }); };
    const onRefreshInit = () => { measure(); if (started && keepP === null) keepP = target; };   // `target` = last progress delivered by onUpdate (st.progress is not kept up to date for a trigger without pin or animation)
    const onRefresh = () => { if (keepP === null) return; const p = keepP; keepP = null; toFraction(p); };
    ScrollTrigger.addEventListener('refreshInit', onRefreshInit); ScrollTrigger.addEventListener('refresh', onRefresh);
    // Re-created on the same page (layout switch): restore only after ScrollTrigger has measured the new layout (a fresh trigger has no start/end yet).
    if (carried && carried.path === location.pathname) { keepP = fromCanon(carried.c); carried = null; ScrollTrigger.refresh(); }
    scene01Progress.api = { scrollTo: (p, immediate = false) => { if (!st) return; lenis.scrollTo(st.start + warp1.inv(p) * split * (st.end - st.start), { immediate, force: true }); }, stop: () => lenis.stop(), start: () => lenis.start() };
    scene01Progress.publish(0); scene02Progress.publish(0); scene03Progress.publish(0); scene04Progress.publish(0); scene04Progress.publish(0);
    (window as unknown as { __scrollToTotal?: (P: number) => void }).__scrollToTotal = P => { if (st) lenis.scrollTo(st.start + P * (st.end - st.start), { immediate: true, force: true }); };
    /** Jump to a total-story fraction and publish it at once (no smoothing): ARSANN Studio scrubbing and deterministic captures. */
    const jumpTotal = (P: number) => { const p = Math.min(1, Math.max(0, P)); toFraction(p); target = p; cur = p; started = true; publishAll(p); };
    // ARS-151: the menu, header and final card jump here, never past a scene that cannot draw yet (the gate holds there and says so)
    storyNav.jump = (P: number) => { const want = Math.min(1, Math.max(0, P)), at = gate ? Math.min(want, gate(want)) : want; jumpTotal(at); return at; };
    storyNav.open = (P: number) => !gate || gate(P) >= P;
    storyNav.reach = (P: number) => { const want = Math.min(1, Math.max(0, P)); return gate ? Math.min(want, gate(want)) : want; };
    storyNav.at = () => Math.max(0, lastPub);
    storyNav.canon = () => toCanon(Math.max(0, lastPub));
    (window as unknown as { __arsann?: { progress: () => number; jump: (P: number) => void; splits: () => number[] } }).__arsann = { progress: () => Math.max(0, lastPub), jump: jumpTotal, splits: () => [split, split2, split3, ...later.map(L => L.start)] };   // probe for the perf harness and ARSANN Studio
    try {
      const saved = sessionStorage.getItem('arsann-p');
      sessionStorage.removeItem('arsann-p');
      const [path, value] = saved?.split(':') ?? [];
      // ARS-184: `c<index + fraction>` by scene (LanguageSwitcher); a bare number is the older whole-story fraction
      const target = Math.min(1, Math.max(0, value?.startsWith('c') ? fromCanon(Number(value.slice(1))) : Number(value)));
      // ARS-176: the whole story's position (LanguageSwitcher), restored as a menu jump is: through the gates, carrying on until it lands
      const same = (a: string) => a.replace(/\/+$/, '');
      if (path && same(path) === same(location.pathname) && target > 0) timers.push(window.setTimeout(() => goToProgress(target), 300));
    } catch { /* Continue when storage is unavailable. */ }
    return () => { document.removeEventListener('visibilitychange', onShow); cancelAnimationFrame(recheck); sp.style.height = ''; storyNav.jump = null; storyNav.open = null; storyNav.reach = null; if (started) carried = { path: location.pathname, c: toCanon(target) }; storyNav.canon = () => 0; ScrollTrigger.removeEventListener('refreshInit', onRefreshInit); ScrollTrigger.removeEventListener('refresh', onRefresh); probe.remove(); delete (window as unknown as { __arsann?: unknown }).__arsann; timers.forEach(clearTimeout); ctx.revert(); offTick(); offDamp(); lenis.destroy(); history.scrollRestoration = prevRestoration; scene01Progress.api = null; };
  }, [lengthVh, split, split2, split3, later, warp4, touch, onTimelineProgress, gate, warp1, warp2]);
  return <div className="s01-root" inert={locked}><div ref={stage} className="s01-stage">{children}</div><div ref={spacer} className="s01-spacer" aria-hidden="true" style={{ '--len': lengthVh } as React.CSSProperties} /></div>;
}
