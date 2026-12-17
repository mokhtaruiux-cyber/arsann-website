/** ARS-175 (master plan §47.10): anonymous technical measurements for the controlled beta (owner's brief "Hybrid Engine Expansion and
 *  Live User Testing Release", §9). Loaded only by a beta build: NEXT_PUBLIC_BETA_METRICS is the collector's URL (deploy/beta/README.md);
 *  the published site is built without it and never loads this file.
 *
 *  One record per visit, sent with navigator.sendBeacon (text/plain, no cookies) when the page is hidden or closed, after the first ten
 *  seconds and at most every two minutes while it is in use; each send carries the whole record and a sequence number (the collector keeps
 *  the last). What it holds:
 *    - the presentation configuration (A/B/C), what the desert and the city were shown as, and why;
 *    - the browser and operating-system family with their major version, phone or not, portrait or not, the pixel ratio and memory in coarse
 *      steps; the device's capability tier from the engine's own benchmark (strong / medium / weak / very weak / not measured, with the
 *      rounded score, to calibrate the provisional limits); the film
 *      codec this browser decodes;
 *    - per scene reached: when it was first reached, the time spent, page frames drawn, frames slower than 50 ms and 100 ms, the time
 *      held at its gate ("Preparing the scene");
 *    - WebGL context losses, the "Continuing without 3D" note, the static page, and whether the story went on after a loss;
 *    - film and still errors and gate time-outs (lib/beta/note.ts), resources that failed to load;
 *    - bytes transferred by kind (films, stills, models, code, other); Core Web Vitals where the browser reports them (LCP, CLS, INP,
 *      FCP, TTFB); the last scene reached.
 *  Never: names, e-mail, location, the address the visitor came from, cookies, or any identifier that outlives the page (the visit id is
 *  random per page load). The collector must not store IP addresses. A browser that sends Do Not Track or Global Privacy Control sends
 *  nothing. NEXT_PUBLIC_BETA_METRICS_SAMPLE (0-1, default 1) sends only that share of visits.
 *
 *  Cost to the engine: one requestAnimationFrame callback (a subtraction and a few counters), a 250 ms check of two DOM elements, and the
 *  browser's own performance observers. Nothing is measured by drawing. */
import { presentation, PRESENT_LIMITS } from '@/lib/engine/presentation';
import { currentScene, liveScenes } from '@/lib/story/nav';
import { asset } from '@/lib/asset';
import { notes } from './note';

type SceneRec = { n: number; first: number; ms: number; frames: number; slow50: number; slow100: number; holdMs: number; holds: number };

const URL_ = process.env.NEXT_PUBLIC_BETA_METRICS ?? '';
const SAMPLE = Math.min(1, Math.max(0, Number(process.env.NEXT_PUBLIC_BETA_METRICS_SAMPLE ?? '1') || 0));

function envInfo() {
  const ua = navigator.userAgent, m = (re: RegExp) => ua.match(re)?.[1] ?? null;
  const touchMac = /Macintosh/.test(ua) && navigator.maxTouchPoints > 1;
  const os = /iPhone|iPad|iPod/.test(ua) || touchMac ? 'iOS' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /CrOS/.test(ua) ? 'ChromeOS' : /Macintosh/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : 'other';
  const osMajor = os === 'iOS' ? m(/OS (\d+)_/) ?? m(/Version\/(\d+)/) : os === 'Android' ? m(/Android (\d+)/) : null;
  const [browser, major] = /SamsungBrowser\/(\d+)/.test(ua) ? ['Samsung Internet', m(/SamsungBrowser\/(\d+)/)] : /EdgA?\/(\d+)/.test(ua) ? ['Edge', m(/EdgA?\/(\d+)/)]
    : /OPR\/(\d+)/.test(ua) ? ['Opera', m(/OPR\/(\d+)/)] : /(?:Firefox|FxiOS)\/(\d+)/.test(ua) ? ['Firefox', m(/(?:Firefox|FxiOS)\/(\d+)/)]
    : /CriOS\/(\d+)/.test(ua) ? ['Chrome', m(/CriOS\/(\d+)/)] : /Chrome\/(\d+)/.test(ua) ? ['Chrome', m(/Chrome\/(\d+)/)]
    : /Version\/(\d+).*Safari/.test(ua) ? ['Safari', m(/Version\/(\d+)/)] : ['other', null];
  const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
  return { browser, browserMajor: major ? +major : null, os, osMajor: osMajor ? +osMajor : null, phone: matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 600,
    portrait: innerHeight > innerWidth, dpr: Math.round(devicePixelRatio * 2) / 2, memGB: mem ? (mem >= 8 ? 8 : mem >= 4 ? 4 : mem >= 2 ? 2 : 1) : null };
}

