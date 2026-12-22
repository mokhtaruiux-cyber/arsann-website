import type { Lang } from './scene01';
/** Figma copy is timed to the visible 3D actions: landing → road → horse face → hand/lead → gold lead dissolves toward the halter → steering wheel.
 *  `arLeft` = the Arabic block sits on the physical left (The Guide); every other Arabic block sits on the right, like the Arabic Figma frames. */
export type Scene03Shot = { id: 'guide' | 'rein' | 'road' | 'line'; /** which progress channel drives it */ scene: 3 | 4; at: [number, number, number, number]; /** independent reveal for the concluding subline */ subAt?: [number, number]; subScene?: 3 | 4; /** hidden on Scene 04's progress between [fade-out start, out, fade-in start, back in] */ gap4?: [number, number, number, number]; en: { head: string; sub?: string }; ar: { head: string; sub?: string }; arLeft?: boolean };
/** `at` = [fade-in start, fully in, start fading out, fully out] on the shot's own 0..1 progress.
 *  Synced to the shots (owner 2026-12-05): 'road' over the hoof prints; 'guide' holds through the horse-head close-up (Figma 28:82);
 *  'rein' over the lead in the hand; 'line' rides the car's drive, steps aside for the city overview, gold trails and the garage gate,
 *  and returns as the car pulls into its bay, where 'ARSANN — Saudi Arabia.' joins it (Figma 28:134 pairing). */
export const SCENE3_SHOTS: Scene03Shot[] = [
  { id: 'road', scene: 3, at: [0.16, 0.21, 0.34, 0.40], en: { head: 'Where the horse walked, the corridor runs.' }, ar: { head: 'حيث سار الحصان، يمتدّ الممرّ.' } },
  { id: 'guide', scene: 3, at: [0.47, 0.53, 0.66, 0.69], en: { head: 'From horses to intelligent mobility.' }, ar: { head: 'من الخيل إلى التنقّل الذكي.' }, arLeft: true },
  { id: 'rein', scene: 3, at: [0.72, 0.77, 0.85, 0.89], en: { head: 'From movement to mobility intelligence.', sub: 'ARSANN' }, ar: { head: 'من الحركة إلى ذكاء التنقّل.', sub: 'أرسان' } },
  { id: 'line', scene: 3, at: [0.89, 0.93, 1.2, 1.3], gap4: [0.26, 0.32, 0.84, 0.88], subScene: 4, subAt: [0.88, 0.93], en: { head: '2026 — The same road.', sub: 'ARSANN — Saudi Arabia.' }, ar: { head: '٢٠٢٦ — الطريق نفسه.', sub: 'أرسان — المملكة العربية السعودية.' } },
];
/** Landing (Figma 28:28): the first copy of the story, over the start of the desert dive. Driven by Scene 02's own 0..1 progress. */
/** at: in, full, leaving, out (landing progress). atShort (ARS-211, the short landing): about the same 20 vh on screen as before */
export const SCENE2_LANDING = { at: [0.06, 0.12, 0.30, 0.38] as [number, number, number, number], atShort: [0.03, 0.1, 0.45, 0.58] as [number, number, number, number], en: { head: 'A journey begins.', sub: '2017' }, ar: { head: 'تبدأ الرحلة.', sub: '٢٠١٧' } };
export const SCENE2_EYEBROW: Record<Lang, string> = { en: '02 — THE DIVE', ar: '٠٢ — الهبوط' };
export const SCENE3_EYEBROW: Record<Lang, string> = { en: '03 — HERITAGE', ar: '٠٣ — الإرث' };
/** The car drive (Scene 04 in the story brief): the 'line' block carries over into it, so its eyebrow and the scene number switch there. Arabic names are drafts for PM review. */
export const SCENE4_EYEBROW: Record<Lang, string> = { en: '04 — THE JOURNEY', ar: '٠٤ — الرحلة' };
export const SCENE4_NUM: Record<Lang, string> = { en: '04', ar: '٠٤' };
export const SCENE3_NUM: Record<Lang, string> = { en: '03', ar: '٠٣' };
/** Tesla drive: Blender scene03_corridor (v5 daylight) rendered to a WebP sequence (every 2nd frame of 348 @ 24 fps) in public/frames/car. */
export const CAR_FRAMES = 174;
