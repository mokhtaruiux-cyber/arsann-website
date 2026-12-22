/** The whole story in order (plan: docs/reports/SCENES_5_TO_15_PLAN_AND_21_DEC_SCHEDULE_2026-12-06.md §3).
 *  One list drives the scroll length, the share of each scene, deep links and (later) the scene menu.
 *  Only scenes marked `live` take scroll length; a scene goes live when its Blender export is approved and wired.
 *  With scenes 1–4 live and the car at 700, lengths() gave exactly the numbers the site used before this list existed. */
import { feature } from '@/lib/engine/features';

export type StoryScene = {
  id: string;
  /** deep link: /en/#<slug> */
  slug: string;
  title: { en: string };
  /** desktop scroll length in vh; phones get COMPACT of it */
  vh: number;
  /** ARS-184 (on since ARS-188; ?p10=-touchmap: off): scroll length in vh on a touch screen, where it differs from COMPACT of `vh`. The scene's own 0..1 timeline
   *  (camera, text, film frames) is unchanged: only how far a finger travels through it. */
  touch?: number;
  live: boolean;
  /** Blender batch (plan §3), for tracking */
  batch?: 'A' | 'B' | 'C' | 'D';
  /** ARS-151: where a jump from the menu, the header or the final card lands, as a fraction of the scene (its heading in, out of any dark hand-over); default 0 */
  land?: number;
};

// ARS-176 (release candidate, owner's brief "Hybrid Engine Expansion and Live User Testing Release" §1): published Scenes 01-10 and the
// next two, 11 Steam wash and 12 One operating system; 13-17 stay built but off, as on main since ARS-149.
/** ARS-199 (Studio v1): a Studio build made with NEXT_PUBLIC_STUDIO_SCENES=all (`npm run dev:studio:all`) has every scene live, so Studio
 *  can show and capture Scenes 13-17. Both values are fixed when the site is built (the same on the server and in the page); in every
 *  other build this is false and the list below is used as it is. */
const STUDIO_ALL = process.env.NEXT_PUBLIC_STUDIO === '1' && process.env.NEXT_PUBLIC_STUDIO_SCENES === 'all';
const SHORT_DIVE = feature('shortdive');
/** ARS-214 (owner 2026-12-21): "every scene should end with 3 scrolls". One scroll is one trackpad swipe or a short burst of wheel
 *  notches, about half a screen with Lenis (ScrollController), so three scrolls are 150 vh. ?p12=-threescrolls: the lengths before */
