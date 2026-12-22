import type { Lang } from './scene01';
import { PLATE_EN, PLATE_AR } from '@/lib/scene04/plateNumber';   // owner, 2026-12-21: our car's plate replaces RUH 4821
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

/** Scene 06 The hardware of arrival (plan §1 s09, §11): heading and the 8-item list. Driven by storyProgress('hardware'). Arabic drafted for review. */
export const SCENE6 = {
  at: [0.05, 0.13, 1.2, 1.3] as [number, number, number, number],
  listAt: [0.35, 0.47] as [number, number],
  en: { head: 'The hardware of arrival.', services: ['ANPR cameras', 'CCTV', 'Barriers', 'Parking meters', 'Space sensors', 'Digital signage · guidance', 'Entry & exit terminals', 'Payment systems · EV chargers'] },
  ar: { head: 'معدّات الوصول.', services: ['كاميرات قراءة اللوحات', 'كاميرات المراقبة', 'الحواجز', 'عدّادات المواقف', 'حسّاسات المواقف', 'اللوحات الرقمية · الإرشاد', 'أجهزة الدخول والخروج', 'أنظمة الدفع · شواحن المركبات الكهربائية'] },
};
export const SCENE6_EYEBROW: Record<Lang, string> = { en: '06 — HARDWARE', ar: '٠٦ — المعدّات' };
export const SCENE6_NUM: Record<Lang, string> = { en: '06', ar: '٠٦' };

/** Scene 07 Ticketless (plan §1 s12, §11): "No ticket. No stop. Just arrive." and the 5-step bar that fills as the car rolls up entry lane 01.
 *  `step` = Scene 07 progress at which each step lights, matched to the film: plate read as the camera nears the portal, Barrier 01 lifting from frame 800,
 *  fully open at 818 (Scene 07 runs film frames 721–960). Arabic drafted for review. */
export const SCENE7 = {
  at: [0.04, 0.12, 1.2, 1.3] as [number, number, number, number],
  stepsAt: [0.08, 0.16] as [number, number],
  step: [0.12, 0.22, 0.28, 0.33, 0.40],
  en: { head: 'No ticket. No stop. Just arrive.', steps: [['Vehicle', PLATE_EN], ['Camera', 'ANPR 01 · read'], ['Arsann OS', 'matched · 0.4 s'], ['Account', 'paid · wallet'], ['Access', 'barrier open']] as [string, string][] },
  ar: { head: 'بلا تذكرة. بلا توقف. فقط وصول.', steps: [['المركبة', PLATE_AR], ['الكاميرا', 'ANPR ٠١ · تمت القراءة'], ['نظام أرسان', 'مطابقة · ٠٫٤ ث'], ['الحساب', 'مدفوع · المحفظة'], ['الدخول', 'الحاجز مفتوح']] as [string, string][] },
};
export const SCENE7_EYEBROW: Record<Lang, string> = { en: '07 — TICKETLESS', ar: '٠٧ — بلا تذاكر' };
export const SCENE7_NUM: Record<Lang, string> = { en: '07', ar: '٠٧' };

/** Scene 08 EV charging (plan §1 s07): off-street EV in the garage (charging post on the bay 04/05 line with the parked car plugged in, wall boxes on the
 *  right-hand piers). On-street EV comes with batch B. Driven by storyProgress('ev'). Arabic drafted for review. */
export const SCENE8 = {
  at: [0.04, 0.12, 1.2, 1.3] as [number, number, number, number],
  listAt: [0.4, 0.5] as [number, number],
  en: { head: 'Park. Charge. Move.', services: ['Off-street EV charging', 'On-street EV charging', 'Charger · vehicle · session', 'Payment', 'Occupancy'] },
  ar: { head: 'اركن. اشحن. انطلق.', services: ['شحن المركبات داخل المواقف', 'شحن المركبات على الشارع', 'الشاحن · المركبة · الجلسة', 'الدفع', 'الإشغال'] },
};
export const SCENE8_EYEBROW: Record<Lang, string> = { en: '08 — EV CHARGING', ar: '٠٨ — شحن المركبات الكهربائية' };
export const SCENE8_NUM: Record<Lang, string> = { en: '08', ar: '٠٨' };

/** Scene 09 Valet (plan §1, batch B): our car unplugs, drives out of the garage and up a new side street to the CB Hotel canopy while the camera
 *  rises over the city, then comes down to eye level as it rolls to the valet podium (film frames 1201–1744: turns into the hotel lane at 1605 ≈ 0.75,
 *  stops at 1680 ≈ 0.88). No valet person: the system shows itself as a digital ticket. `step` = Scene 09 progress at which each ticket state lights.
 *  Driven by storyProgress('valet'). Arabic drafted for review. */
