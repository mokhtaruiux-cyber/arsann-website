'use client';
import { useEffect, useRef } from 'react';
import { readiness } from '@/lib/engine/readiness';
import { overrides, registry } from '@/lib/engine/registry';
import { onLibraryReady } from '@/lib/materials/library';
import { scheduler } from '@/lib/engine/scheduler';
import { adaptiveDpr } from '@/lib/engine/adaptiveDpr';
import { quality } from '@/lib/perf/quality';
import { perf, PERF_BUILD } from '@/lib/perf/flags';
import { scene02Progress, scene03Progress, scene04Progress, storyProgress } from '@/lib/scene01/progress';
import { carGone, corridor, darkness, scale, sectors } from '@/lib/scene01/scale';
import type { CarScene } from '@/lib/scene04/carScene';
import { CAR_STILLS, carFiles, prefetchCar } from '@/lib/scene04/carFiles';
import type { Lang } from '@/content/scene01';
import { handoff } from '@/lib/engine/handoff';
import { carAudio } from '@/lib/scene04/carAudio';
import { backendFor, filmOnly, filmVariantAsked, webglGone } from '@/lib/engine/backend';
import { gfx } from '@/lib/engine/stability';
import type { FilmPlayer } from '@/lib/film/filmPlayer';
import { feature } from '@/lib/engine/features';
import { CITY } from '@/lib/film/city';
import type { CityChain } from '@/lib/film/cityChain';

/** Overview labels, drawn as page text over the 3D city (same look as the Earth's city labels). Arabic wording awaits owner review. */
const CAR_LABELS: Record<string, { en: string; ar: string; wrap?: boolean }> = {
  'OFFICE TOWER': { en: 'Office tower', ar: 'برج المكاتب' },
  'HOTEL VALET': { en: 'Hotel valet', ar: 'صفّ سيارات الفندق' },
  'HOSPITAL': { en: 'Hospital', ar: 'المستشفى' },
  'STREET METERS': { en: 'Street meters', ar: 'عدّادات الشوارع' },
  'CAR PARK': { en: 'Car park', ar: 'موقف السيارات' },
  // Scene 05 Paid parking: device labels at the Blender label points (Arabic drafted, awaits owner/PM review)
  'Bay sensor': { en: 'Bay sensor', ar: 'حسّاس الموقف' },
  'Guidance': { en: 'Guidance', ar: 'لوحة الإرشاد' },
  'CCTV': { en: 'CCTV', ar: 'كاميرا مراقبة' },
  'ANPR': { en: 'ANPR', ar: 'قارئ اللوحات' },
  'Barrier 02': { en: 'Barrier 02', ar: 'الحاجز 02' },
  'Pay station': { en: 'Pay station', ar: 'محطة الدفع' },
  'EV charger': { en: 'EV charger', ar: 'شاحن كهربائي' },
  'EV bays': { en: 'EV bays', ar: 'مواقف الشحن' },
  // Scene 09 Valet (Arabic drafted, awaits owner/PM review)
  'Valet podium': { en: 'Valet podium', ar: 'منصة خدمة صفّ السيارات' },
  'Key cabinet': { en: 'Key cabinet', ar: 'خزانة المفاتيح' },
  'Drop-off': { en: 'Drop-off', ar: 'نقطة التسليم' },
  // Scene 10 On-street (Arabic drafted, awaits owner/PM review)
  'Street sensor': { en: 'Bay sensor', ar: 'حسّاس الموقف' },
  'Pay meter': { en: 'Pay meter', ar: 'عدّاد الدفع' },
  'Street guidance': { en: 'Guidance', ar: 'لوحة الإرشاد' },
  'EV on-street': { en: 'EV · On-street', ar: 'شحن على الشارع' },
  // Scene 11 Steam wash (Arabic drafted, awaits owner/PM review)
  'Steam bay': { en: 'Steam wash', ar: 'الغسيل بالبخار' },
  'Steam unit': { en: 'Steam unit', ar: 'وحدة البخار' },
  'Wash status': { en: 'Wash status', ar: 'حالة الغسيل' },
  // Scene 12 One operating system: the service sites under the data layer's rings (ARS-143; Arabic drafted, awaits owner/PM review)
  'Paid parking': { en: 'Paid parking', ar: 'المواقف المدفوعة' },
  'EV charging': { en: 'EV charging', ar: 'شحن المركبات' },
  'Valet': { en: 'Valet', ar: 'صفّ السيارات' },
  'On-street': { en: 'On-street', ar: 'المواقف على الشارع' },
  'Steam wash': { en: 'Steam wash', ar: 'الغسيل بالبخار' },
  // Scene 13 App: the garage the app picks (ARS-144; Arabic drafted, awaits owner/PM review)
  'Al Andalus Tower P2': { en: 'Al Andalus Tower · P2', ar: 'برج الأندلس · P2', wrap: true },   // phones: the level on a second line (site.css .s04-l2)
  // Scene 15 Sectors: one place per sector, in route order (ARS-146; Arabic drafted, awaits owner/PM review)
  'Entertainment': { en: 'Entertainment', ar: 'الترفيه' },
  'Business districts': { en: 'Business districts', ar: 'مناطق الأعمال' },
  'Public parking': { en: 'Public parking', ar: 'المواقف العامة' },
  'Healthcare': { en: 'Healthcare', ar: 'الرعاية الصحية' },
  'Residential': { en: 'Residential', ar: 'السكنية' },
  'Hospitality': { en: 'Hospitality', ar: 'الضيافة' },
  'Retail': { en: 'Retail', ar: 'التجزئة' },
  'Events': { en: 'Events', ar: 'الفعاليات' },
};
/** Scene 12 site labels sit close together under the panels: each has a preferred side and takes the other one when its side is taken.
 *  Labels not listed keep the earlier rule (right, or left at the screen edge), so Scenes 04-11 place their labels exactly as before. */
