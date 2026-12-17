/** ARS-173 (master plan §47.6): the city as interactive films, scene by scene, on the one car timeline (lib/film/city.ts).
 *
 *  - One film player per scene film (lib/film/filmPlayer.ts, the player Scene 04 and the desert use); no other renderer.
 *  - The scene the reader is in plays; the next scene is prepared once the reader is past PRIME_NEXT of the current one, the previous one
 *    while the reader is in the first PRIME_BACK of it (reverse scrolling). A prepared neighbour downloads only the one file it needs
 *    first (about a second of film) and decodes one key-frame group: its first frame, or its last for a reader coming back.
 *  - Players two or more scenes away are disposed (their decoded frames and files are freed; the browser's HTTP cache keeps the files,
 *    versioned, for a return). All players share the one decoded-frame budget (?filmmem, 48 MB): the active film gets the rest of it.
 *  - Each player picks its own variant the same way (HEVC 540 where the browser decodes it, else H.264): one codec per scene, never both.
 *  - A scene shows its own picture only once that picture exists: until then the last picture shown stays (at a scene boundary that is
 *    the previous scene's last frame: the same camera path), and the scroll gate holds the reader at the boundary (Scene01Experience,
 *    readiness `city:<scene>`), never past GATE_TIMEOUT_MS.
 *  - A scene without a film in this build, or whose film cannot play here (no decodable variant, a missing or corrupt file, a decoder
 *    error), shows its own still pictures (city-stills.json: recorded from the same live frames), never another scene's picture.
 *  - films: false (the 'still' backend): stills only, no film player at all. */
import STILLS from './city-stills.json';
import { CITY, hasFilm, segAt } from './city';
import { STORY } from '@/lib/story/scenes';
import { createFilmPlayer, type FilmPlayer } from './filmPlayer';
import { asset } from '@/lib/asset';
import { note } from '@/lib/beta/note';

type Still = { name: string; seg: string; frame: number; labels: [string, number, number, number][]; audio: [number, number, number, number] };
type StillSet = { dir: string; size: [number, number]; stills: Still[] };
const SETS = STILLS as unknown as { portrait: StillSet; wide: StillSet };
export type CityLabel = { name: string; x: number; y: number; on: number };
export type CityAudio = { frame: number; speed: number; gap: number; height: number; garage: number };

const PRIME_NEXT = 0.5, PRIME_BACK = 0.25, PRIMED_SHARE = 0.25;
/** ARS-176: a scene this release does not publish is never prepared (it fetched Scene 13's stills from Scene 12) */
const published = (i: number) => STORY.some(s => s.id === CITY[i].scene && s.live);

