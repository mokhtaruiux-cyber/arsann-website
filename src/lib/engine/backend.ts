/** ARS-155 (master plan §46.5, Track C): which presentation backend draws each chapter.
 *
 *  One timeline drives every backend: the story position and each scene's progress (lib/scene01/progress, lib/story/scenes). A backend
 *  only turns a position into pixels, so the HTML text, the labels, the sound and the scroll gates are the same whichever one draws.
 *    realtime  the live WebGL scene (today's engine)
 *    film      the chapter's pre-rendered film, one frame per position (lib/film/filmPlayer.ts)
 *    still     one picture, for a chapter that does not move (designed, not used yet)
 *
 *  The choice is made once per visit, per chapter, before that chapter's files load, and never changes inside the chapter (no visible
 *  switching, no second initialisation). It only changes at a chapter boundary, where the next backend has been prepared ahead.
 *
 *  Prototype (owner, 2026-12-15): only Scene 04's car film (film frames 0-239) exists as a film, and only for portrait screens (the film is
 *  recorded portrait). Off unless the address bar asks for it:
 *    ?film=s04                       the variant is chosen by what this browser can decode (HEVC 540, else H.264 540)
 *    ?film=s04:h264-720-g6           a given variant (codec-width-key frame interval), for the comparison runs
 *    ?film=s04-only                  ARS-162: the film alone, no live car world (after Scene 04 the film's last frame stays)
 *    ?film=auto                      ARS-161/162: the stability policy decides: film where this device has lost a WebGL context while the
 *                                    car world was being prepared or drawn (lib/engine/stability.ts), live 3D everywhere else; after
 *                                    such a loss in this visit, the film alone (as s04-only) so the rebuilt page does not repeat it
 *  ARS-165: once WebGL is gone for the rest of the visit (noWebGL(): lost, or refused by the browser after a loss), any of these gives
 *  the film alone; without one, Scene 04 is its picture sequence (components/experience/Scene04.tsx).
 *  ARS-167 (master plan §46.18): the desert (Scenes 02-03: the dive and the man with the horse) as film, the same player and timeline:
 *    ?film=desert                    the desert as film (the live desert renderer and its model are never loaded)
 *    ?film=desert,s04                both films (a comma list; each item may carry its variant, e.g. desert:h264-540-g6)
 *    ?film=auto                      also the desert: film where this device lost a WebGL context while the reader was in the desert or
 *                                    the desert was being prepared (this visit or within 14 days), live 3D everywhere else
 *  After WebGL is gone for the visit (noWebGL), every chapter with a film shows it (before ARS-167 the desert showed still pictures).
 *  ARS-171 (master plan §47.1): with no ?film= item, the visit's configuration A, B or C (lib/engine/presentation.ts) decides, from the
 *  device's measured capability; ?film=A|B|C (or none = A) forces one. ?p8=-adaptive: every chapter live by default, as before.
 *  ARS-173 (master plan §47.6): 'still' is used: a world that must not be drawn live and has no film here shows its scenes' still pictures
 *  (the desert: lib/scene01/stills.ts; the city: lib/film/cityChain.ts), from the configuration, or once WebGL is gone for the visit and
 *  Scene 04 has no film (before: its picture sequence). ?p9=-citystill: as ARS-171. */
import { gfx } from '@/lib/engine/stability';
import { feature } from '@/lib/engine/features';
import { FILM_MAX_ASPECT, adaptive, presentation, stageAspect } from '@/lib/engine/presentation';

export type Backend = 'realtime' | 'film' | 'still';
export type Chapter = 'earth' | 'desert' | 's04' | 'car-later';

/** the widest screen (width / height) the film is used on: its own 9:16. Narrower screens see it cropped at the sides, exactly as the live
 *  camera crops (it keeps the vertical view); wider ones (tablets, landscape) keep the live scene, which would otherwise be cut at top and
 *  bottom. ARS-171: defined with the stage's shape in lib/engine/presentation.ts */
export { FILM_MAX_ASPECT };

/** ARS-171: ?film=A|B|C|none name a configuration: the same as the film items they stand for */
const CONFIG_ITEMS: Record<string, string[]> = { a: [], none: [], b: ['desert', 's04-only'], c: ['s04-only'] };