const SIDE: Record<string, 'L' | 'R'> = { 'Paid parking': 'R', 'EV charging': 'R', 'Valet': 'R', 'On-street': 'L', 'Steam wash': 'R', 'Al Andalus Tower P2': 'L' };
const paid = storyProgress('paid');
const laterProgress = (id: string) => storyProgress(id).ref.current;
type R = { l: number; t: number; r: number; b: number };
const hit = (a: R, b: R) => a.l < b.r && a.r > b.l && a.t < b.b && a.b > b.t;

const ss = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const HANDOFF = .08;   // the desert cross-fades into the car over the first share of Scene 04
/** ARS-162: with Scene 04 as film, the live car world (for Scene 05) is prepared from just after the cross-fade (the desert no longer draws),
 *  paced by the reader; from PACE_DUE on (or past Scene 04) it goes at full pace. A paused reader lets it work after IDLE_MS; a step never
 *  waits more than STEP_MAX_MS, so a reader who scrolls without pause still gets it ready. */
const PACE_START = HANDOFF + .02, PACE_DUE = .8, IDLE_MS = 250, STEP_MAX_MS = 4000;

/** Scene 04: the 10-second car film as a live 3D scene scrubbed by scroll. Its files download in the background into the browser
 *  store once the story has started; the 3D scene is built when the desert is up. Still pictures stand in until it is ready. */
