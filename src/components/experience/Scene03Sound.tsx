'use client';
/** Site sound: Scene 03 desert (wind loop; hoof beats timed to the horse's footfalls and an occasional breath, only near the horse) and Scene 04 (electric car and city, lib/sound/carLayer).
 *  On by default (owner request, 2026-12-05). The engine is armed as soon as the page is ready and plays at once where the browser allows it;
 *  where it does not (most browsers until the visitor's first click, tap or key press; scrolling never counts), it resumes on that first
 *  gesture anywhere on the page, and the button says "Tap for sound" meanwhile instead of looking switched off.
 *  The visitor's "off" is remembered for the visit. On a desktop header the button shows while the desert or the car scene is on screen;
 *  on phones and tablets it is always there, as a speaker icon (ARS-193): waves only while the audio context is really running.
 *  Recordings (all CC0, BigSoundBank): "Wind in Tall Grass" and "Horse Walking on a Path" (Joseph Sardin),
 *  "Breath of a horse" #1 and #2 (DenisChardonnet). Files in public/audio/scene03/ are filtered and trimmed copies. */
import { useCallback, useEffect, useRef, useState } from 'react';
import { asset } from '@/lib/asset';
import { desertWalk } from '@/lib/scene01/desertWalk';
import { scene02Progress, scene04Progress } from '@/lib/scene01/progress';
import { SCALE, SECTORS, scale, sectors } from '@/lib/scene01/scale';
import { createCarLayer } from '@/lib/sound/carLayer';
import { feature } from '@/lib/engine/features';
import type { Lang } from '@/content/scene01';

const WIND = { start: 0.5, end: 40.5 };              // seamless 40 s loop inside the file
const STEP = { count: 8, first: 0.1, slot: 0.4, length: 0.26 };
const LEVEL = { wind: 0.9, step: 0.55, breath: 0.3 };
const NAME = { en: 'Sound', ar: 'الصوت' };
const LABEL = { en: { on: 'Sound: on', off: 'Sound: off', blocked: 'Tap for sound' }, ar: { on: 'الصوت: يعمل', off: 'الصوت: متوقف', blocked: 'اضغط لتشغيل الصوت' } };

const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** 0..1: how much of the desert is on screen. */
const presence = () => (feature('shortdive') ? smooth(0.02, 0.12, scene02Progress.ref.current) : smooth(0.5, 0.65, scene02Progress.ref.current)) * (1 - smooth(0, 0.04, scene04Progress.ref.current));   // ARS-211: the short landing shows the desert from its first tenth
/** 0..1: the horse and man are close (ARS-073): the wind is heard from high above, the hooves and breaths only once the camera has come down to them. */
const nearHorse = () => 1 - smooth(12, 40, desertWalk.dist);
/** 0..1: the car scene is on screen (ARS-074). ARS-224 (owner 2026-12-22): it goes with the dark into Scene 14 (the Earth is silent) and
 *  comes back as the dark lifts off the city in Scene 15, or on the way back to Scene 13. */
const overEarth = () => smooth(SCALE.dark[0], SCALE.dark[1], scale.ref.current) * (1 - smooth(SECTORS.lift[0], SECTORS.lift[1], sectors.ref.current));
const carPresence = () => smooth(0, 0.06, scene04Progress.ref.current) * (1 - overEarth());

type Engine = { ctx: AudioContext; stop: () => void };