export const SCENE9 = {
  at: [0.04, 0.12, 1.2, 1.3] as [number, number, number, number],
  stepsAt: [0.72, 0.78] as [number, number],
  step: [0.80, 0.90, 0.96],
  en: { head: 'Hospitality, engineered.', sub: 'Registered, parked, returned — every step an event.', steps: [['Registered', `${PLATE_EN} · podium 01`], ['Parked', 'keys in cabinet · bay B2'], ['Returned', 'on request · 4 min']] as [string, string][] },
  ar: { head: 'ضيافة بهندسة دقيقة.', sub: 'تسجيل، صفّ، إعادة — كل خطوة حدث.', steps: [['مسجّلة', `${PLATE_AR} · المنصة ٠١`], ['مصفوفة', 'المفاتيح في الخزانة · الموقف B2'], ['مُعادة', 'عند الطلب · ٤ دقائق']] as [string, string][] },
};
export const SCENE9_EYEBROW: Record<Lang, string> = { en: '09 — VALET', ar: '٠٩ — خدمة صفّ السيارات' };
export const SCENE9_NUM: Record<Lang, string> = { en: '09', ar: '٠٩' };

/** Scene 10 On-street (plan s06, batch B): on the side street our car drove up in Scene 09 — 60° bays with in-ground sensors (red/green), pay meters,
 *  a guidance sign, two on-street EV bays (one charging). Our car stays at the valet. Film frames 1745–1984; the camera is down on the street from
 *  ≈ 0.53 and glides along the bays. Driven by storyProgress('onstreet'). Arabic drafted for review. */
export const SCENE10 = {
  at: [0.04, 0.12, 1.2, 1.3] as [number, number, number, number],
  listAt: [0.58, 0.68] as [number, number],   // as our car drives down past the bays
  en: { head: 'One street. One system.', services: ['Meters', 'Sensors', 'Payment', 'Guidance', 'On-street EV charging'] },
  ar: { head: 'شارع واحد. نظام واحد.', services: ['العدّادات', 'الحسّاسات', 'الدفع', 'الإرشاد', 'شحن المركبات على الشارع'] },
};
export const SCENE10_EYEBROW: Record<Lang, string> = { en: '10 — ON-STREET', ar: '١٠ — المواقف على الشارع' };
export const SCENE10_NUM: Record<Lang, string> = { en: '10', ar: '١٠' };

/** Scene 11 Steam wash (plan s08, batch B): our car pulls out of street bay 10, drives round to a new open steam-wash lot north of the garage and
 *  stops under the canopy; steam sweeps from the front of the car to the rear and the status post turns READY → STEAMING → DONE. No attendant
 *  (as Scene 09: the system is shown). Text from the reference. Driven by storyProgress('wash'). Arabic drafted for review. */
export const SCENE11 = {
  at: [0.04, 0.12, 1.2, 1.3] as [number, number, number, number],
  subAt: [0.7, 0.77] as [number, number],   // once the steam starts (film 2603 of 2262–2749)
  en: { head: 'Steam. Not water.', sub: 'A premium amenity inside the journey.' },
  ar: { head: 'بالبخار، لا بالماء.', sub: 'خدمة متميّزة ضمن الرحلة.' },
};
export const SCENE11_EYEBROW: Record<Lang, string> = { en: '11 — STEAM WASH', ar: '١١ — الغسيل بالبخار' };
export const SCENE11_NUM: Record<Lang, string> = { en: '11', ar: '١١' };

/** Scene 12 One operating system (plan §1 s10, batch C; owner 2026-12-13: night city + blue data layer). Night falls as the camera rises out of the
 *  wash (film 2790–2920 of 2750–3109 ≈ 0.11–0.47), our car's route draws itself in blue (≈ 0.42–0.69), rings pulse over the five service sites
 *  (≈ 0.54–0.74). Four data panels (page UI) then show the plan's eight sets as two pages of four. Panel figures are the reference's demo
 *  values, not live data; PM/ARSANN own the final copy. Driven by storyProgress('digital'). Arabic drafted for review. */
