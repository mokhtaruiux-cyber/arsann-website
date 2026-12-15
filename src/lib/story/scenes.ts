/** The whole story in order (plan: docs/reports/SCENES_5_TO_15_PLAN_AND_21_DEC_SCHEDULE_2026-12-06.md §3).
 *  One list drives the scroll length, the share of each scene, deep links and (later) the scene menu.
 *  Only scenes marked `live` take scroll length; a scene goes live when its Blender export is approved and wired.
 *  With scenes 1–4 live and the car at 700, lengths() gave exactly the numbers the site used before this list existed. */
export type StoryScene = {
  id: string;
  /** deep link: /en/#<slug> */
  slug: string;
  title: { en: string };
  /** desktop scroll length in vh; phones get COMPACT of it */
  vh: number;
  live: boolean;
  /** Blender batch (plan §3), for tracking */
  batch?: 'A' | 'B' | 'C' | 'D';
};

export const STORY: readonly StoryScene[] = [
  // Owner 2026-12-05: Earth 560 (end clouds halved by EARTH_WARP), landing 150 (DIVE_WARP; 80 since 2026-12-13), horse 400 (280 since 2026-12-13), car 700 (885 since 2026-12-07).
  { id: 'earth', slug: 'earth', title: { en: 'From space' }, vh: 560, live: true },
  { id: 'landing', slug: 'landing', title: { en: 'Into the desert' }, vh: 80, live: true },
  { id: 'horse', slug: 'heritage', title: { en: 'Where the horse walked' }, vh: 280, live: true },
  // 700 -> 885 (owner 2026-12-07): the extra scroll goes only to the climb and the flight down to the garage (CAR_WARP in lib/scene01/warp.ts)
  { id: 'car', slug: 'journey', title: { en: 'The journey' }, vh: 885, live: true },
  { id: 'paid', slug: 'paid-parking', title: { en: 'Paid parking' }, vh: 400, live: true, batch: 'A' },
  { id: 'hardware', slug: 'hardware', title: { en: 'The hardware of arrival' }, vh: 400, live: true, batch: 'A' },
  { id: 'ticketless', slug: 'ticketless', title: { en: 'No ticket. No stop.' }, vh: 400, live: true, batch: 'A' },
  { id: 'ev', slug: 'ev-charging', title: { en: 'EV charging' }, vh: 400, live: true, batch: 'A' },
  { id: 'valet', slug: 'valet', title: { en: 'Valet' }, vh: 900, live: true, batch: 'B' },
  { id: 'onstreet', slug: 'on-street', title: { en: 'On-street parking' }, vh: 850, live: true, batch: 'B' },
  { id: 'wash', slug: 'steam-wash', title: { en: 'Steam wash' }, vh: 800, live: false, batch: 'B' },
  { id: 'digital', slug: 'operating-system', title: { en: 'One operating system' }, vh: 400, live: false, batch: 'C' },
  { id: 'app', slug: 'app', title: { en: 'Find. Enter. Pay. Request. Charge.' }, vh: 350, live: false, batch: 'C' },
  { id: 'scale', slug: 'scale', title: { en: 'Across the Kingdom' }, vh: 300, live: false },
  { id: 'sectors', slug: 'sectors', title: { en: 'Sectors' }, vh: 500, live: false, batch: 'D' },
  { id: 'corridor', slug: 'corridor', title: { en: 'The corridor' }, vh: 300, live: false, batch: 'D' },
  { id: 'final', slug: 'explore', title: { en: 'Explore' }, vh: 150, live: false },
];

export const COMPACT = 0.55;

const cache = new Map<boolean, ReturnType<typeof compute>>();
/** Same object for the same layout, so React effects that depend on it do not re-run every render. */
export function lengths(compact: boolean) { let v = cache.get(compact); if (!v) cache.set(compact, v = compute(compact)); return v; }

/** Live scenes, their share of the story [start, end) as fractions of the total, and the total length in vh. */
function compute(compact: boolean, story: readonly StoryScene[] = STORY) {
  const k = compact ? COMPACT : 1;
  const live = story.filter(s => s.live);
  const total = live.reduce((a, s) => a + s.vh * k, 0);
  let at = 0;
  const spans = live.map(s => { const start = at / total; at += s.vh * k; return { id: s.id, start, end: at / total }; });
  spans[spans.length - 1].end = 1;
  const end = (id: string) => spans.find(s => s.id === id)?.end ?? 1;
  return {
    total, spans,
    /** the four hand-off points the controller has always used (end of earth, landing, horse) */
    split: end('earth'), split2: end('landing'), split3: end('horse'),
    /** where the car scene and every later live scene end, in order (empty while the car is the last scene) */
    tail: spans.slice(spans.findIndex(s => s.id === 'car')).map(s => s.end).slice(0, -1),
  };
}

/** Scenes to keep loaded around a story position: the current one, the next (preload) and the previous (scrolling back).
 *  Everything else can be released. Used for streaming once later scenes are live. */
export function nearScenes(P: number, spans: ReturnType<typeof compute>['spans'], ahead = 1, behind = 1) {
  const i = Math.max(0, spans.findIndex(s => P < s.end || s.end === 1));
  return spans.slice(Math.max(0, i - behind), i + ahead + 1).map(s => s.id);
}

/** Story fraction where a deep-link slug starts, or null. */
export function slugStart(slug: string, spans: ReturnType<typeof compute>['spans'], story: readonly StoryScene[] = STORY) {
  const id = story.find(s => s.slug === slug)?.id;
  return spans.find(s => s.id === id)?.start ?? null;
}