function startEngine(onFail: () => void, onState: (running: boolean) => void): Engine {
  // iPhone (Safari 16.4+): Web Audio counts as "ambient" by default, so the ring/silent switch mutes it completely. The owner wants the
  // sound on by default on phones (2026-12-08), so ask for media playback, which plays like a video does even with the switch on silent.
  const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
  if (session && session.type !== 'playback') { try { session.type = 'playback'; } catch { /* older Safari */ } }
  const ctx = new AudioContext();                    // may start suspended until the visitor's first gesture
  ctx.onstatechange = () => onState(ctx.state === 'running');
  const master = ctx.createGain(); master.gain.value = 0; master.connect(ctx.destination);
  const horse = ctx.createGain(); horse.gain.value = 0; horse.connect(master);   // hooves and breaths, by distance to the horse
  const car = createCarLayer(ctx, ctx.destination);
  let raf = 0, carRaf = 0, dead = false, desertTicking = false; const gate = feature('audiogate');
  const carTick = () => { carRaf = requestAnimationFrame(carTick); if (!desertTicking) car.update(carPresence()); }; carTick();
  const load = async (name: string) => {
    const res = await fetch(asset(`/audio/scene03/${name}.mp3`));
    if (!res.ok) throw new Error(`${name}: ${res.status}`);
    return ctx.decodeAudioData(await res.arrayBuffer());
  };
  const play = (buffer: AudioBuffer, volume: number, offset = 0, length?: number, rate = 1) => {
    const source = ctx.createBufferSource(), gain = ctx.createGain();
    source.buffer = buffer; source.playbackRate.value = rate; gain.gain.value = volume; source.connect(gain).connect(horse);
    source.start(0, offset, length);
  };
  Promise.all(['wind', 'hoofsteps', 'breath', 'snort'].map(load)).then(([wind, steps, breath, snort]) => {
    if (dead) return;
    const bed = ctx.createBufferSource(), bedGain = ctx.createGain();
    bed.buffer = wind; bed.loop = true; bed.loopStart = WIND.start; bed.loopEnd = WIND.end; bedGain.gain.value = LEVEL.wind;
    bed.connect(bedGain).connect(master); bed.start(0, WIND.start);
    let last = desertWalk.time, nextBreath = ctx.currentTime + 3; desertTicking = true;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const here = presence(), near = here * nearHorse(), now = ctx.currentTime;
      if (!gate || ctx.state === 'running') { master.gain.setTargetAtTime(here, now, 0.25); horse.gain.setTargetAtTime(nearHorse(), now, 0.3); }   // ARS-122 W9 (audiogate)
      car.update(carPresence());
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
  void ctx.resume().then(() => onState(ctx.state === 'running'));
  return { ctx, stop: () => { dead = true; ctx.onstatechange = null; cancelAnimationFrame(raf); cancelAnimationFrame(carRaf); document.removeEventListener('visibilitychange', hidden); void ctx.close(); } };
}

/** null where there is no Web Audio: the button then stays muted */
const tryEngine = (onFail: () => void, onState: (running: boolean) => void): Engine | null => { try { return startEngine(onFail, onState); } catch { return null; } };

const KEY = 'arsann-sound';
const wanted = () => { try { return sessionStorage.getItem(KEY) !== 'off'; } catch { return true; } };
const remember = (on: boolean) => { try { sessionStorage.setItem(KEY, on ? 'on' : 'off'); } catch { /* no storage */ } };

export function Scene03Sound({ lang }: { lang: Lang }) {
  const [shown, setShown] = useState(false), [on, setOn] = useState(false), [running, setRunning] = useState(false);
  const engine = useRef<Engine | null>(null);
  const start = useCallback(() => {
    if (engine.current) { void engine.current.ctx.resume(); return; }
    engine.current = tryEngine(() => { engine.current?.stop(); engine.current = null; setOn(false); setRunning(false); }, setRunning);
    if (engine.current) setOn(true);
  }, []);
  useEffect(() => {
    const update = () => setShown(presence() > 0.05 || carPresence() > 0.05);
    const off2 = scene02Progress.subscribe(update), off4 = scene04Progress.subscribe(update), off14 = scale.subscribe(update), off15 = sectors.subscribe(update);
    update();
    // on by default: arm now (plays at once where allowed), and resume with the first gesture the browser accepts
    const gestures = ['pointerdown', 'pointerup', 'click', 'keydown', 'touchend'] as const;
    const unlisten = () => gestures.forEach(g => window.removeEventListener(g, first, true));
    const first = (e: Event) => {
      if ((e.target as Element | null)?.closest?.('.s03-sound')) return;   // the button handles its own click
      if (!wanted()) { unlisten(); return; }
      start();
      if (engine.current?.ctx.state === 'running') unlisten();
    };
    if (wanted()) start();
    gestures.forEach(g => window.addEventListener(g, first, true));
    return () => { off2(); off4(); off14(); off15(); unlisten(); engine.current?.stop(); engine.current = null; };
  }, [start]);
  const toggle = () => {
    if (engine.current && running) { engine.current.stop(); engine.current = null; setOn(false); setRunning(false); remember(false); return; }
    start(); remember(true);
  };
  const label = on ? (running ? 'on' : 'blocked') : 'off';
  return (
    <button type="button" className="s01-lang s03-sound" data-shown={shown} data-state={label} aria-pressed={on && running} aria-label={label === 'blocked' ? LABEL[lang].blocked : NAME[lang]} onClick={toggle}>
      <svg className="s03-sound-icon" viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
        <path d="M3.5 9.2h3.6L12 5.4v13.2L7.1 14.8H3.5z" />
        <g className="s03-sound-waves"><path d="M15.4 9.3a4 4 0 0 1 0 5.4" /><path d="M17.9 6.9a7.4 7.4 0 0 1 0 10.2" /></g>
        <g className="s03-sound-mute"><path d="M15.5 9.5l5 5" /><path d="M20.5 9.5l-5 5" /></g>
      </svg>
      <span className="s03-sound-word">{LABEL[lang][label]}</span>
    </button>
  );
}
