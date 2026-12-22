/** Named reference frames: total story progress + frozen ambient time. Used by ARSANN Studio and the golden-frame harness, so the same shot is
 *  reproduced exactly (cloud drift, arc pulses and dive clouds depend on the ambient clock). Progress values match the v1.0 audit screenshots. */
import { lengths, STORY } from '@/lib/story/scenes';

export const AMBIENT_REF = 12;   // seconds: the ambient clock is frozen here for every reference capture
/** `P`: total story progress in the layout the reference was approved in (REF_LAYOUT). `at`: frames added later name their scene and the
 *  place inside it instead (0..1 of the scene), so they never move when the story changes. */
type RefFrame = { id: string; label: string; P?: number; scene?: string; at?: number };
const FRAMES: RefFrame[] = [
  { id: 'earth-start', label: 'S1 Earth — hero', P: 0.0 },
  { id: 'earth-approach', label: 'S1 Approach', P: 0.13 },
  { id: 'earth-arcs', label: 'S1 Arcs + city labels', P: 0.22 },
  { id: 'earth-network', label: 'S1 Network', P: 0.26 },
  { id: 'earth-clouds', label: 'S1 Cloud cover', P: 0.30 },
  { id: 'earth-dive-handoff', label: 'S1→S2 hand-off', P: 0.338 },
  { id: 'dive', label: 'S2 Dive', P: 0.36 },
  { id: 'dive-landing', label: 'S2 Landing', P: 0.42 },
  { id: 'horse-wide', label: 'S3 Horse wide', P: 0.50 },
  { id: 'horse-face', label: 'S3 Horse face', P: 0.58 },
  { id: 'rein-close', label: 'S3 Hand + golden rope', P: 0.64 },
  { id: 'car-cockpit', label: 'S4 Cockpit', P: 0.72 },
  { id: 'car-boulevard', label: 'S4 Boulevard', P: 0.85 },
  { id: 'car-garage', label: 'S4 Garage', P: 0.97 },
  // ARS-124: the remaining scenes (listed only while their scene is live)
  // ARS-199 (Studio v1): Scenes 05-08 where their heading comes in (the menu's landing point, StoryScene.land), and the final card
  { id: 'paid-heading', label: 'S05 Paid parking — heading in', scene: 'paid', at: 0.15 },
  { id: 'hardware-heading', label: 'S06 Hardware — heading in', scene: 'hardware', at: 0.15 },
  { id: 'ticketless-heading', label: 'S07 Ticketless — heading in', scene: 'ticketless', at: 0.14 },
  { id: 'ev-heading', label: 'S08 EV charging — heading in', scene: 'ev', at: 0.14 },
  { id: 'valet-city', label: 'S9 Valet — over the city', scene: 'valet', at: 0.4 },
  { id: 'valet-podium', label: 'S9 Valet — hotel podium, digital ticket', scene: 'valet', at: 0.9 },
  { id: 'onstreet-bays', label: 'S10 On-street — bays and guidance', scene: 'onstreet', at: 0.6 },
  { id: 'wash-steam', label: 'S11 Steam wash', scene: 'wash', at: 0.5 },
  { id: 'digital-night', label: 'S12 Operating system — night city, data layer, panels', scene: 'digital', at: 0.9 },
  { id: 'app-garage', label: 'S13 App — phone picks P2, camera at the garage entrance', scene: 'app', at: 0.95 },
  { id: 'scale-night', label: 'S14 Scale — the Kingdom at night, counters', scene: 'scale', at: 0.9 },
  { id: 'sectors-health', label: 'S15 Sectors — Healthcare, the hospital and its helipad, card 04 / 08', scene: 'sectors', at: 0.457 },
  { id: 'corridor-end', label: 'S16 Corridor — the road at dusk, the last view (where Scene 17\'s card will sit)', scene: 'corridor', at: 0.995 },
  { id: 'final-card', label: 'S17 Final card — over Scene 16\'s last view', scene: 'final', at: 0.5 },
];

/** ARS-124: the live scenes when the approved references were taken (RC1, production fdb71aa: scenes 01–08). Story spans are proportional
 *  to each scene's vh, so a reference keeps its scene and its place inside that scene when later scenes go live; in this layout P is used
 *  as it is (the approved shots are reproduced exactly). */
const REF_LAYOUT = ['earth', 'landing', 'horse', 'car', 'paid', 'hardware', 'ticketless', 'ev'];
const spansOf = (ids: readonly string[]) => {
  const live = ids.map(id => STORY.find(s => s.id === id)!), total = live.reduce((a, s) => a + s.vh, 0); let at = 0;
  return live.map(s => { const start = at / total; at += s.vh; return { id: s.id, start, end: at / total }; });
};
function position(r: RefFrame): number | null {
  const now = lengths(false).spans;
  if (r.scene) { const sp = now.find(s => s.id === r.scene); return sp ? sp.start + (r.at ?? 0) * (sp.end - sp.start) : null; }
  const P = r.P ?? 0;
  if (now.map(s => s.id).join() === REF_LAYOUT.join()) return P;
  const ref = spansOf(REF_LAYOUT), i = Math.max(0, ref.findIndex(s => P < s.end || s === ref[ref.length - 1])), sp = now.find(s => s.id === ref[i].id);
  return sp ? sp.start + ((P - ref[i].start) / (ref[i].end - ref[i].start)) * (sp.end - sp.start) : null;
}
/** The reference frames of the current story, each with its total progress in the current layout. */
export const REFERENCE_FRAMES: { id: string; label: string; P: number }[] =
  FRAMES.map(r => ({ id: r.id, label: r.label, P: position(r) })).filter((r): r is { id: string; label: string; P: number } => r.P !== null);