const NEUTRAL = '#18170b';   // ARS-180: the site's dark ground, as under the desert's stills
export function createCityChain(host: HTMLElement, o: { films: boolean; asked: string | null; onPaint: () => void; onReady: (seg: number) => void }) {
  const set = () => window.innerWidth / Math.max(1, window.innerHeight) < 0.8 ? SETS.portrait : SETS.wide;
  const players = new Map<number, FilmPlayer>(), ready = new Set<number>(), primedAt = new Map<number, 'start' | 'end'>();
  const img = document.createElement('img'); img.alt = ''; img.decoding = 'async'; img.className = 'city-still'; img.setAttribute('aria-hidden', 'true');
  img.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:block;visibility:hidden';
  host.prepend(img);
  let cur = -1, c = 0, dead = false, shown: { kind: 'film'; seg: number } | { kind: 'still'; seg: number; still: Still; set: StillSet } | null = null, stillWanted: Still | null = null;
  const st = { segments: [] as number[], stillsShown: 0, stillBytes: 0 };
  const stood = new Set<number>();   // scenes whose stills have stood in (noted once each)
  let timer = 0, wait = 1000, tries = 0;   // ARS-177: the next remake of a film lost to the network

  const filmOk = (i: number) => o.films && hasFilm(CITY[i].id) && !players.get(i)?.broken;
  /** film frame of segment i (any density) for car frame x */
  const frameIn = (p: FilmPlayer, i: number, x: number) => { const s = CITY[i]; return Math.max(0, Math.min(1, (x - s.from) / (s.to - s.from))) * Math.max(0, p.frames - 1); };
  const markReady = (i: number) => { if (ready.has(i)) return; ready.add(i); o.onReady(i); };
  const target = (i: number) => i === cur ? c : primedAt.get(i) === 'end' ? CITY[i].to : CITY[i].from;

  const player = (i: number) => {
    let p = players.get(i); if (p) return p;
    p = createFilmPlayer(host, `/film/${CITY[i].id}`, { asked: o.asked, chain: true, className: 's04-film',
      onIndex: () => { const q = players.get(i); if (q) q.show(frameIn(q, i, target(i))); },
      onFrame: () => { markReady(i); if (i === cur) { reveal(); o.onPaint(); } },
      onState: () => { if (!dead && i === cur) update(c); } });
    p.canvas.style.visibility = 'hidden'; p.canvas.dataset.seg = CITY[i].id;
    players.set(i, p);
    void p.prepare().then(ok => { if (!ok && !dead) { console.warn(`[city] ${CITY[i].id}: the film cannot play here; its still pictures stand in`); if (!stood.has(i)) { stood.add(i); note('film:still', CITY[i].id); } if (i === cur) update(c); else stillReady(i, primedAt.get(i) ?? 'start'); if (p!.lost) later(); } else if (ok) wait = 1000; });
    return p;
  };
  /** the film or still of the current scene goes on screen once it has a picture; the others go off */
  const reveal = () => {
    const p = players.get(cur);
    const filmUp = !!p && filmOk(cur) && p.drawnFrame >= 0 && !p.stale;
    const stillUp = !filmUp && shown?.kind === 'still' && shown.seg === cur;
    if (!filmUp && !stillUp) return;   // nothing of this scene yet: the last picture stays
    if (filmUp) shown = { kind: 'film', seg: cur };
    host.style.background = '';
    for (const [k, q] of players) q.canvas.style.visibility = filmUp && k === cur ? 'visible' : 'hidden';
    img.style.visibility = stillUp ? 'visible' : 'hidden';
  };
  const stillUrl = (s: StillSet, x: Still) => asset(`/stills/${s.dir}/${x.name}.webp`);
  const preloadStills = (i: number) => { const s = set(); for (const x of s.stills) if (x.seg === CITY[i].id) new Image().src = stillUrl(s, x); };
  // ARS-179: pictures kept in hand. The reader's own scene always has one to show, also with no network: one still per scene, asked for
  // quietly once the drive starts (about 0.4 MB in all), and whatever else has arrived
  const got = new Map<string, HTMLImageElement>(), pending = new Map<string, Promise<boolean>>(), failedAt = new Map<string, number>();
  const load = (url: string, low = false): Promise<boolean> => {
    if (got.has(url)) return Promise.resolve(true);
    let p = pending.get(url); if (p) return p;
    if (navigator.onLine === false || performance.now() - (failedAt.get(url) ?? -1e9) < 8000) return Promise.resolve(false);
    const im = new Image(); if (low) im.fetchPriority = 'low';
    p = new Promise<boolean>(res => {
      im.onload = () => { void im.decode().catch(() => {}).then(() => { got.set(url, im); pending.delete(url); res(true); }); };
      im.onerror = () => { failedAt.set(url, performance.now()); pending.delete(url); note('still:error', url.split('/').pop()!); res(false); };
    });
    pending.set(url, p); im.src = url; return p;
  };
  let spared = false;
  const spare = () => {
    if (spared || navigator.onLine === false) return; spared = true;
    const s = set();
    CITY.forEach((seg, i) => {
      if (!published(i)) return;
      const x = s.stills.filter(y => y.seg === seg.id); if (x.length) void load(stillUrl(s, x[(x.length - 1) >> 1]), true);
    });
  };
  /** ARS-180: this scene's film and still are both out of reach (no network, or failed): a plain dark screen, never another scene's
   *  picture. The next picture of this scene replaces it. */
  const blank = (i: number) => {
    if (i !== cur || shown?.seg === i) return;
    shown = null; img.style.visibility = 'hidden'; for (const q of players.values()) q.canvas.style.visibility = 'hidden';
    host.style.background = NEUTRAL; o.onPaint();
  };
  const showStill = (i: number) => {
    const s = set(), list = s.stills.filter(x => x.seg === CITY[i].id); if (!list.length) return;
    const near = [...list].sort((a, b) => Math.abs(a.frame - c) - Math.abs(b.frame - c)), best = near[0];
    if (shown?.kind === 'still' && shown.still === best) return;
    const put = (x: Still) => {
      img.src = stillUrl(s, x); shown = { kind: 'still', seg: i, still: x, set: s }; st.stillsShown++;
      markReady(i); if (i === cur) { reveal(); o.onPaint(); }
    };
    // the nearest one in hand stands while the nearest of all arrives
    const have = near.find(x => got.has(stillUrl(s, x)));
    if (have && !(shown?.kind === 'still' && shown.still === have)) put(have);
    if (have === best) { stillWanted = best; return; }
    if (stillWanted === best) return;
    stillWanted = best;
    void load(stillUrl(s, best)).then(ok => {
      if (dead || stillWanted !== best) return;
      if (ok) put(best); else { stillWanted = null; if (!have) blank(i); }   // it did not arrive; asked again with a later step
    });
  };
  /** budgets: the active film gets what the prepared neighbours leave */
  const arrange = () => {
    const near = [...players.keys()].filter(k => k !== cur);
    for (const [k, p] of players) p.role(k === cur ? 'active' : 'primed', k === cur ? 1 - PRIMED_SHARE * near.length : PRIMED_SHARE);
  };
  /** a neighbour shown by its stills: they download now (about 40 KB each); it is ready once the one the reader meets first is decoded */
  const loading = new Set<number>();
  const stillReady = (i: number, end: 'start' | 'end') => {
    if (ready.has(i) || loading.has(i)) return;
    const s = set(), x = s.stills.filter(y => y.seg === CITY[i].id); if (!x.length) return;
    loading.add(i); preloadStills(i);
    // ready once loaded and decoded; a refused decode() (Chrome may refuse one for an image it is still fetching) is not a failure: the load
    // event decides, and a still that cannot load leaves the scene not ready (the gate's 15 s limit then lets the reader through)
    const im = new Image(), done = () => { loading.delete(i); if (!dead && im.naturalWidth > 0) markReady(i); };
    im.onload = () => { void im.decode().catch(() => {}).then(done); }; im.onerror = () => { loading.delete(i); note('still:error', CITY[i].id); };
    im.src = stillUrl(s, end === 'start' ? x[0] : x[x.length - 1]);
  };
  /** ARS-179: the still a neighbour's film would fall back to, fetched with the film's own start (about 40 KB), so it is here without a network */
  const kept = new Set<string>();
  const keepStill = (i: number, end: 'start' | 'end') => {
    const key = `${i}:${end}`; if (kept.has(key)) return; kept.add(key);
    const s = set(), x = s.stills.filter(y => y.seg === CITY[i].id); if (!x.length) return;
    void load(stillUrl(s, end === 'start' ? x[0] : x[x.length - 1]), true).then(ok => { if (!ok) kept.delete(key); });
  };
  const prime = (i: number, end: 'start' | 'end') => {
    if (i < 0 || i >= CITY.length || !published(i)) return;
    if (!filmOk(i)) { stillReady(i, end); return; }
    keepStill(i, end);
    if (players.has(i)) { if (primedAt.get(i) !== end) { primedAt.set(i, end); const p = players.get(i)!; if (p.frames) p.show(frameIn(p, i, target(i))); } return; }
    primedAt.set(i, end); player(i); arrange();
  };

  function update(x: number) {
    if (dead) return;
    c = x; const i = segAt(x);
    if (x > CITY[0].from) spare();
    if (i !== cur) { cur = i; tries = 0; wait = 1000; if (!st.segments.includes(i)) st.segments.push(i); primedAt.delete(i);
      for (const [k, p] of [...players]) if (Math.abs(k - i) > 1) { p.dispose(); players.delete(k); primedAt.delete(k); }
      if (filmOk(i)) player(i); arrange(); }
    if (filmOk(i)) { const p = player(i); p.show(frameIn(p, i, x)); if (p.stale) showStill(i); else stillWanted = null; }
    else showStill(i);
    reveal();
    const s = CITY[i], frac = (x - s.from) / Math.max(1, s.to - s.from);
    if (frac > PRIME_NEXT) prime(i + 1, 'start');
    if (frac < PRIME_BACK) prime(i - 1, 'end');
  }

  // ARS-176: a film that failed only because its files could not be fetched is made again: after a wait (1 s, doubling to 8 s), and at
  // once when the browser says the network is back. The still stays on screen until the new film has its frame.
  const revive = () => {
    clearTimeout(timer); timer = 0; if (dead) return;
    for (const [k, p] of [...players]) {
      if (!p.lost) continue;
      const end = primedAt.get(k) ?? 'start';
      p.dispose(); players.delete(k); primedAt.delete(k);
      if (k === cur) update(c); else prime(k, end);
    }
  };
  // bounded: six in a row, then nothing until the reader changes scene or the network returns; none while offline
  const later = () => { if (timer || dead || navigator.onLine === false || tries >= 6) return; tries++; timer = window.setTimeout(revive, wait * (0.75 + Math.random() / 2)); wait = Math.min(8000, wait * 2); };
  const back = () => { tries = 0; wait = 1000; revive(); };
  addEventListener('online', back);

  return {
    update,
    /** the scene's picture is on screen (its film has a frame, or its still is up) */
    ready: (i: number) => ready.has(i),
    /** the player of the scene the reader is in (diagnostics: window.__film) */
    current: () => players.get(cur) ?? null,
    get settled() { const p = players.get(cur); return !filmOk(cur) || !p || p.settled; },
    labels(): CityLabel[] {
      if (shown?.kind === 'film') return players.get(shown.seg)?.labels() ?? [];
      if (shown?.kind === 'still') {
        const W = host.clientWidth, H = host.clientHeight, [w0, h0] = shown.set.size, k = Math.max(W / w0, H / h0), sx = (w0 - W / k) / 2, sy = (h0 - H / k) / 2;
        return shown.still.labels.map(([name, x, y, on]) => ({ name, x: (x * w0 - sx) * k, y: (y * h0 - sy) * k, on }));
      }
      return [];
    },
    audio(): CityAudio | null {
      if (shown?.kind === 'film') { const p = players.get(shown.seg); if (!p) return null; const f = frameIn(p, shown.seg, c), a = p.audio(f); return a ? { frame: p.carFrame(f), ...a } : null; }
      if (shown?.kind === 'still') { const [speed, gap, height, garage] = shown.still.audio; return { frame: shown.still.frame, speed, gap, height, garage }; }
      return null;
    },
    stats() {
      const films: Record<string, unknown> = {}; for (const [k, p] of players) films[CITY[k].id] = p.stats();
      return { cur: CITY[cur]?.id ?? null, shown: shown ? `${CITY[shown.seg].id}:${shown.kind}` : null, ready: [...ready].map(k => CITY[k].id), visited: st.segments.map(k => CITY[k].id), stillsShown: st.stillsShown, films };
    },
    dispose() { dead = true; clearTimeout(timer); removeEventListener('online', back); for (const p of players.values()) p.dispose(); players.clear(); img.remove(); },
  };
}
export type CityChain = ReturnType<typeof createCityChain>;