export const SCENE12 = {
  at: [0.12, 0.22, 1.2, 1.3] as [number, number, number, number],
  subAt: [0.45, 0.52] as [number, number],
  panelsAt: [0.6, 0.68] as [number, number],
  swapAt: [0.8, 0.85] as [number, number],   // first page of four → second page
  en: {
    head: 'One operating system. Every movement.', sub: 'The physical city, as the Arsann Parking OS sees it.',
    panels: [
      ['Live occupancy · Site 042', '1,284 / 1,520', 'B1 412 · B2 498 · B3 374'], ['ANPR · Entry 02', '3.1 s', `average entry · ${PLATE_EN} read`],
      ['Valet operations · Hotel', '38', 'vehicles in custody'], ['EV charging · Level 1', '6 / 8', 'chargers in use'],
      ['Revenue · Site 042', '| 18,420', 'today'], ['Device health · All sites', '212 / 214', 'devices online'],
      ['Parking duration · Street', '1 h 42 m', 'average stay'], ['Steam wash · Active bay', '27', 'washes today'],
    ] as [string, string, string][],
  },
  ar: {
    head: 'نظام تشغيل واحد. كل حركة.', sub: 'المدينة كما يراها نظام أرسان لإدارة المواقف.',
    panels: [
      ['الإشغال المباشر · الموقع ٠٤٢', '١٬٢٨٤ / ١٬٥٢٠', 'B1 ٤١٢ · B2 ٤٩٨ · B3 ٣٧٤'], ['قراءة اللوحات · المدخل ٠٢', '٣٫١ ث', `متوسط الدخول · قراءة ${PLATE_AR}`],
      ['صفّ السيارات · الفندق', '٣٨', 'مركبة في العهدة'], ['شحن المركبات · الطابق ١', '٦ / ٨', 'شواحن قيد الاستخدام'],
      ['الإيرادات · الموقع ٠٤٢', '١٨٬٤٢٠ |', 'اليوم'], ['سلامة الأجهزة · جميع المواقع', '٢١٢ / ٢١٤', 'جهاز متصل'],
      ['مدة الوقوف · الشارع', '١ س ٤٢ د', 'متوسط المدة'], ['الغسيل بالبخار · الموقف النشط', '٢٧', 'غسلة اليوم'],
    ] as [string, string, string][],
  },
};
// '|' in a panel value is the Saudi riyal sign: the page draws it with the owner's IcoMoon riyal font (public/fonts/ArsannRiyal-icomoon.ttf),
// to the left of the amount in both languages.
export const SCENE12_EYEBROW: Record<Lang, string> = { en: '12 — OPERATING SYSTEM', ar: '١٢ — نظام التشغيل' };
export const SCENE12_NUM: Record<Lang, string> = { en: '12', ar: '١٢' };

/** Scene 13 App (ARS-144, owner 2026-12-13): the app picks Al Andalus Tower · P2 and the camera flies there through the night city; the phone
 *  shows Riyadh · 21:40 (owner's choice, our landing city at night). Copy and list from the reference; Arabic drafted, awaits owner/PM review. */
export const SCENE13 = {
  at: [0.04, 0.12, 1.2, 1.3] as [number, number, number, number],
  subAt: [0.3, 0.38] as [number, number],
  phoneAt: [0.02, 0.1] as [number, number],
  pickAt: 0.18,                                         // the first row is chosen (the camera starts to lean toward the garage)
  goAt: 0.24,                                           // "Navigate" pressed: the flight
  phoneOut: [0.6, 0.68] as [number, number],            // phones only: the mock-up leaves so the garage label has the screen
  en: {
    head: 'The city in your hand.', sub: 'Find. Enter. Pay. Request. Charge.',
    status: 'Riyadh · 21:40', title: 'Nearby', free: 'Free',
    rows: [['Al Andalus Tower', 'P2', '118'], ['Mall car park', 'L1', '236'], ['The Hotel', 'Valet', '38'], ['King Abdulaziz Rd', 'Street', '3']] as [string, string, string][],
    actions: ['Navigate', 'Request valet'] as [string, string],
    tabs: ['Find', 'Pay', 'Charge', 'History'],
  },
  ar: {
    head: 'المدينة في يدك.', sub: 'ابحث. ادخل. ادفع. اطلب. اشحن.',
    status: 'الرياض · ٢١:٤٠', title: 'بالقرب منك', free: 'متاح',
    rows: [['برج الأندلس', 'P2', '١١٨'], ['موقف المول', 'L1', '٢٣٦'], ['الفندق', 'صفّ السيارات', '٣٨'], ['طريق الملك عبدالعزيز', 'الشارع', '٣']] as [string, string, string][],
    actions: ['ابدأ الملاحة', 'اطلب سيارتك'] as [string, string],
    tabs: ['ابحث', 'ادفع', 'اشحن', 'السجل'],
  },
};
export const SCENE13_EYEBROW: Record<Lang, string> = { en: '13 — APP', ar: '١٣ — التطبيق' };
export const SCENE13_NUM: Record<Lang, string> = { en: '13', ar: '١٣' };

/** Scene 14 Scale (ARS-145, owner 2026-12-14): our Earth over the Kingdom at night, reached through the dark from Scene 13's garage.
 *  Counters from the reference, confirmed by the owner 2026-12-22; each counts up in turn. Arabic drafted, awaits owner/PM review. */