type Choice = { s04: Backend; variant: string | null; only: boolean; why: string; desert: Backend; desertVariant: string | null; desertWhy: string };
let chosen: Choice | null = null;
let glGone = false;
function choose() {
  if (chosen) return chosen;
  const c: Choice = { s04: 'realtime', variant: null, only: false, why: 'default', desert: 'realtime', desertVariant: null, desertWhy: 'default' }; chosen = c;
  if (typeof window === 'undefined') return c;
  const raw = (new URLSearchParams(window.location.search).get('film') ?? '').split(',').map(x => x.trim()).filter(Boolean);
  const forced = raw.length === 1 && raw[0].toLowerCase() in CONFIG_ITEMS;
  const items = forced ? CONFIG_ITEMS[raw[0].toLowerCase()] : raw;
  // ARS-171: nothing named in the address bar: the visit's configuration (lib/engine/presentation.ts). Until it is known (a first visit on a
  // phone, during the Earth's loading) the answer is live and is not kept; nothing heavy mounts before it is known (Scene01Experience)
  if (!raw.length && !glGone && adaptive()) {
    const p = presentation(); if (!p) { chosen = null; return c; }
    Object.assign(c, { s04: p.city, only: p.city === 'film', why: `configuration ${p.config}: ${p.why}`, desert: p.desert, desertWhy: `configuration ${p.config}: ${p.why}` });
    console.info(`[film] desert: ${c.desert}, Scene 04: ${c.s04} (${c.why})`);
    return c;
  }
  if (forced && !items.length && !glGone) { c.why = c.desertWhy = 'configuration A (asked)'; console.info('[film] every chapter live (configuration A, asked)'); return c; }
  chooseDesert(c, items);
  // Scene 04: the first item that names it (or auto), as before ARS-167
  const asked = items.find(x => /^(s04|s04-only|auto)(:|$)/.test(x)) ?? '';
  const [what, variant] = asked.split(':');
  // ARS-169 (?p7=-filmrecover): once WebGL is gone for the visit, Scene 04 tries its film whether or not the address asked for one (where the
  // film's files exist; without them, or without a decoder, its picture sequence as before)
  const recover = glGone && feature('filmrecover');
  if (what !== 's04' && what !== 's04-only' && what !== 'auto' && !recover) return c;
  const portrait = stageAspect() <= FILM_MAX_ASPECT;
  // WebCodecs exists only in a secure context (https, or localhost): over plain http on a LAN address the film cannot decode (§46.15)
  const decoder = typeof (window as unknown as { VideoDecoder?: unknown }).VideoDecoder === 'function';
  const unstable = what === 'auto' && gfx.carUnstable();
  // ARS-161: lost this visit while the car world was being prepared or drawn: the rebuild does not build it again (on the Realme 5 Pro the
  // rebuilt page's car world took the GPU process down again); Scene 04 is the film and the later car scenes keep its last frame. A new
  // visit tries the live car world again (paced, after the film): the fault is not deterministic.
  const carLostThisVisit = what === 'auto' && gfx.visitLosses().some(l => l.phase.startsWith('car:'));
  const wanted = what === 's04' || what === 's04-only' || unstable || glGone;
  if (wanted && portrait && decoder) Object.assign(c, { s04: 'film' as Backend, variant: variant || null, only: what === 's04-only' || carLostThisVisit || glGone, why: glGone ? 'no WebGL for the rest of this visit (lost, or refused by the browser after a loss): film only' : carLostThisVisit ? 'stability: a WebGL context was lost in the car world this visit (film only, no live car world)' : unstable ? 'stability: this device lost a WebGL context in the car world' : 'asked' });
  else c.why = !wanted ? 'stability: no context lost here' : !decoder ? (window.isSecureContext ? 'this browser has no WebCodecs video decoder' : 'not a secure context (http on a LAN address): no WebCodecs') : 'the screen is not portrait';
  // ARS-173: no WebGL for the rest of the visit and no film: the city scenes as their own still pictures (Scene 04's picture sequence
  // showed its last picture under Scenes 05-16)
  if (glGone && c.s04 !== 'film' && feature('citystill')) { c.s04 = 'still'; c.why += '; the city as still pictures'; }
  console.info(`[film] Scene 04: ${c.s04} (${c.why})`);
  return c;
}

/** ARS-167: the desert's backend. Film only where it can be shown as recorded (a portrait stage, WebCodecs) and was asked for: by name, or
 *  by ?film=auto where this device lost a context in the desert, or once WebGL is gone for the visit (with any ?film= item: the films are
 *  then the recovery). Without WebCodecs or on a wide screen the live desert stays (or, without WebGL, the still pictures). */
function chooseDesert(c: Choice, items: string[]) {
  const named = items.find(x => /^desert(:|$)/.test(x)), auto = items.includes('auto');
  if (!named && !auto && !(glGone && (items.length || feature('filmrecover')))) { c.desertWhy = 'not asked'; return; }   // ARS-169: the films are the recovery even unasked
  const portrait = stageAspect() <= FILM_MAX_ASPECT, decoder = typeof (window as unknown as { VideoDecoder?: unknown }).VideoDecoder === 'function';
  const unstable = auto && gfx.desertUnstable();
  const wanted = !!named || unstable || glGone;
  if (wanted && portrait && decoder) { c.desert = 'film'; c.desertVariant = named?.split(':')[1] || null;
    c.desertWhy = glGone ? 'no WebGL for the rest of this visit: the desert as film' : named ? 'asked (?film=desert)' : 'stability: a WebGL context was lost here in the desert (this visit or within 14 days)'; }
  else c.desertWhy = !wanted ? 'stability: no context lost here in the desert' : !decoder ? 'no WebCodecs video decoder (or not a secure context)' : 'the screen is not portrait';
  console.info(`[film] desert: ${c.desert} (${c.desertWhy})`);
}

export function backendFor(c: Chapter): Backend { return c === 's04' ? choose().s04 : c === 'desert' ? choose().desert : 'realtime'; }
/** the film variant the address bar asked for, if any (Scene 04's, or the desert's) */
export function filmVariantAsked(c: 's04' | 'desert' = 's04') { return c === 'desert' ? choose().desertVariant : choose().variant; }
/** ARS-162: Scene 04 as film with no live car world after it (?film=s04-only) */
export function filmOnly() { return choose().only; }
/** ARS-161: before an in-place rebuild after a lost context, ?film=auto chooses again (the loss may have made Scene 04 a film); within a
 *  build the choice never changes */
export function chooseAgain() { if (typeof window !== 'undefined' && (new URLSearchParams(window.location.search).get('film') ?? '').split(',').some(x => x.trim().split(':')[0] === 'auto')) chosen = null; }
/** why Scene 04 (or the desert) has the backend it has (diagnostics) */
export function backendReason(c: 's04' | 'desert' = 's04') { return c === 'desert' ? choose().desertWhy : choose().why; }
/** ARS-165: WebGL is gone for the rest of this visit (a lost context, or the browser refusing it after one): choose again, film only
 *  wherever a film is asked for. Nothing builds a WebGL scene again until the next visit (components/experience/Scene01Experience.tsx). */
export function noWebGL() { if (glGone) return; glGone = true; chosen = null; }
export function webglGone() { return glGone; }
