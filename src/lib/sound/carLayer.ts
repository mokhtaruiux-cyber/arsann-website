/** Scene 04 sound, made in the browser (no recordings to download): an electric car, so no engine note, only what an EV really makes —
 *  a soft motor whine that rises with speed, tyre and road roar, air rush at speed — plus the city around it (a low traffic bed and
 *  other cars passing by) and the echo of the garage once the car is past the barrier. Inside the cabin everything outside is muffled.
 *  Speed comes from the film itself (carAudio.speed) scaled by how fast the visitor scrolls the film: stop scrolling and the car stops. */
import { carAudio } from '@/lib/scene04/carAudio';
import { feature } from '@/lib/engine/features';

const LEVEL = { motor: 0.05, tyre: 0.5, air: 0.12, city: 0.32, pass: 0.22, reverb: 0.35 };

function noise(ctx: AudioContext, seconds: number, brown: boolean) {
  const n = Math.floor(ctx.sampleRate * seconds), b = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c); let last = 0;
    for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; if (brown) { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; } else d[i] = w; }
    // fade the ends into each other so the loop has no click
    const f = Math.floor(ctx.sampleRate * 0.05); for (let i = 0; i < f; i++) { const k = i / f; d[i] = d[i] * k + d[n - f + i] * (1 - k); }
  }
  return b;
}

function room(ctx: AudioContext, seconds = 1.6) {   // concrete car park: dense early echoes, ~1.6 s tail
  const n = Math.floor(ctx.sampleRate * seconds), b = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3.2); }
  return b;
}

