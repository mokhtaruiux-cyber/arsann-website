/** ARS-151 Scene 17 (owner 2026-12-15): the reference's closing card over Scene 16's last view, the menu's scene index and its sections.
 *  English and Arabic of the line, "ARSANN — Saudi Arabia.", the cities, the menu's section lines and "Scene index" are the reference's
 *  (reference/arsann-world-immersive WEBSITE_CONTENT.md). The buttons' Arabic and the scene names' title case are drafts (the names are
 *  the scene eyebrows). */
import type { Lang } from './scene01';

export const SCENE17 = {
  en: { head: '', origin: '', cities: 'Jeddah · Riyadh · Makkah', email: 'hello@arsann.sa',
    cta: { explore: '', solutions: '', projects: '', contact: '' } },
  ar: { head: '', origin: '', cities: 'جدة · الرياض · مكة', email: 'hello@arsann.sa',
    cta: { explore: '', solutions: '', projects: '', contact: '' } },
} as const;
export const SCENE17_NUM = { en: '17', ar: '١٧' };

/** the card's buttons: a scene to jump to, the menu (scene index), or an email */
export const SCENE17_CTA: { id: keyof typeof SCENE17.en.cta; scene?: string; menu?: true; mail?: true }[] = [
  { id: 'explore', menu: true }, { id: 'solutions', scene: 'paid' }, { id: 'projects', scene: 'scale' }, { id: 'contact', mail: true },
];

/** header items → the scene they jump to (owner 2026-12-15); an item whose scene is not live keeps today's behaviour (no destination) */
export const NAV_SCENES: Record<string, string> = { solutions: 'paid', technology: 'hardware', projects: 'scale', about: 'earth', contact: 'final' };

/** the menu's line under each header item (the reference's menu panel) */
export const MENU_LINES: Record<Lang, Record<string, string>> = {
  en: { solutions: 'Paid parking, valet, on-street, EV, steam wash', technology: 'Infrastructure and the Parking OS', projects: 'Locations across the Kingdom', about: 'From horses to intelligent mobility', contact: 'Jeddah · Riyadh · Makkah' },
  ar: { solutions: 'مواقف مدفوعة، صفّ سيارات، شوارع، شحن، غسيل بالبخار', technology: 'البنية التحتية ونظام تشغيل المواقف', projects: 'مواقع في أنحاء المملكة', about: 'من الخيل إلى التنقّل الذكي', contact: 'جدة · الرياض · مكة' },
};
export const MENU_INDEX = { en: 'Scene index', ar: 'فهرس المشاهد' };

/** scene index names (the scene eyebrows, in sentence case) */
export const SCENE_NAMES: Record<string, { en: string; ar: string }> = {
  earth: { en: 'Origin', ar: 'البداية' }, landing: { en: 'The dive', ar: 'الهبوط' }, horse: { en: 'Heritage', ar: 'الإرث' }, car: { en: 'The journey', ar: 'الرحلة' },
  paid: { en: 'Paid parking', ar: 'المواقف المدفوعة' }, hardware: { en: 'Hardware', ar: 'المعدّات' }, ticketless: { en: 'Ticketless', ar: 'بلا تذاكر' },
  ev: { en: 'EV charging', ar: 'شحن المركبات الكهربائية' }, valet: { en: 'Valet', ar: 'خدمة صفّ السيارات' }, onstreet: { en: 'On-street', ar: 'المواقف على الشارع' },
  wash: { en: 'Steam wash', ar: 'الغسيل بالبخار' }, digital: { en: 'Operating system', ar: 'نظام التشغيل' }, app: { en: 'App', ar: 'التطبيق' },
  scale: { en: 'Scale', ar: 'الانتشار' }, sectors: { en: 'Sectors', ar: 'القطاعات' }, corridor: { en: 'The corridor', ar: 'الممر' }, final: { en: 'Explore', ar: 'استكشف' },
};
