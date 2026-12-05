'use client';
import { useEffect, useRef } from 'react';
import { readiness } from '@/lib/engine/readiness';
import { registry } from '@/lib/engine/registry';
import { scheduler } from '@/lib/engine/scheduler';
import { scene02Progress, scene03Progress, scene04Progress } from '@/lib/scene01/progress';
import type { CarScene } from '@/lib/scene04/carScene';
import { CAR_STILLS, carFiles, prefetchCar } from '@/lib/scene04/carFiles';

const ss = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const HANDOFF = .08;   // the desert cross-fades into the car over the first share of Scene 04

/** Scene 04: the 10-second car film as a live 3D scene scrubbed by scroll. Its files download in the background into the browser
 *  store once the story has started; the 3D scene is built when the desert is up. Still pictures stand in until it is ready. */
export function Scene04CarLive({ onError }: { onError: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current; if (!el) return;
    const canvas = document.createElement('canvas'); canvas.style.cssText = 'width:100%;height:100%;display:block'; el.appendChild(canvas);
    const still = document.createElement('img'); still.alt = ''; still.decoding = 'async'; still.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:none'; el.appendChild(still);
    const abort = new AbortController();
    const stills = new Map<number, string>(); let wanted = -1;
    let car: CarScene | null = null, started = false, dirty = false, q = scene04Progress.ref.current, vis = 0;
    const filmFrame = () => Math.max(0, (q - HANDOFF) / (1 - HANDOFF)) * 239;
    // until the live scene is ready, show the still picture nearest to the current position
    const standIn = async () => {
      const at = CAR_STILLS.reduce((a, b) => Math.abs(b - filmFrame()) < Math.abs(a - filmFrame()) ? b : a);
      if (car || at === wanted) return; wanted = at;
      try {
        if (!stills.has(at)) { const blob = await (await carFiles()).file(`still/${at}.webp`); if (abort.signal.aborted) return; if (!stills.has(at)) stills.set(at, URL.createObjectURL(blob)); }
        if (!car && wanted === at) { still.src = stills.get(at)!; still.style.display = 'block'; show(); }
      } catch { wanted = -1; /* no picture: the desert stays until the scene is ready */ }
    };
    const show = () => { vis = ss(0, HANDOFF, q); const on = (car || still.src) && vis > 0; el.style.opacity = String(on ? vis : 0); el.style.visibility = on ? 'visible' : 'hidden'; };
    const frame = () => car ? Math.max(0, (q - HANDOFF) / (1 - HANDOFF)) * (car.frames - 1) : 0;
    const draw = () => { if (!dirty || !car || vis <= 0) return; dirty = false; car.render(frame()); scheduler.markRender('car'); };
    const offFrame = scheduler.add('render', draw, 30, 'car');
    const ro = new ResizeObserver(() => { car?.resize(el.clientWidth, el.clientHeight); dirty = true; }); ro.observe(el);
    const offRegistry = registry.register({ id: 'car', label: 'Car drive (live three.js)', info: () => car ? { frame: +frame().toFixed(1), drawCalls: car.renderer.info.render.calls, triangles: car.renderer.info.render.triangles, geometries: car.renderer.info.memory.geometries, textures: car.renderer.info.memory.textures, ...car.timings } : { loading: started } });
    const lost = (e: Event) => { e.preventDefault(); if (!abort.signal.aborted) onError(); };
    canvas.addEventListener('webglcontextlost', lost);
    const load = async () => {
      if (started) return; started = true;
      try {
        const { createCarScene } = await import('@/lib/scene04/carScene');
        const made = await createCarScene(canvas, abort.signal, { onStage: () => { dirty = true; } });
        if (abort.signal.aborted) { made.dispose(); return; }
        car = made; car.resize(el.clientWidth, el.clientHeight); car.render(frame()); dirty = true; still.style.display = 'none'; show(); readiness.mark('car');
        made.complete.catch(err => { if (!abort.signal.aborted) console.warn('[scene04] some car scene detail did not load', err); });
        console.info('[scene04] car scene ready', car.timings);
      } catch (err) { if (!abort.signal.aborted) { console.error('[scene04] live car scene failed, using the image sequence', err); onError(); } }
    };
    const background = () => { if (readiness.has('desert') || scene02Progress.ref.current > 0) void prefetchCar(); };
    const early = () => { background(); if (readiness.has('desert') || scene02Progress.ref.current > 0.4 || scene03Progress.ref.current > 0) void load(); };
    const onP4 = (p: number) => { q = p; dirty = true; if (p > 0) { void load(); void standIn(); } show(); };
    const offReady = readiness.subscribe(early);
    const off1 = scene04Progress.subscribe(onP4), off2 = scene02Progress.subscribe(early), off3 = scene03Progress.subscribe(early); onP4(q); early();
    return () => { abort.abort(); offReady(); readiness.unmark('car'); offRegistry(); offFrame(); off1(); off2(); off3(); ro.disconnect(); canvas.removeEventListener('webglcontextlost', lost); car?.dispose(); canvas.remove(); still.remove(); stills.forEach(u => URL.revokeObjectURL(u)); };
  }, [onError]);
  return <div ref={box} className="s04-car" aria-hidden="true" style={{ opacity: 0, visibility: 'hidden' }} />;
}
