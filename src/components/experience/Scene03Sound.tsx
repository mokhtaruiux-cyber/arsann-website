'use client';
/** Desert sound for Scene 03: wind loop, hoof beats timed to the horse's footfalls, and an occasional horse breath.
 *  On by default (owner request, 2026-12-05). Browsers only allow sound after the visitor's first click, tap or key press, so it starts
 *  then (scrolling alone does not count). The visitor's "off" is remembered for the visit. The button only shows while the desert is on screen.
 *  Recordings (all CC0, BigSoundBank): "Wind in Tall Grass" and "Horse Walking on a Path" (Joseph Sardin),
 *  "Breath of a horse" #1 and #2 (DenisChardonnet). Files in public/audio/scene03/ are filtered and trimmed copies. */
import { useCallback, useEffect, useRef, useState } from 'react';
import { asset } from '@/lib/asset';
import { desertWalk } from '@/lib/scene01/desertWalk';
import { scene02Progress, scene04Progress } from '@/lib/scene01/progress';
import type { Lang } from '@/content/scene01';

const WIND = { start: 0.5, end: 40.5 };              // seamless 40 s loop inside the file
const STEP = { count: 8, first: 0.1, slot: 0.4, length: 0.26 };
const LEVEL = { wind: 0.9, step: 0.55, breath: 0.3 };
const LABEL = { en: { on: 'Sound: on', off: 'Sound: off' }, ar: { on: 'الصوت: يعمل', off: 'الصوت: متوقف' } };

const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** 0..1: how much of the desert is on screen. */
const presence = () => smooth(0.5, 0.65, scene02Progress.ref.current) * (1 - smooth(0, 0.04, scene04Progress.ref.current));

type Engine = { ctx: AudioContext; stop: () => void };

function startEngine(onFail: () => void): Engine {
  const ctx = new AudioContext();                     // created inside the click, as browsers require
  const master = ctx.createGain(); master.gain.value = 0; master.connect(ctx.destination);
  let raf = 0, dead = false;
  const load = async (name: string) => {
    const res = await fetch(asset(`/audio/scene03/${name}.mp3`));
    if (!res.ok) throw new Error(`${name}: ${res.status}`);
    return ctx.decodeAudioData(await res.arrayBuffer());
  };
  const play = (buffer: AudioBuffer, volume: number, offset = 0, length?: number, rate = 1) => {
    const source = ctx.createBufferSource(), gain = ctx.createGain();
    source.buffer = buffer; source.playbackRate.value = rate; gain.gain.value = volume; source.connect(gain).connect(master);
    source.start(0, offset, length);
  };
  Promise.all(['wind', 'hoofsteps', 'breath', 'snort'].map(load)).then(([wind, steps, breath, snort]) => {
    if (dead) return;
    const bed = ctx.createBufferSource(), bedGain = ctx.createGain();
    bed.buffer = wind; bed.loop = true; bed.loopStart = WIND.start; bed.loopEnd = WIND.end; bedGain.gain.value = LEVEL.wind;
    bed.connect(bedGain).connect(master); bed.start(0, WIND.start);
    let last = desertWalk.time, nextBreath = ctx.currentTime + 3;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const near = presence(), now = ctx.currentTime;
      master.gain.setTargetAtTime(near, now, 0.25);
      const t = desertWalk.time, { loop, hooves } = desertWalk;
      if (near > 0.2 && loop > 0 && t > last && t - last < 0.25) {
        hooves.forEach(at => {
          if (Math.floor((t - at) / loop) === Math.floor((last - at) / loop)) return;
          const n = Math.floor(Math.random() * STEP.count);
          play(steps, LEVEL.step * (0.75 + 0.35 * Math.random()), STEP.first + n * STEP.slot, STEP.length, 0.92 + 0.14 * Math.random());
        });
      }
      last = t;
      if (near > 0.6 && now > nextBreath) { play(Math.random() < 0.5 ? breath : snort, LEVEL.breath); nextBreath = now + 9 + 9 * Math.random(); }
    };
    tick();
  }).catch(() => { if (!dead) onFail(); });
  const hidden = () => { if (document.hidden) void ctx.suspend(); else void ctx.resume(); };
  document.addEventListener('visibilitychange', hidden);
  void ctx.resume();
  return { ctx, stop: () => { dead = true; cancelAnimationFrame(raf); document.removeEventListener('visibilitychange', hidden); void ctx.close(); } };
}

const KEY = 'arsann-sound';
const wanted = () => { try { return sessionStorage.getItem(KEY) !== 'off'; } catch { return true; } };
const remember = (on: boolean) => { try { sessionStorage.setItem(KEY, on ? 'on' : 'off'); } catch { /* no storage */ } };

export function Scene03Sound({ lang }: { lang: Lang }) {
  const [shown, setShown] = useState(false), [on, setOn] = useState(false);
  const engine = useRef<Engine | null>(null);
  const start = useCallback(() => {
    if (engine.current) return;
    engine.current = startEngine(() => { engine.current?.stop(); engine.current = null; setOn(false); });
    setOn(true);
  }, []);
  useEffect(() => {
    const update = () => setShown(presence() > 0.05);
    const off2 = scene02Progress.subscribe(update), off4 = scene04Progress.subscribe(update);
    update();
    // sound on by default: start with the first gesture the browser accepts (the engine stays silent until the desert is on screen)
    const gestures = ['pointerdown', 'keydown', 'touchend'] as const;
    const first = (e: Event) => {
      if ((e.target as Element | null)?.closest?.('.s03-sound')) return;   // the button handles its own click
      if (wanted()) start();
      gestures.forEach(g => window.removeEventListener(g, first, true));
    };
    if (wanted() && (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation?.hasBeenActive) start();
    else gestures.forEach(g => window.addEventListener(g, first, true));
    return () => { off2(); off4(); gestures.forEach(g => window.removeEventListener(g, first, true)); engine.current?.stop(); engine.current = null; };
  }, [start]);
  const toggle = () => {
    if (engine.current) { engine.current.stop(); engine.current = null; setOn(false); remember(false); return; }
    start(); remember(true);
  };
  if (!shown) return null;
  return <button type="button" className="s01-lang s03-sound" aria-pressed={on} onClick={toggle}>{LABEL[lang][on ? 'on' : 'off']}</button>;
}