export type Counter = { to: number; suf: string; label: string; still?: boolean };   // still: shown whole, not counted (24/7)
export const SCENE14 = {
  /** ARS-224: the four figures were confirmed by the owner on 2026-12-22 ("Figures are correct"). false: the counters stay off the page. */
  showCounters: true,
  at: [0.2, 0.3, 1.2, 1.3] as [number, number, number, number],
  countersAt: [0.3, 0.38] as [number, number],
  count: [0.34, 0.56] as [number, number],   // the first counter counts over this window, each next one 0.05 later
  en: {
    head: 'Across the Kingdom.',
    counters: [{ to: 100, suf: '+', label: 'Locations' }, { to: 10, suf: 'M+', label: 'Vehicle interactions a year' }, { to: 8, suf: '', label: 'Saudi cities' }, { to: 24, suf: '/7', label: 'Operations', still: true }] as Counter[],
  },
  ar: {
    head: 'في أنحاء المملكة.',
    counters: [{ to: 100, suf: '+', label: 'موقع' }, { to: 10, suf: ' مليون+', label: 'تفاعل مركبة سنوياً' }, { to: 8, suf: '', label: 'مدن سعودية' }, { to: 24, suf: '/٧', label: 'تشغيل على مدار الساعة', still: true }] as Counter[],
  },
};
export const SCENE14_EYEBROW: Record<Lang, string> = { en: '14 — SCALE', ar: '١٤ — الانتشار' };
export const SCENE14_NUM: Record<Lang, string> = { en: '14', ar: '١٤' };

/** Scene 15 Sectors (ARS-146, owner 2026-12-14): the city again by day, from a high three-quarter view gliding up the boulevard and slowing
 *  over one existing place per sector, in route order (south to north). A card per sector with a counter (01 / 08) and a dash row; names and
 *  lines from the reference, no heading of our own. Arabic drafted, awaits owner/PM review. Timings are FILM frames into Scene 15
 *  (550 frames; the camera stops at 70 + 60 * i, Blender script a15_scene15_sectors.py), so the card follows the camera exactly. */
export const SCENE15 = {
  frames: 550,
  stops: [70, 130, 190, 250, 310, 370, 430, 490],
  in: [46, 58] as [number, number],       // the eyebrow, counter, dash row and first card come in as the dark finishes lifting
  swap: 8,                                  // a card goes over the 8 frames before the midpoint between two stops, the next comes in over the 8 after it
  en: [
    { name: 'Entertainment', line: 'Large-scale traffic management.' },
    { name: 'Business districts', line: 'Ticketless every morning.' },
    { name: 'Public parking', line: 'Smart meters, fair streets.' },
    { name: 'Healthcare', line: 'High-throughput parking.' },
    { name: 'Residential', line: 'Permits without paper.' },
    { name: 'Hospitality', line: 'Valet, engineered.' },
    { name: 'Retail', line: 'Guidance to the last bay.' },
    { name: 'Events', line: 'Arrival at scale.' },
  ],
  ar: [
    { name: 'الترفيه', line: 'إدارة حركة على نطاق واسع.' },
    { name: 'مناطق الأعمال', line: 'بلا تذاكر كل صباح.' },
    { name: 'المواقف العامة', line: 'عدادات ذكية وشوارع عادلة.' },
    { name: 'الرعاية الصحية', line: 'مواقف عالية الاستيعاب.' },
    { name: 'السكنية', line: 'تصاريح بلا ورق.' },
    { name: 'الضيافة', line: 'صفّ السيارات، بهندسة دقيقة.' },
    { name: 'التجزئة', line: 'إرشاد حتى آخر موقف.' },
    { name: 'الفعاليات', line: 'وصول على نطاق واسع.' },
  ],
};
export const SCENE15_EYEBROW: Record<Lang, string> = { en: '15 — SECTORS', ar: '١٥ — القطاعات' };
export const SCENE15_NUM: Record<Lang, string> = { en: '15', ar: '١٥' };

/** Scene 16 "The corridor" (ARS-147, owner 2026-12-14): the new desert road into our city at dusk, Kingdom Centre ahead. The heading is the
 *  reference's closing line (owner's choice); "ARSANN — Saudi Arabia." and the buttons belong to Scene 17's final card. Arabic drafted, awaits
 *  owner/PM review. Timings are FILM frames into Scene 16 (330 frames; the cut to the road is frame 14, Blender script a16_scene16_corridor.py). */
export const SCENE16 = {
  frames: 330,
  in: [60, 84] as [number, number],          // the eyebrow and heading come in once the road is out of the dark and moving
  en: { head: 'We don’t just manage parking. We orchestrate arrival.' },
  ar: { head: 'لا ندير المواقف فحسب، بل ننسّق الوصول.' },
};
export const SCENE16_EYEBROW: Record<Lang, string> = { en: '16 — THE CORRIDOR', ar: '١٦ — الممر' };
export const SCENE16_NUM: Record<Lang, string> = { en: '16', ar: '١٦' };
