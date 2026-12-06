import type { Lang } from './scene01';
/** Scene 05 Paid parking (plan §1 s04, §11). Driven by storyProgress('paid'). Arabic is drafted by Claude for owner/PM review. */
export const SCENE5 = {
  /** [fade-in start, fully in, start fading out, fully out] on Scene 05's own 0..1 progress (it holds to the end until Scene 06 exists) */
  at: [0.05, 0.13, 1.2, 1.3] as [number, number, number, number],
  /** the service list comes in once the camera has turned toward the entry */
  listAt: [0.42, 0.52] as [number, number],
  en: { head: 'Parking. Without the friction.', services: ['Paid parking', 'Ticketless access', 'ANPR', 'Digital payments', 'Parking guidance', 'Occupancy management'] },
  ar: { head: 'مواقف، بلا عناء.', services: ['المواقف المدفوعة', 'دخول بلا تذاكر', 'قراءة لوحات المركبات', 'المدفوعات الرقمية', 'إرشاد المواقف', 'إدارة الإشغال'] },
};
export const SCENE5_EYEBROW: Record<Lang, string> = { en: '05 — PAID PARKING', ar: '٠٥ — المواقف المدفوعة' };
export const SCENE5_NUM: Record<Lang, string> = { en: '05', ar: '٠٥' };