// the engine's own limits (lib/engine/presentation.ts): below carLive the car world runs live, below desertLive the desert; 'very weak' is
// past the vivo V23e's measured 13.5-21.8. The score itself is kept, rounded, to calibrate these provisional limits (master plan §47.1).
const tierOf = (score: number | null | undefined) => score == null ? 'not measured' : score < PRESENT_LIMITS.carLive ? 'strong' : score < PRESENT_LIMITS.desertLive ? 'medium' : score < 25 ? 'weak' : 'very weak';
const roundScore = (score: number | null | undefined) => score == null ? null : score < 10 ? Math.round(score * 10) / 10 : Math.round(score);
const kindOf = (u: string) => u.includes('/film/') ? 'film' : u.includes('/stills/') || u.includes('/posters/') ? 'stills' : u.includes('/models/') || u.includes('/data/') ? 'models' : u.includes('/_next/') ? 'code' : 'other';

/** Start measuring this visit; returns the stop function. Does nothing without a collector, with Do Not Track or GPC, or outside the sample. */
export function startTelemetry(lang: string): () => void {
  const nav = navigator as Navigator & { globalPrivacyControl?: boolean };
  if (!URL_ || nav.doNotTrack === '1' || nav.globalPrivacyControl || Math.random() >= SAMPLE) return () => {};
  const t0 = performance.now(), ms = () => Math.round(performance.now() - t0);
  const visit = crypto.randomUUID?.() ?? `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`;
  const scenes: Record<string, SceneRec> = {};
  const rec = {
    v: 1, kind: 'visit', visit, seq: 0, lang, build: '', hour: new Date().toISOString().slice(0, 13), env: envInfo(),
    config: null as null | { c: string; desert: string; city: string; why: string; tier: string; score: number | null; codec: string | null },
    scenes, last: null as string | null, lastN: 0, completed: false,
    gl: { lost: 0, noGlNote: false, staticPage: false, afterLoss: [] as string[] },
    failed: [] as string[], net: {} as Record<string, number>, vitals: {} as Record<string, number>, notes: [] as unknown[], durMs: 0,
  };
  void fetch(asset('/version.json'), { cache: 'no-store' }).then(r => r.json()).then((v: { sha?: string }) => { rec.build = (v.sha ?? '').slice(0, 7); }).catch(() => {});
  try { performance.setResourceTimingBufferSize(2000); } catch { /* older browsers */ }

  let scene: string | null = null, lossAt = -1;
  const sceneRec = (id: string) => scenes[id] ??= { n: liveScenes().find(s => s.id === id)?.n ?? 0, first: ms(), ms: 0, frames: 0, slow50: 0, slow100: 0, holdMs: 0, holds: 0 };

  // frame pacing: the interval between the browser's animation frames while the page is visible (page FPS, not film frames)
  let raf = 0, prev = 0;
  const tick = (now: number) => { raf = requestAnimationFrame(tick); const dt = now - prev; prev = now;
    if (document.hidden || dt <= 0 || dt > 1000 || !scene) return;
    const s = sceneRec(scene); s.frames++; s.ms += dt; if (dt > 50) s.slow50++; if (dt > 100) s.slow100++; };
  raf = requestAnimationFrame(t => { prev = t; raf = requestAnimationFrame(tick); });

  // scene, gate and fallback state, four times a second
  let holding = false;
  const poll = setInterval(() => {
    const id = currentScene(); if (id && id !== scene) { scene = id; const s = sceneRec(id); if (s.n > rec.lastN) { rec.lastN = s.n; rec.last = id; } if (lossAt >= 0 && !rec.gl.afterLoss.includes(id)) rec.gl.afterLoss.push(id); }
    const live = liveScenes(); rec.completed = !!live.length && rec.lastN === live[live.length - 1].n;
    const hold = document.querySelector('.scene-hold:not([data-still])'); if (hold && scene) { const s = sceneRec(scene); s.holdMs += 250; if (!holding) s.holds++; } holding = !!hold;
    if (document.querySelector('.scene-hold[data-still]')) rec.gl.noGlNote = true;
    if (document.querySelector('.s01-static')) rec.gl.staticPage = true;
    if (!rec.config) { const p = presentation(); if (p) rec.config = { c: p.config, desert: p.desert, city: p.city, why: p.why.slice(0, 120), tier: tierOf(p.signals?.score), score: roundScore(p.signals?.score), codec: p.signals?.decodes.s04?.split('-')[0] ?? null }; }
  }, 250);

  const onLoss = () => { rec.gl.lost++; if (lossAt < 0) lossAt = ms(); };
  document.addEventListener('webglcontextlost', onLoss, true);
  const onError = (e: Event) => { const t = e.target as HTMLElement & { src?: string; href?: string }; const u = t?.src || t?.href; if (u && rec.failed.length < 20) rec.failed.push(`${kindOf(u)}: ${u.split('/').slice(-2).join('/').slice(0, 60)}`); };
  window.addEventListener('error', onError, true);

  // Core Web Vitals and paint, from the browser's own observers (each where supported)
  const obs: PerformanceObserver[] = [];
  const observe = (type: string, f: (l: PerformanceEntryList) => void, extra: Record<string, unknown> = {}) => { try { const o = new PerformanceObserver(l => f(l.getEntries())); o.observe({ type, buffered: true, ...extra } as PerformanceObserverInit); obs.push(o); } catch { /* not supported */ } };
  observe('largest-contentful-paint', l => { const e = l.at(-1); if (e) rec.vitals.lcp = Math.round(e.startTime); });
  observe('layout-shift', l => { for (const e of l as (PerformanceEntry & { value: number; hadRecentInput: boolean })[]) if (!e.hadRecentInput) rec.vitals.cls = +((rec.vitals.cls ?? 0) + e.value).toFixed(4); });
  observe('event', l => { for (const e of l as (PerformanceEntry & { interactionId?: number })[]) if (e.interactionId) rec.vitals.inp = Math.max(rec.vitals.inp ?? 0, Math.round(e.duration)); }, { durationThreshold: 40 });
  observe('paint', l => { const e = l.find(x => x.name === 'first-contentful-paint'); if (e) rec.vitals.fcp = Math.round(e.startTime); });
  const navE = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined; if (navE) rec.vitals.ttfb = Math.round(navE.responseStart);

  let lastSent = 0;
  const send = () => {
    rec.seq++; rec.durMs = ms(); rec.notes = notes().slice(0, 40);
    const net: Record<string, number> = { requests: 0, failed: 0 };
    for (const e of performance.getEntriesByType('resource') as (PerformanceResourceTiming & { responseStatus?: number })[]) {
      const k = kindOf(e.name); net[k] = (net[k] ?? 0) + (e.transferSize || 0); net.requests++; if ((e.responseStatus ?? 0) >= 400) net.failed++; }
    for (const k of Object.keys(net)) if (!['requests', 'failed'].includes(k)) net[k] = Math.round(net[k] / 1024);   // KB
    rec.net = net; lastSent = ms();
    const body = JSON.stringify(rec);
    try { if (!navigator.sendBeacon?.(URL_, new Blob([body], { type: 'text/plain' }))) void fetch(URL_, { method: 'POST', body, keepalive: true, mode: 'no-cors', headers: { 'Content-Type': 'text/plain' } }).catch(() => {}); } catch { /* never disturb the page */ }
  };
  const first = setTimeout(send, 10_000);
  const periodic = setInterval(() => { if (!document.hidden && ms() - lastSent > 120_000) send(); }, 30_000);
  const onHide = () => { if (document.visibilityState === 'hidden') send(); };
  document.addEventListener('visibilitychange', onHide); window.addEventListener('pagehide', send);

  return () => { cancelAnimationFrame(raf); clearInterval(poll); clearInterval(periodic); clearTimeout(first); obs.forEach(o => o.disconnect());
    document.removeEventListener('webglcontextlost', onLoss, true); window.removeEventListener('error', onError, true);
    document.removeEventListener('visibilitychange', onHide); window.removeEventListener('pagehide', send); };
}