export const SCROLL_VH = 50;
const LIMIT = feature('threescrolls');
const THREE_SCROLLS = 3 * SCROLL_VH;
const STORY_LIST: StoryScene[] = [
  // Owner 2026-12-05: Earth 560 (end clouds halved by EARTH_WARP), landing 150 (DIVE_WARP; 80 since 2026-12-13), horse 400 (280 since 2026-12-13), car 700 (885 since 2026-12-07).
  { id: 'earth', slug: 'earth', title: { en: 'From space' }, vh: 560, live: true },
  // ARS-211 (owner 2026-12-21): the landing starts high over the horse; 80 -> 40 vh (?p12=-shortdive: 80, the 12 km dive)
  { id: 'landing', slug: 'landing', title: { en: 'Into the desert' }, land: 0.15, vh: SHORT_DIVE ? 40 : 80, live: true },
  { id: 'horse', slug: 'heritage', title: { en: 'Where the horse walked' }, land: 0.23, vh: 280, live: true },   // ARS-214: 150 under the three-scroll rule (limited below)
  // 700 -> 885 (owner 2026-12-07): the extra scroll goes only to the climb and the flight down to the garage (CAR_WARP in lib/scene01/warp.ts)
  { id: 'car', slug: 'journey', title: { en: 'The journey' }, land: 0.08, vh: 885, live: true, touch: 270 },   // one line of text over a long climb and flight: 487 -> 270
  { id: 'paid', slug: 'paid-parking', title: { en: 'Paid parking' }, land: 0.15, vh: 400, live: true, batch: 'A', touch: 180 },
  { id: 'hardware', slug: 'hardware', title: { en: 'The hardware of arrival' }, land: 0.15, vh: 400, live: true, batch: 'A', touch: 180 },
  { id: 'ticketless', slug: 'ticketless', title: { en: 'No ticket. No stop.' }, land: 0.14, vh: 400, live: true, batch: 'A', touch: 180 },
  { id: 'ev', slug: 'ev-charging', title: { en: 'EV charging' }, land: 0.14, vh: 400, live: true, batch: 'A', touch: 180 },
  { id: 'valet', slug: 'valet', title: { en: 'Valet' }, land: 0.14, vh: 900, live: true, batch: 'B', touch: 290 },   // heading early, three steps at the end: 495 -> 290
  { id: 'onstreet', slug: 'on-street', title: { en: 'On-street parking' }, land: 0.14, vh: 850, live: true, batch: 'B', touch: 260 },   // heading, a list at 0.58: 467 -> 260
  { id: 'wash', slug: 'steam-wash', title: { en: 'Steam wash' }, land: 0.14, vh: 800, live: true, batch: 'B', touch: 250 },   // heading and one line: 440 -> 250
  { id: 'digital', slug: 'operating-system', title: { en: 'One operating system' }, land: 0.23, vh: 400, live: true, batch: 'C', touch: 200 },
  { id: 'app', slug: 'app', title: { en: 'Find. Enter. Pay. Request. Charge.' }, land: 0.14, vh: 350, live: false, batch: 'C' },
  { id: 'scale', slug: 'scale', title: { en: 'Across the Kingdom' }, land: 0.31, vh: 300, live: false },
  { id: 'sectors', slug: 'sectors', title: { en: 'Sectors' }, land: 0.13, vh: 500, live: false, batch: 'D' },
  { id: 'corridor', slug: 'corridor', title: { en: 'The corridor' }, land: 0.28, vh: 300, live: false, batch: 'D' },
  // ARS-151 (owner 2026-12-15): the final card over Scene 16's last view (the camera holds; web only), the menu's scene index and the jumps
  { id: 'final', slug: 'explore', title: { en: 'Explore' }, land: 0.5, vh: 150, live: false },
];
/** ARS-214/215/217: the three-scroll rule. Every scene is at most THREE_SCROLLS long, on a phone too (`touch`: three swipes of half a
 *  screen); the Earth too since ARS-217 (owner 2026-12-21: "Cut Earth too"). The landing is already shorter; the final card is 150. */
const UNLIMITED = new Set(['landing', 'final']);
const limited = (s: StoryScene): StoryScene => LIMIT && !UNLIMITED.has(s.id) && s.vh > THREE_SCROLLS ? { ...s, vh: THREE_SCROLLS, touch: THREE_SCROLLS } : s;
export const STORY: readonly StoryScene[] = (STUDIO_ALL ? STORY_LIST.map(s => ({ ...s, live: true })) : STORY_LIST).map(limited);

export const COMPACT = 0.55;
/** ARS-184: a finger's lengths apply on a touch screen (never on a narrow desktop window) unless ?p10=-touchmap */
export const touchLayout = () => typeof window !== 'undefined' && feature('touchmap') && window.matchMedia('(pointer: coarse)').matches;
/** ARS-184: the earth (six lines of text, one a swipe), the landing and the horse keep COMPACT on a touch screen; a city scene with a
 *  heading and a list that stays to its end takes 180 vh (about four swipes of half a screen, measured on the Realme). */

const cache = new Map<string, ReturnType<typeof compute>>();
/** Same object for the same layout, so React effects that depend on it do not re-run every render.
 *  touch (ARS-184): the finger's lengths (StoryScene.touch); only on a compact layout. */
export function lengths(compact: boolean, touch = false) { const key = `${compact}|${compact && touch}`; let v = cache.get(key); if (!v) cache.set(key, v = compute(compact, compact && touch)); return v; }

/** Live scenes, their share of the story [start, end) as fractions of the total, and the total length in vh. */
function compute(compact: boolean, touch = false, story: readonly StoryScene[] = STORY) {
  const k = compact ? COMPACT : 1, len = (s: StoryScene) => touch && s.touch ? s.touch : s.vh * k;
  const live = story.filter(s => s.live);
  const total = live.reduce((a, s) => a + len(s), 0);
  let at = 0;
  const spans = live.map(s => { const start = at / total; at += len(s); return { id: s.id, start, end: at / total }; });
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