export function Scene04CarLive({ onError, lang }: { onError: () => void; lang: Lang }) {
  const box = useRef<HTMLDivElement>(null); const list = useRef<HTMLUListElement>(null);
  useEffect(() => {
    const el = box.current; if (!el) return;
    const canvas = document.createElement('canvas'); canvas.style.cssText = 'width:100%;height:100%;display:block'; el.prepend(canvas);
    const still = document.createElement('img'); still.alt = ''; still.decoding = 'async'; still.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:none'; canvas.after(still);
    const abort = new AbortController();
    const stills = new Map<number, string>(); let wanted = -1;
    let car: CarScene | null = null, started = false, dirty = false, q = scene04Progress.ref.current, vis = 0, looked = overrides.version, libraryReady = 0;
    const offLibrary = onLibraryReady(() => { libraryReady++; });   // ARS-199 (on by default, ?p12=-materials: off): the maps blend in once loaded   // looked: ARS-199, the Studio controls last drawn
    // ARS-155 (prototype, ?film=s04): Scene 04 drawn by its pre-rendered film (lib/film); the live car world then loads only for Scene 05
    // onwards, once the reader is FILM_LIVE_AT into Scene 04 (?filmlive=<0-1>|never), and takes over at Scene 05's first frame
    const FILM = backendFor('s04') === 'film', PACED = FILM && feature('pacedcar');
    // ARS-173 (master plan §47.6): 'still' (no safe live world and no film here): every city scene as its own still pictures. With the
    // films alone (configuration B or C) the city plays scene by scene, one film per scene (lib/film/cityChain.ts), each scene without a film
    // showing its own stills; ?p9=-cityfilm gives back ARS-171 (Scene 04's last frame under Scenes 05-16)
    const STILL = backendFor('s04') === 'still', CHAIN = STILL || (FILM && filmOnly() && feature('cityfilm'));
    gfx.setFilm(FILM || STILL);
    // ARS-162: ?film=s04-only (or ?filmlive=never): the film alone, no live car world at all; Scene 05 then never waits for one
    const liveAt = (() => { const v = new URLSearchParams(location.search).get('filmlive'); if (STILL || (FILM && (filmOnly() || v === 'never'))) return Infinity; return v ? Number(v) : PACED ? PACE_START : 0.5; })();
    if ((FILM || STILL) && liveAt === Infinity) readiness.mark('carLive');
    let lastWant = -1, lastMove = 0, trimmed = false;
    const due = () => !filmOwns() || pastS04() || q >= PACE_DUE, idle = () => performance.now() - lastMove > IDLE_MS;
    /** ARS-162 (?p6=-pacedcar): between two steps of the live world's preparation, wait while the reader scrolls the film */
    const pace = () => new Promise<void>(done => { const t0 = performance.now();
      const tick = () => { if (abort.signal.aborted || due() || idle() || performance.now() - t0 > STEP_MAX_MS) done(); else setTimeout(tick, 50); }; tick(); });
    const mayWarm = () => !PACED || due() || idle();
    let film: FilmPlayer | null = null, filmMaking = false, chain: CityChain | null = null;
    const makeFilm = () => { if (film || chain || filmMaking) return; filmMaking = true;
      if (CHAIN) { void import('@/lib/film/cityChain').then(({ createCityChain }) => { if (abort.signal.aborted) return;
        chain = createCityChain(el, { films: FILM, asked: filmVariantAsked(),
          onPaint: () => { dirty = true; if (!filmShown) { filmShown = true; readiness.mark('car'); } show(); },
          onReady: i => { if (i > 0) readiness.mark(`city:${CITY[i].scene}`); } });
        Object.defineProperty(window, '__film', { configurable: true, get: () => chain?.current() ?? null }); Object.assign(window, { __city: chain }); if (process.env.NODE_ENV !== 'production' || PERF_BUILD) Object.assign(window, { __carAudio: carAudio }); dirty = true; }); return; }
      void import('@/lib/film/filmPlayer').then(({ createFilmPlayer }) => { if (abort.signal.aborted) return;
        film = createFilmPlayer(el, '/film/s04', { asked: filmVariantAsked(), onIndex: () => film?.show(filmAt(film)), onFrame: () => { dirty = true; if (!filmShown) { filmShown = true; readiness.mark('car'); } show(); } });
        Object.assign(window, { __film: film }); dirty = true;
        // ARS-165: without WebGL there is no live scene to fall back on: a film that cannot play gives Scene 04's picture sequence
        void film.prepare().then(ok => { if (!ok && !abort.signal.aborted && webglGone()) onError(); }); }); };
    let filmShown = false;
    const pastS04 = () => paid.ref.current > 0;
    /** the film owns the picture: always inside Scene 04, and after it until the live scene is ready */
    const filmOwns = () => CHAIN ? !!chain : FILM && !!film && (!pastS04() || !car);
    const filmFrame = () => Math.max(0, (q - HANDOFF) / (1 - HANDOFF)) * 239;
    // until the live scene is ready, show the still picture nearest to the current position
    const standIn = async () => {
      if (FILM || STILL) return;   // the film (or the city's stills) is the stand-in
      const at = CAR_STILLS.reduce((a, b) => Math.abs(b - filmFrame()) < Math.abs(a - filmFrame()) ? b : a);
      if (car || at === wanted) return; wanted = at;
      try {
        if (!stills.has(at)) { const blob = await (await carFiles()).file(`still/${at}.webp`); if (abort.signal.aborted) return; if (!stills.has(at)) stills.set(at, URL.createObjectURL(blob)); }
        if (!car && wanted === at) { still.src = stills.get(at)!; still.style.display = 'block'; show(); }
      } catch { wanted = -1; /* no picture: the desert stays until the scene is ready */ }
    };
    // ARS-095: while the car fully covers the screen, the desert and the Earth below it are hidden (data-car-cover on <html>), so a phone
    // composites one canvas instead of three, and a car frame that is ever missing shows nothing instead of the horse scene underneath.
    const root = document.documentElement;
    // ARS-145: in Scene 14 the car goes once the dark layer covers it (carGone); the Earth below takes its place.
    // ARS-146: it comes back in Scene 15 once the dark covers the Earth again (Scene 15's film, the city from high above)
    const show = () => { vis = carGone() ? 0 : ss(0, HANDOFF, q); const on = (car || still.src || filmShown) && vis > 0; el.style.opacity = String(on ? vis : 0); el.style.visibility = on ? 'visible' : 'hidden';
      handoff.carFading = (!!car || filmShown) && vis > 0;   // ARS-120: the desert keeps its last frame while the live car fades in over it
      const cover = on && vis >= 1 && (!!car || filmShown || (still.style.display === 'block' && still.complete));
      if (cover !== ('carCover' in root.dataset)) { if (cover) root.dataset.carCover = ''; else delete root.dataset.carCover; } };
    /** car film 0 … frames-1; Scene 05 continues from the car's last frame through the frames appended after it */
    const frame = () => {
      if (!car) return 0;
      for (let i = car.segments.length - 1; i >= 0; i--) { const s = car.segments[i], p = laterProgress(s.id); if (p > 0) return s.from - 1 + p * (s.to - s.from + 1); }
      return Math.max(0, (q - HANDOFF) / (1 - HANDOFF)) * (car.frames - 1);
    };
    const tags = new Map<string, HTMLElement>(); list.current?.querySelectorAll<HTMLElement>('[data-place]').forEach(e => tags.set(e.dataset.place!, e));
    let excl: R[] = [], tick = 0;
    const placeLabels = () => {
      if (!car && !filmOwns()) return;
      const W = el.clientWidth, H = el.clientHeight;
      if ((tick++ & 3) === 0) { excl = []; document.querySelectorAll('.s01-header, .s03-ui, .s03-block[style*="visible"] > *, .s12-panels[style*="visible"] > *, .s13-phone[style*="visible"], .s15-ui[style*="visible"] > *').forEach(n => { const b = n.getBoundingClientRect(); if (b.width) excl.push({ l: b.left - 8, t: b.top - 8, r: b.right + 8, b: b.bottom + 8 }); }); }
      const placed: R[] = [], fadeOut = darkness();   // ARS-145: the labels go into the dark with the garage (ARS-146: and come out of it in Scene 15)
      const off = chain ? new Set(tags.keys()) : null;   // ARS-173: a still or a scene's film lists only its own labels: the others go out
      for (const p of chain ? chain.labels() : filmOwns() ? film!.labels() : car!.labels(W, H)) {
        const e = tags.get(p.name); if (!e) continue; off?.delete(p.name);
        const span = e.querySelector('span') as HTMLElement; const w = span.offsetWidth + 22, h = span.offsetHeight;
        const box = (L: boolean): R => L ? { l: p.x - w, r: p.x + 4, t: p.y - h / 2, b: p.y + h / 2 } : { l: p.x - 4, r: p.x + w, t: p.y - h / 2, b: p.y + h / 2 };
        const free = (q: R) => !placed.some(o => hit(o, q)) && !excl.some(o => hit(o, q));
        const fits = (L: boolean) => L ? p.x - w >= 12 : p.x + w <= W - 12, pref = SIDE[p.name];
        let left = pref ? (fits(pref === 'L') ? pref === 'L' : fits(pref !== 'L') ? pref !== 'L' : p.x > W - p.x) : p.x + w > W - 12, r = box(left);   // neither side fits: the side with more room
        const seen = p.on > 0 && p.x > 8 && p.x < W - 8 && p.y > 8 && p.y < H - 8;
        let ok = seen && free(r);
        if (!ok && seen && pref && fits(!left) && free(box(!left))) { left = !left; r = box(left); ok = true; }
        e.dataset.side = left ? 'L' : 'R';
        if (ok) { placed.push(r); e.style.transform = `translate3d(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px, 0)`; }
        e.style.opacity = ok ? String(p.on * (1 - fadeOut)) : '0';
      }
      off?.forEach(n => { tags.get(n)!.style.opacity = '0'; });
    };
    let sharp: ReturnType<typeof adaptiveDpr> | null = null;   // ARS-072: phones lower sharpness (not detail) if the city cannot hold ~45 fps
    // A canvas is cleared whenever its size changes. Draw again in the same task, so the cleared buffer is never what the screen shows
    // (phones resize on every address-bar move, and adaptiveDpr changes the pixel ratio right after a render).
    const redraw = () => { if (car && vis > 0) { car.render(frame(), scheduler.ambient()); placeLabels(); } else dirty = true; };
    let warming = true;   // ARS-095: upload the scene to the GPU a little per frame before and while it plays (carScene warmStep)
    // ARS-111: a built scene waits here, with its still picture on screen, until the warm-up has caught up (at most 1.5 s, ARS-116). On a phone the
    // build often ends while the reader already waits at the scroll gate, and the first live frame then uploaded the whole view at once (0.45 s).
    let built: CarScene | null = null, builtAt = 0;
    const go = () => {
      if (!built) return; car = built; built = null;
      car.resize(el.clientWidth, el.clientHeight); if (vis > 0 && !filmOwns()) car.render(frame()); dirty = true; still.style.display = 'none'; show(); readiness.mark('car'); readiness.mark('carLive');
      console.info('[scene04] car scene ready', car.timings);
    };
    /** the film frame for the reader's position (ARS-169: also asked as soon as the film's index is in, so a film made mid-scene starts there) */
    const filmAt = (f: FilmPlayer) => pastS04() ? f.frames - 1 : Math.max(0, (q - HANDOFF) / (1 - HANDOFF)) * (Math.max(1, f.frames) - 1);
    /** ARS-173: the reader's car frame without the live world: the same rule as frame() over the city's own scene table */
    const cityFrame = () => { for (let i = CITY.length - 1; i >= 1; i--) { const s = CITY[i], p = laterProgress(s.scene); if (p > 0) return s.from - 1 + p * (s.to - s.from + 1); }
      return Math.max(0, (q - HANDOFF) / (1 - HANDOFF)) * 239; };
    const drawFilm = () => {
      if (chain) { const x = cityFrame(); if (Math.round(x) !== lastWant) { lastWant = Math.round(x); lastMove = performance.now(); }
        chain.update(x); placeLabels(); const a = chain.audio(); if (a) Object.assign(carAudio, { ...a, ready: true }); canvas.style.visibility = 'hidden'; return; }
      if (!film) return;
      const at = filmAt(film);
      if (Math.round(at) !== lastWant) { lastWant = Math.round(at); lastMove = performance.now(); }
      film.show(at); placeLabels();
      const a = film.audio(at); if (a) Object.assign(carAudio, { frame: film.carFrame(at), ...a, ready: true });   // ARS-160: in the car film's frames, whatever the film's density
      film.canvas.style.opacity = '1'; film.canvas.style.visibility = 'visible'; canvas.style.visibility = 'hidden';
    };
    const draw = () => {
      if (FILM && liveAt !== Infinity && (q >= liveAt || pastS04())) void load();   // film only (liveAt Infinity): never, not even past Scene 04
      if (built) { if (mayWarm() && built.warmStep()) warming = false; if (!warming || built.caughtUp() || performance.now() - builtAt > 1500) go(); if (!filmOwns()) return; }
      if (car && warming && mayWarm()) { warming = !car.warmStep(); if (vis > 0) dirty = true; }   // a warm step touches the canvas: draw the real frame after it
      // ARS-162 (?p6=-filmtrim): two scenes past the film, its decoded frames go (coming back decodes again); film only keeps them (its last
      // frame is the picture of the later scenes)
      if (FILM && film && car && feature('filmtrim')) { const far = laterProgress('hardware') > 0; if (far && !trimmed) { film.release(); trimmed = true; } else if (!far) trimmed = false; }
      if (filmOwns()) { if (dirty || !(chain ? chain.settled : film!.settled)) { dirty = false; drawFilm(); } return; }
      if (FILM && film) {   // Scene 05 onwards, live: the film fades out over the first two film frames past its end, over the live picture
        const k = Math.min(1, Math.max(0, (frame() - (film.frames - 1)) / 2)); canvas.style.visibility = 'visible';
        film.canvas.style.opacity = String(1 - k); film.canvas.style.visibility = k >= 1 ? 'hidden' : 'visible';
      }
      if (looked !== overrides.version + libraryReady) { looked = overrides.version + libraryReady; dirty = true; }   // ARS-199: a Studio control changed, or library maps came in
      if (!car || vis <= 0 || !(dirty || car.animating())) return; dirty = false; car.render(frame(), scheduler.ambient()); placeLabels(); scheduler.markRender('car');
      sharp ??= adaptiveDpr(d => { if (!car) return; car.renderer.setPixelRatio(d); car.resize(el.clientWidth, el.clientHeight); redraw(); }, car.renderer.getPixelRatio(), quality().car.floor, 'car'); sharp.frame(); };   // ARS-171: 'car': a slow car world is recorded
    const offFrame = scheduler.add('render', draw, 30, 'car');
    const ro = new ResizeObserver(() => { if (!car) return; car.resize(el.clientWidth, el.clientHeight); redraw(); }); ro.observe(el);
    const offRegistry = registry.register({ id: 'car', label: FILM ? 'Car drive (Scene 04 film, then live three.js)' : 'Car drive (live three.js)',
      // ARS-199: the car world is built after this registration, so its renderer and camera are read when asked (Studio captures, cameras)
      get renderer() { return car?.renderer; }, camera: () => car?.camera ?? null, info: () => chain ? { city: chain.stats() } : filmOwns() ? { film: film!.stats() } : car ? { frame: +frame().toFixed(1), drawCalls: car.renderer.info.render.calls, triangles: car.renderer.info.render.triangles, geometries: car.renderer.info.memory.geometries, textures: car.renderer.info.memory.textures, culled: car.culled(), ...car.timings } : { loading: started } });
    // ARS-161: with ?p6=+recover (default) the page rebuilds itself after a lost context (lib/engine/stability.ts sees every canvas);
    // the earlier rule switched Scene 04 to its picture sequence here
    const lost = (e: Event) => { e.preventDefault(); if (!abort.signal.aborted && !feature('recover')) onError(); };
    canvas.addEventListener('webglcontextlost', lost);
    const load = async () => {
      if (started) return; started = true;
      try {
        const { createCarScene } = await import('@/lib/scene04/carScene');
        const made = await createCarScene(canvas, abort.signal, { onStage: () => { dirty = true; }, pace: PACED ? pace : undefined });
        if (abort.signal.aborted) { made.dispose(); return; }
        if (process.env.NODE_ENV !== 'production' || PERF_BUILD || process.env.NEXT_PUBLIC_STUDIO === '1') Object.assign(window, { __car: made, __carAudio: carAudio });   // dev and diagnostics builds only: inspection hooks (the film recorder reads both)
        built = made; builtAt = performance.now(); made.resize(el.clientWidth, el.clientHeight);
        // ARS-116: the scroll gate opens now, as before ARS-111; the still picture stays up during the warm-up (at most 1.5 s, was 3 s)
        void standIn().then(() => { if (!car && built && still.style.display === 'block' && still.src) readiness.mark('car'); });
        made.complete.catch(err => { if (!abort.signal.aborted) console.warn('[scene04] some car scene detail did not load', err); });
        // ARS-120 item 5 (?p1=-pvs: off): visibility table along the film, applied after every stage and the mirror captures; a stale table is ignored
        // ARS-125 (?p4=-pvsearly: after the mirror captures, as before): as soon as every stage is built. The warm-up and the mirror captures
        // never use the table (it acts only inside the film's own render), so they are unchanged; a first visit stops drawing the whole city
        // through them. If the piece list does not match yet, the table is tried again once everything is complete.
        if (feature('pvs')) { const apply = async () => { const { loadPvs } = await import('@/lib/scene04/pvs'); const p = await loadPvs(made.scene, made.total, made.camera);
            if (p && !abort.signal.aborted) { made.setCull(p); dirty = true; } return !!p; };
          void (feature('pvsearly') ? made.stages.then(apply).then(on => on || made.complete.then(apply)) : made.complete.then(apply)).catch(() => { /* without the table the scene draws everything, as before */ }); }
      } catch (err) { if (!abort.signal.aborted) { console.error('[scene04] live car scene failed, using the image sequence', err); onError(); } }
    };
    // ARS-103: nothing of the car film (12 MB download, gunzip + JSON parse + geometry build, GPU warm-up) may run while the Earth is on screen:
    // it caused the Earth's stutter (0.2-5 s main-thread tasks, audit 2026-12-08). Download once the desert dive starts, build during the horse walk;
    // the scroll gate still holds at the end of the walk (split3) until the car can draw.
    const background = () => { if (perf.on('preload') && scene02Progress.ref.current > 0) void prefetchCar(); };
    const early = () => { if (FILM || STILL) { if (scene02Progress.ref.current > 0.6 || scene03Progress.ref.current > 0) makeFilm(); return; }
      background(); if (scene02Progress.ref.current > 0.6 || scene03Progress.ref.current > 0) void load(); };
    const onP4 = (p: number) => { q = p; dirty = true; if (p > 0) { if (FILM || STILL) makeFilm(); else void load(); void standIn(); } show(); };
    const offReady = readiness.subscribe(early);
    const offLater = ['paid', 'hardware', 'ticketless', 'ev', 'valet', 'onstreet', 'wash', 'digital', 'app'].map(id => storyProgress(id).subscribe(() => { dirty = true; }));
    offLater.push(scale.subscribe(() => { dirty = true; show(); }), sectors.subscribe(() => { dirty = true; show(); }), corridor.subscribe(() => { dirty = true; })); const offPaid = () => offLater.forEach(o => o());
    const off1 = scene04Progress.subscribe(onP4), off2 = scene02Progress.subscribe(early), off3 = scene03Progress.subscribe(early); onP4(q); early();
    return () => { abort.abort(); offLibrary(); film?.dispose(); chain?.dispose(); CITY.forEach(s => readiness.unmark(`city:${s.scene}`)); handoff.carFading = false; delete root.dataset.carCover; offReady(); readiness.unmark('car'); readiness.unmark('carLive'); gfx.setFilm(false); offRegistry(); offFrame(); offPaid(); off1(); off2(); off3(); ro.disconnect(); canvas.removeEventListener('webglcontextlost', lost); (car ?? built)?.dispose(); canvas.remove(); still.remove(); stills.forEach(u => URL.revokeObjectURL(u)); };
  }, [onError]);
  return (
    <div ref={box} className="s04-car" aria-hidden="true" style={{ opacity: 0, visibility: 'hidden' }}>
      <ul ref={list} className="s01-labels s04-labels" data-variant="v3" lang={lang}>
        {Object.entries(CAR_LABELS).map(([id, t]) => <li key={id} data-place={id} data-side="R" dir={lang === 'ar' ? 'rtl' : 'ltr'} style={{ opacity: 0 }}><i aria-hidden="true" /><span>{t.wrap ? (([x, y]) => <>{x}<b className="s04-l2"><em> · </em>{y}</b></>)(t[lang].split(' · ')) : t[lang]}</span></li>)}
      </ul>
    </div>
  );
}