export function createCarLayer(ctx: AudioContext, out: AudioNode) {
  const bus = ctx.createGain(); bus.gain.value = 0; bus.connect(out);
  const cabin = ctx.createBiquadFilter(); cabin.type = 'lowpass'; cabin.frequency.value = 16000; cabin.Q.value = 0.5; cabin.connect(bus);
  const dry = ctx.createGain(); dry.connect(cabin);
  const verb = ctx.createConvolver(); verb.buffer = room(ctx); const wet = ctx.createGain(); wet.gain.value = 0;
  const dark = ctx.createBiquadFilter(); dark.type = 'lowpass'; dark.frequency.value = 2200;   // concrete echo is dark, not hissy
  dry.connect(verb).connect(dark).connect(wet).connect(cabin);
  const loop = (buffer: AudioBuffer) => { const s = ctx.createBufferSource(); s.buffer = buffer; s.loop = true; s.start(0, Math.random() * buffer.duration); return s; };
  const brown = noise(ctx, 6, true), white = noise(ctx, 4, false);

  // tyres on asphalt: brown noise, brighter as speed rises
  const tyreF = ctx.createBiquadFilter(); tyreF.type = 'lowpass'; tyreF.frequency.value = 200; const tyre = ctx.createGain(); tyre.gain.value = 0;
  loop(brown).connect(tyreF).connect(tyre).connect(dry);
  // air rush
  const airF = ctx.createBiquadFilter(); airF.type = 'bandpass'; airF.frequency.value = 1800; airF.Q.value = 0.6; const air = ctx.createGain(); air.gain.value = 0;
  loop(white).connect(airF).connect(air).connect(dry);
  // electric motor whine: a few close harmonics, band-limited
  const motor = ctx.createGain(); motor.gain.value = 0; const motorF = ctx.createBiquadFilter(); motorF.type = 'bandpass'; motorF.Q.value = 3; motor.connect(motorF).connect(dry);
  const oscs = [[1, 1], [2.004, 0.35], [3.01, 0.12]].map(([k, g]) => { const o = ctx.createOscillator(), a = ctx.createGain(); o.type = 'sine'; o.frequency.value = 150 * k; a.gain.value = g; o.connect(a).connect(motor); o.start(); return [o, k] as const; });
  // the city: a low traffic bed (heard more from above, less in the garage)
  const cityF = ctx.createBiquadFilter(); cityF.type = 'lowpass'; cityF.frequency.value = 700; const city = ctx.createGain(); city.gain.value = 0;
  loop(brown).connect(cityF).connect(city).connect(cabin);
  // cars passing by now and then, left to right or right to left
  let nextPass = ctx.currentTime + 2;
  const pass = (level: number) => {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), p = ctx.createStereoPanner(), t = ctx.currentTime, d = 2.2 + Math.random() * 1.6, dir = Math.random() < 0.5 ? -1 : 1;
    s.buffer = brown; f.type = 'bandpass'; f.Q.value = 0.9;
    f.frequency.setValueAtTime(380, t); f.frequency.linearRampToValueAtTime(950, t + d * 0.5); f.frequency.linearRampToValueAtTime(420, t + d);   // closer = brighter, then the pitch drops as it goes
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(level, t + d * 0.5); g.gain.linearRampToValueAtTime(0, t + d);
    p.pan.setValueAtTime(-0.8 * dir, t); p.pan.linearRampToValueAtTime(0.8 * dir, t + d);
    s.connect(f).connect(g).connect(p).connect(cabin); s.start(t, Math.random() * 3); s.stop(t + d + 0.1);
  };

  let lastFrame = carAudio.frame, lastT = performance.now(), rate = 0; const gate = feature('audiogate');
  // ARS-185 (?p10=-soundbed: off): when the reader stops, the car's own sound settles over about a second (it still stops: it is the
  // scroll's sound) and the garage keeps the city's hum at 0.7 instead of a quarter of it, so a still garage is not silent (Realme:
  // -44 dB still against -27 to -32 dB in the other chapters, results/phone-sound-before.json)
  const bed = feature('soundbed'), GARAGE_BED = bed ? 0.7 : 0.25;
  return {
    /** presence: 0..1 how much of the car scene is on screen. Call once per animation frame. */
    update(presence: number) {
      const now = ctx.currentTime, ms = performance.now(), dt = Math.max(1, ms - lastT) / 1000; lastT = ms;
      const df = Math.abs(carAudio.frame - lastFrame); lastFrame = carAudio.frame;
      const goal = df / dt; rate += (goal - rate) * Math.min(1, dt * (bed && goal < rate ? 1.4 : 6));   // film frames per second the visitor is scrolling through (ARS-185: eases down, comes up at once)
      const v = carAudio.speed * Math.min(1.6, rate / 24);                  // perceived car speed, m/s
      const inside = carAudio.gap < 3 ? 1 : 0, garage = carAudio.garage, high = Math.min(1, Math.max(0, (carAudio.height - 15) / 60));
      const near = 1 / (1 + Math.max(0, carAudio.gap - 3) / 10);           // the car's own sounds fade as the camera pulls away from it
      const k = Math.min(1, v / 16);
      if (gate && ctx.state !== 'running') return;   // ARS-122 W9: no automation queued while the context is suspended (features.ts audiogate)
      bus.gain.setTargetAtTime(carAudio.ready ? presence : 0, now, 0.3);
      tyre.gain.setTargetAtTime(LEVEL.tyre * k * near * (garage ? 0.7 : 1), now, 0.12); tyreF.frequency.setTargetAtTime(180 + 900 * k, now, 0.15);
      air.gain.setTargetAtTime(LEVEL.air * k * k * near, now, 0.15);
      motor.gain.setTargetAtTime(LEVEL.motor * Math.min(1, v / 4) * near * (inside ? 0.7 : 1), now, 0.1);
      const base = 150 + v * 30; motorF.frequency.setTargetAtTime(base * 1.4, now, 0.1); for (const [o, m] of oscs) o.frequency.setTargetAtTime(base * m, now, 0.1);
      city.gain.setTargetAtTime(LEVEL.city * (0.55 + 0.45 * high) * (garage ? GARAGE_BED : 1), now, 0.4); cityF.frequency.setTargetAtTime(garage ? 300 : 700 + 500 * high, now, 0.4);
      wet.gain.setTargetAtTime(garage ? LEVEL.reverb : 0, now, 0.4);
      cabin.frequency.setTargetAtTime(inside ? 1100 : 16000, now, 0.25);
      if (presence > 0.3 && !garage && now > nextPass) { pass(LEVEL.pass * (0.6 + 0.4 * Math.random()) * (high ? 0.6 : 1)); nextPass = now + 3 + Math.random() * 5; }
    },
  };
}
