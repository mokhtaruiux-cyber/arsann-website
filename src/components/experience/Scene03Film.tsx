'use client';
/** ARS-167 (master plan §46.18): the desert, Scene 02 (the dive from 12 km over Riyadh) and Scene 03 (the man and the horse), as film.
 *
 *  Chosen per visit by lib/engine/backend.ts (?film=desert, ?film=auto, or once WebGL is gone for the visit). It takes the live desert
 *  renderer's place in the same box (.s02-canvas, faded in over the Earth by the same rule), on the same timeline: the film's frames were
 *  drawn by that renderer (scripts/film/record-desert.mjs) at timeline values x = the dive's progress (0..1) and 1 + Scene 03's progress
 *  (1..2), and the same player as Scene 04's film shows the frame for the reader's x. Nothing of the live desert loads: no model, no
 *  textures, no WebGL context.
 *  - The gate: the desert counts as ready ('desert') once the film's first frame is on its canvas, as the live desert does once it can draw.
 *  - The RIYADH marker: the same element as the live one, placed from the point recorded with each frame.
 *  - The sound (Scene03Sound): the walk's time and the camera's distance from the horse, recorded with each frame; the walk's loop and
 *    footfalls come with the film. The walk moves with the scroll (a film cannot move while the reader pauses).
 *  - Memory (?p6=-filmtrim keeps them): the decoded frames are let go once Scene 04 is well under way (the car covers the desert from 8 %);
 *    coming back decodes again from the files, which stay. */
import { useEffect, useRef, useState } from 'react';
import { gfx } from '@/lib/engine/stability';
import { createFilmPlayer } from '@/lib/film/filmPlayer';
import { filmVariantAsked } from '@/lib/engine/backend';
import { readiness } from '@/lib/engine/readiness';
import { feature } from '@/lib/engine/features';
import { scene02Progress, scene03Progress, scene04Progress } from '@/lib/scene01/progress';
import { desertWalk } from '@/lib/scene01/desertWalk';

export function Scene03Film({ onFail, standIn }: { onFail: () => void; standIn: React.ReactNode }) {
  const host = useRef<HTMLDivElement>(null), label = useRef<HTMLDivElement>(null);
  // ARS-179: the film cannot be had (its files did not arrive): its pictures stand in and it is made again; never the live desert for that
  // ARS-180: 'bare' is the moment with neither a film frame nor a still yet: a plain dark ground, never the scene before
  const [stood, setStood] = useState(false), [bare, setBare] = useState(false);
  useEffect(() => {
    const el = host.current; if (!el) return;
    let dead = false, marked = false, released = false;
    el.style.visibility = 'hidden';   // a 2D canvas with no alpha is black until its first frame: show it from then (the pictures, or the gate, cover until)
    const placed = () => {
      if (!marked) { marked = true; el.style.visibility = ''; readiness.mark('desert'); }
      check();
      const l = film.labels()[0], m = label.current;
      if (m) { if (l && l.on > 0) { m.style.opacity = String(l.on); m.style.transform = `translate3d(${l.x}px, ${l.y}px, 0)`; } else m.style.opacity = '0'; }
      const a = film.sample(film.drawnFrame); if (a) { desertWalk.time = a[0]; desertWalk.dist = a[1]; }
    };
    let film: ReturnType<typeof createFilmPlayer>, timer = 0, wait = 1000, tries = 0, gaveUp = 0;
    const check = () => { if (dead) return; const out = film.broken || film.stale; setStood(out); setBare(out && film.drawnFrame < 0); };
    const at = () => { const s3 = scene03Progress.ref.current; return s3 > 0 ? 1 + s3 : scene02Progress.ref.current; };
    const update = () => {
      if (dead || !film.timeline) return;
      const far = feature('filmtrim') && scene04Progress.ref.current > 0.2;
      // ARS-169: a film made this far on (after a loss in Scene 04) paints the walk's end once before letting go, so the canvas holds the
      // picture the reader scrolls back into, not the dive's first frame
      if (far) { if (!marked && feature('filmrecover')) { film.show(film.frameAt(at())); return; } if (!released) { released = true; film.release(); } return; }
      released = false; film.show(film.frameAt(at())); check();
    };
    const make = () => {
      film = createFilmPlayer(el, '/film/desert', { asked: filmVariantAsked('desert'), className: 's03-film', onFrame: () => placed(), onIndex: () => update(), onState: check });
      Object.assign(window, { __desertFilm: film });   // read-only diagnostics (scripts/film/measure.mjs)
      void film.prepare().then(ok => {
        if (dead) return;
        if (!ok) {
          // a film this browser cannot play, on a phone that may draw the desert, goes live as before (ARS-167)
          if (!film.lost && !gfx.desertUnstable() && !gfx.slowIn('desert')) { onFail(); return; }
          setStood(true); setBare(true); if (film.lost) later(); return;
        }
        wait = 1000; tries = 0;
        const t = film.timeline; if (t) { desertWalk.loop = t.walk.loop; desertWalk.hooves = t.walk.hooves; }
        update();
      });
    };
    // bounded, with jitter; none while offline; after six, the next one only when the reader moves, at least 30 s later
    const revive = () => { clearTimeout(timer); timer = 0; if (dead || !film.lost) return; film.dispose(); make(); };
    const later = () => {
      if (timer || dead || navigator.onLine === false) return;
      if (tries >= 6) { gaveUp = performance.now(); return; }
      tries++; timer = window.setTimeout(revive, wait * (0.75 + Math.random() / 2)); wait = Math.min(8000, wait * 2);
    };
    const back = () => { wait = 1000; tries = 0; revive(); };
    const moved = () => { if (film.lost && gaveUp && performance.now() - gaveUp > 30000) { gaveUp = 0; revive(); } update(); };
    addEventListener('online', back);
    make();
    const offs = [scene02Progress.subscribe(moved), scene03Progress.subscribe(moved), scene04Progress.subscribe(moved)];
    return () => { dead = true; clearTimeout(timer); removeEventListener('online', back); offs.forEach(off => off()); film.dispose(); if (marked) readiness.unmark('desert'); delete (window as unknown as { __desertFilm?: unknown }).__desertFilm; };
  }, [onFail]);
  return <div style={{ position: 'absolute', inset: 0 }} aria-hidden="true">
    <div ref={host} className="s03-horse-canvas" />
    {bare && <div style={{ position: 'absolute', inset: 0, background: '#18170b' }} />}
    {stood && standIn}
    <div ref={label} className="s02-marker" style={stood ? { visibility: 'hidden' } : undefined}><i /><span>RIYADH</span></div>
  </div>;
}
