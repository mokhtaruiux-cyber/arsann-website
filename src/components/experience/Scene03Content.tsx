'use client';
import { useEffect, useRef } from 'react';
import { DICT, type Lang } from '@/content/scene01';
import { SCENE3_EYEBROW, SCENE3_NUM, SCENE3_SHOTS, SCENE4_EYEBROW, SCENE4_NUM } from '@/content/scene03';
import { scene03Progress, scene04Progress, storyProgress } from '@/lib/scene01/progress';
import { SCENE5, SCENE5_EYEBROW, SCENE5_NUM, SCENE6, SCENE6_EYEBROW, SCENE6_NUM, SCENE7, SCENE7_EYEBROW, SCENE7_NUM, SCENE8, SCENE8_EYEBROW, SCENE8_NUM, SCENE9, SCENE9_EYEBROW, SCENE9_NUM, SCENE10, SCENE10_EYEBROW, SCENE10_NUM, SCENE11, SCENE11_EYEBROW, SCENE11_NUM, SCENE12, SCENE12_EYEBROW, SCENE12_NUM, SCENE13, SCENE13_EYEBROW, SCENE13_NUM, SCENE14, SCENE14_EYEBROW, SCENE14_NUM, SCENE15, SCENE15_EYEBROW, SCENE15_NUM, SCENE16, SCENE16_EYEBROW, SCENE16_NUM } from '@/content/scene05';
import { CORRIDOR, FINAL, SECTORS, corridor, darkness, final, scale, sectors } from '@/lib/scene01/scale';
import { SCENE17, SCENE17_CTA, SCENE17_NUM } from '@/content/final';
import { goToScene, isLive, storyNav } from '@/lib/story/nav';
import { asset } from '@/lib/asset';

const paid = storyProgress('paid'), hardware = storyProgress('hardware'), ticketless = storyProgress('ticketless'), ev = storyProgress('ev'), valet = storyProgress('valet'), onstreet = storyProgress('onstreet'), wash = storyProgress('wash'), digital = storyProgress('digital'), app = storyProgress('app');
import { Scene04, useCarMode } from './Scene04';
import { RiseWords, riseController } from '@/lib/text/rise';

/** '|' in a Scene 12 panel value is the Saudi riyal sign, drawn with the owner's IcoMoon riyal font (site.css .riyal); read aloud as the currency. */
/** a counter's value in the page's digits (Arabic-Indic in Arabic) */
const digits = (n: number, lang: Lang) => lang === 'ar' ? String(n).replace(/[0-9]/g, x => '٠١٢٣٤٥٦٧٨٩'[+x]) : String(n);
/** Scene 15's counter: 01 … 08 in English; Arabic without the leading zero (the Arabic-Indic zero is a dot: ٣ / ٨) */
const pad2 = (n: number, lang: Lang) => lang === 'ar' ? digits(n, lang) : String(n).padStart(2, '0');
const riyal = (v: string, lang: Lang) => v.includes('|')
  ? v.split(/(\|)/).map((x, i) => x === '|' ? <span key={i} className="riyal" role="img" aria-label={lang === 'ar' ? 'ريال سعودي' : 'Saudi riyals'}>|</span> : x)
  : v;
const ss = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Scene 03 + 04 text and car overlay. The shared desert canvas is mounted by Scene01Experience.
 *  The desert hands off to the Tesla drive: the gold lead and halter light up, then the scene cross-fades into the car. "Where the horse walked, the corridor runs." carries across the transition; "2026 — The same road." follows the car, and ARSANN appears when it parks. One block per shot, one set of ticks for the whole story.
 *  Everything is written straight to the DOM from the progress stores (no React re-render while scrolling). */
export function Scene03Content({ lang }: { lang: Lang }) {
  const root = useRef<HTMLDivElement>(null); const d = DICT[lang];
  const [carMode, carFailed] = useCarMode();
  useEffect(() => {
    const el = root.current; if (!el) return;
    const blocks = Array.from(el.querySelectorAll<HTMLElement>('[data-shot]')); const fill = el.querySelector<HTMLElement>('[data-fill]'); let fillAsked = 0;
    const heads = blocks.map(b => riseController(b, b.querySelector('[data-sub]') ? 'head' : 'all')); const subs = blocks.map(b => { const n = b.querySelector<HTMLElement>('[data-sub]'); return n ? riseController(n, 'sub') : null; });
    const brows = Array.from(el.querySelectorAll<HTMLElement>('[data-brow]')); const num = el.querySelector<HTMLElement>('[data-num]'); let inCar: boolean | null = null;
    const s5 = el.querySelector<HTMLElement>('[data-shot5]'), list5 = el.querySelector<HTMLElement>('[data-list5]'), head5 = s5 ? riseController(s5, 'all') : null; let in5 = false;
    const s6 = el.querySelector<HTMLElement>('[data-shot6]'), list6 = el.querySelector<HTMLElement>('[data-list6]'), head6 = s6 ? riseController(s6, 'all') : null; let in6 = false;
    const s7 = el.querySelector<HTMLElement>('[data-shot7]'), steps7 = el.querySelector<HTMLElement>('[data-steps7]'), head7 = s7 ? riseController(s7, 'all') : null; let in7 = false;
    const s8 = el.querySelector<HTMLElement>('[data-shot8]'), list8 = el.querySelector<HTMLElement>('[data-list8]'), head8 = s8 ? riseController(s8, 'all') : null; let in8 = false;
    const s9 = el.querySelector<HTMLElement>('[data-shot9]'), steps9 = el.querySelector<HTMLElement>('[data-steps9]'), head9 = s9 ? riseController(s9, 'head') : null, sub9 = s9?.querySelector<HTMLElement>('[data-sub9]'), subC9 = sub9 ? riseController(sub9, 'sub') : null; let in9 = false;
    const s10 = el.querySelector<HTMLElement>('[data-shot10]'), list10 = el.querySelector<HTMLElement>('[data-list10]'), head10 = s10 ? riseController(s10, 'all') : null; let in10 = false;
    const s11 = el.querySelector<HTMLElement>('[data-shot11]'), head11 = s11 ? riseController(s11, 'head') : null, sub11 = s11?.querySelector<HTMLElement>('[data-sub11]'), subC11 = sub11 ? riseController(sub11, 'sub') : null; let in11 = false;
    const s12 = el.querySelector<HTMLElement>('[data-shot12]'), head12 = s12 ? riseController(s12, 'head') : null, sub12 = s12?.querySelector<HTMLElement>('[data-sub12]'), subC12 = sub12 ? riseController(sub12, 'sub') : null; let in12 = false;
    const panels12 = el.querySelector<HTMLElement>('[data-panels12]'), faces12 = Array.from(el.querySelectorAll<HTMLElement>('[data-face12]'));
    const s13 = el.querySelector<HTMLElement>('[data-shot13]'), head13 = s13 ? riseController(s13, 'head') : null, sub13 = s13?.querySelector<HTMLElement>('[data-sub13]'), subC13 = sub13 ? riseController(sub13, 'sub') : null; let in13 = false;
    const s14 = el.querySelector<HTMLElement>('[data-shot14]'), head14 = s14 ? riseController(s14, 'head') : null, counters14 = el.querySelector<HTMLElement>('[data-counters14]'), nums14 = Array.from(el.querySelectorAll<HTMLElement>('[data-n14]')), dark14 = el.querySelector<HTMLElement>('[data-dark14]'); let in14 = false;
    const s15 = el.querySelector<HTMLElement>('[data-shot15]'), cards15 = Array.from(el.querySelectorAll<HTMLElement>('[data-card15]')), heads15 = cards15.map(c => riseController(c, 'head')), subs15 = cards15.map(c => { const n = c.querySelector<HTMLElement>('[data-sub]'); return n ? riseController(n, 'sub') : null; });
    const i15 = el.querySelector<HTMLElement>('[data-i15]'), dashes15 = Array.from(el.querySelectorAll<HTMLElement>('[data-dash15]')); let in15 = false;
    const s16 = el.querySelector<HTMLElement>('[data-shot16]'), head16 = s16 ? riseController(s16, 'head') : null; let in16 = false;
    // ARS-151: Scene 17's card: the line rises in, then the lockup, then the buttons and the contact line; a shade under it for legibility
    const s17 = el.querySelector<HTMLElement>('[data-shot17]'), h17 = el.querySelector<HTMLElement>('[data-head17]'), head17 = h17 ? riseController(h17, 'head') : null, mark17 = el.querySelector<HTMLElement>('[data-mark17]'), cta17 = el.querySelector<HTMLElement>('[data-cta17]'), shade17 = el.querySelector<HTMLElement>('[data-shade17]'); let in17 = false;
    const phone13 = el.querySelector<HTMLElement>('[data-phone13]'), pick13 = el.querySelector<HTMLElement>('[data-pick13]'), go13 = el.querySelector<HTMLElement>('[data-go13]'), narrow = window.matchMedia('(max-width: 640px)');
    const step9 = Array.from(el.querySelectorAll<HTMLElement>('[data-step9]'));
    const step7 = Array.from(el.querySelectorAll<HTMLElement>('[data-step7]'));
    const scrim = el.querySelector<HTMLElement>('[data-scrim]'); const sun = el.querySelector<HTMLElement>('[data-sun]'); const ui = el.querySelector<HTMLElement>('[data-ui]');
    const apply = () => {
      const p3 = scene03Progress.ref.current, p4 = scene04Progress.ref.current;
      el.style.visibility = p3 > 0 || p4 > 0 ? 'visible' : 'hidden';
      let textOpacity = 0;
      SCENE3_SHOTS.forEach((sh, i) => {
        const p = sh.scene === 3 ? p3 : p4; const [a, b, c, e] = sh.at;
        const bl = blocks[i]; if (bl) {
          const g = sh.gap4; const v = ss(a, b, p) * (1 - ss(c, e, p)) * (g ? 1 - ss(g[0], g[1], p4) * (1 - ss(g[2], g[3], p4)) : 1) * (1 - ss(0, 0.05, paid.ref.current)); textOpacity=Math.max(textOpacity,v); bl.style.opacity = String(v); bl.style.visibility = v > 0.01 ? 'visible' : 'hidden'; heads[i].set(v > 0.01); bl.style.transform = `translate3d(0, ${((1 - ss(a, b, p)) * 18 + ss(c, e, p) * -10 + (g ? (ss(g[0], g[1], p4) - ss(g[2], g[3], p4)) * -10 : 0)).toFixed(1)}px, 0)`;
          if (sh.subAt) { const sub = bl.querySelector<HTMLElement>('[data-sub]'); if (sub) { const so = ss(sh.subAt[0], sh.subAt[1], sh.subScene===4 ? p4 : sh.subScene===3 ? p3 : p); sub.style.opacity = String(so); subs[i]?.set(so > 0.01 && v > 0.01); sub.style.transform = `translate3d(0, ${((1 - so) * 12).toFixed(1)}px, 0)`; } }
        }
      });
      const p5 = paid.ref.current, p6 = hardware.ref.current, [a5, b5, c5, e5] = SCENE5.at, v5 = ss(a5, b5, p5) * (1 - ss(c5, e5, p5)) * (1 - ss(0, 0.05, p6));
      const [a6, b6, c6, e6] = SCENE6.at, v6 = ss(a6, b6, p6) * (1 - ss(c6, e6, p6)) * (1 - ss(0, 0.04, ticketless.ref.current));
      const p7 = ticketless.ref.current, [a7, b7, c7, e7] = SCENE7.at, v7 = ss(a7, b7, p7) * (1 - ss(c7, e7, p7)) * (1 - ss(0, 0.04, ev.ref.current));
      const p8 = ev.ref.current, [a8, b8, c8, e8] = SCENE8.at, v8 = ss(a8, b8, p8) * (1 - ss(c8, e8, p8)) * (1 - ss(0, 0.04, valet.ref.current));
      const p9 = valet.ref.current, [a9, b9, c9, e9] = SCENE9.at, v9 = ss(a9, b9, p9) * (1 - ss(c9, e9, p9)) * (1 - ss(0, 0.04, onstreet.ref.current));
      const p10 = onstreet.ref.current, [a10, b10, c10, e10] = SCENE10.at, v10 = ss(a10, b10, p10) * (1 - ss(c10, e10, p10)) * (1 - ss(0, 0.04, wash.ref.current));
      const p11 = wash.ref.current, [a11, b11, c11, e11] = SCENE11.at, v11 = ss(a11, b11, p11) * (1 - ss(c11, e11, p11)) * (1 - ss(0, 0.04, digital.ref.current));
      const p12 = digital.ref.current, [a12, b12, c12, e12] = SCENE12.at, out12 = 1 - ss(0, 0.04, app.ref.current), v12 = ss(a12, b12, p12) * (1 - ss(c12, e12, p12)) * out12;
      // Scene 15 (ARS-146): film frames into the scene, as the car canvas shows them (Scene04CarLive frame())
      const p15 = sectors.ref.current, k15 = p15 * SCENE15.frames - 1, out14 = 1 - ss(SECTORS.dark[0], SECTORS.dark[1], p15), st15 = SCENE15.stops, w15 = SCENE15.swap;
      // Scene 16 (ARS-147): Scene 15's card goes into the dark with its view; the heading comes in over the road (film frames into Scene 16)
      const p16 = corridor.ref.current, k16 = p16 * SCENE16.frames - 1, out15 = 1 - ss(CORRIDOR.dark[0], CORRIDOR.dark[1], p16);
      const p17 = final.ref.current, out16 = 1 - ss(FINAL.out16[0], FINAL.out16[1], p17);
      if (s17) { const vh = p17 > 0 ? ss(FINAL.head[0], FINAL.head[1], p17) : 0, vm = p17 > 0 ? ss(FINAL.mark[0], FINAL.mark[1], p17) : 0, vc = p17 > 0 ? ss(FINAL.cta[0], FINAL.cta[1], p17) : 0;
        // out of the page until Scene 17 (display none): even transparent, the card and its full-screen shade are layers the browser composites over every scene
        s17.style.display = p17 > 0 ? '' : 'none'; s17.style.visibility = vh > 0.01 ? 'visible' : 'hidden'; head17?.set(vh > 0.01);
        if (h17) { h17.style.opacity = String(vh); h17.style.transform = `translate3d(0, ${((1 - vh) * 18).toFixed(1)}px, 0)`; }
        if (mark17) { mark17.style.opacity = String(vm); mark17.style.transform = `translate3d(0, ${((1 - vm) * 14).toFixed(1)}px, 0)`; }
        if (cta17) { cta17.style.opacity = String(vc); cta17.style.transform = `translate3d(0, ${((1 - vc) * 14).toFixed(1)}px, 0)`; cta17.style.visibility = vc > 0.01 ? 'visible' : 'hidden'; cta17.dataset.live = String(vc > 0.6); }
        if (shade17) { shade17.style.opacity = String(vh); shade17.style.display = vh > 0 ? '' : 'none'; } }
      if (s16) { const v = p16 > 0 ? ss(SCENE16.in[0], SCENE16.in[1], k16) * out16 : 0; s16.style.opacity = String(v); s16.style.visibility = v > 0.01 ? 'visible' : 'hidden'; head16?.set(v > 0.01);
        s16.style.transform = `translate3d(0, ${((1 - v) * 18).toFixed(1)}px, 0)`; textOpacity = Math.max(textOpacity, v); }
      const p14 = scale.ref.current, [a14, b14, c14, e14] = SCENE14.at, v14 = ss(a14, b14, p14) * (1 - ss(c14, e14, p14)) * out14, out13 = 1 - ss(0, 0.04, p14);
      if (s15) { const v = p15 > 0 ? ss(SCENE15.in[0], SCENE15.in[1], k15) * out15 : 0; s15.style.opacity = String(v); s15.style.visibility = v > 0.01 ? 'visible' : 'hidden'; s15.style.transform = `translate3d(0, ${((1 - v) * 18).toFixed(1)}px, 0)`; textOpacity = Math.max(textOpacity, v);
        const mid = (i: number) => (st15[i] + st15[i + 1]) / 2;
        cards15.forEach((c, i) => { const o = v * (i === 0 ? 1 : ss(mid(i - 1), mid(i - 1) + w15, k15)) * (i === st15.length - 1 ? 1 : 1 - ss(mid(i) - w15, mid(i), k15));
          c.style.opacity = String(o); c.style.visibility = o > 0.01 ? 'visible' : 'hidden'; heads15[i].set(o > 0.01); subs15[i]?.set(o > 0.01); });
        let at = 0; for (let i = 0; i < st15.length - 1; i++) if (k15 >= mid(i)) at = i + 1;
        const txt = pad2(at + 1, lang); if (i15 && i15.textContent !== txt) i15.textContent = txt;
        dashes15.forEach((d, i) => { const on = String(i === at); if (d.dataset.active !== on) d.dataset.active = on; }); }
      if (dark14) { const dk = darkness(p14); dark14.style.opacity = String(dk); dark14.style.visibility = dk > 0.001 ? 'visible' : 'hidden'; }
      if (s14) { s14.style.opacity = String(v14); s14.style.visibility = v14 > 0.01 ? 'visible' : 'hidden'; head14?.set(v14 > 0.01); s14.style.transform = `translate3d(0, ${((1 - ss(a14, b14, p14)) * 18).toFixed(1)}px, 0)`; textOpacity = Math.max(textOpacity, v14); }
      if (counters14) { const co = ss(SCENE14.countersAt[0], SCENE14.countersAt[1], p14); counters14.style.opacity = String(co); counters14.style.transform = `translate3d(0, ${((1 - co) * 12).toFixed(1)}px, 0)`;
        nums14.forEach((n, i) => { const c = SCENE14[lang].counters[i], t = ss(SCENE14.count[0] + 0.05 * i, SCENE14.count[1] + 0.05 * i, p14), txt = digits(c.still ? c.to : Math.round(c.to * t), lang); if (n.textContent !== txt) n.textContent = txt; }); }
      const p13 = app.ref.current, [a13, b13, c13, e13] = SCENE13.at, v13 = ss(a13, b13, p13) * (1 - ss(c13, e13, p13)) * out13;
      if (s13) { s13.style.opacity = String(v13); s13.style.visibility = v13 > 0.01 ? 'visible' : 'hidden'; head13?.set(v13 > 0.01); s13.style.transform = `translate3d(0, ${((1 - ss(a13, b13, p13)) * 18).toFixed(1)}px, 0)`; textOpacity = Math.max(textOpacity, v13); }
      if (sub13) { const so = ss(SCENE13.subAt[0], SCENE13.subAt[1], p13); sub13.style.opacity = String(so); subC13?.set(so > 0.01 && v13 > 0.01); sub13.style.transform = `translate3d(0, ${((1 - so) * 12).toFixed(1)}px, 0)`; }
      if (phone13) { const pin = ss(SCENE13.phoneAt[0], SCENE13.phoneAt[1], p13), pout = narrow.matches ? ss(SCENE13.phoneOut[0], SCENE13.phoneOut[1], p13) : 0, po = pin * (1 - pout) * (1 - ss(c13, e13, p13)) * out13;
        phone13.style.opacity = String(po); phone13.style.visibility = po > 0.01 ? 'visible' : 'hidden'; phone13.style.transform = `translate3d(0, ${((1 - pin) * 24 - pout * 16).toFixed(1)}px, 0)`;
        pick13?.setAttribute('data-on', String(p13 >= SCENE13.pickAt)); go13?.setAttribute('data-on', String(p13 >= SCENE13.goAt)); }
      if (s12) { s12.style.opacity = String(v12); s12.style.visibility = v12 > 0.01 ? 'visible' : 'hidden'; head12?.set(v12 > 0.01); s12.style.transform = `translate3d(0, ${((1 - ss(a12, b12, p12)) * 18).toFixed(1)}px, 0)`; textOpacity = Math.max(textOpacity, v12); }
      if (sub12) { const so = ss(SCENE12.subAt[0], SCENE12.subAt[1], p12) * out12; sub12.style.opacity = String(so); subC12?.set(so > 0.01 && v12 > 0.01); sub12.style.transform = `translate3d(0, ${((1 - so) * 12).toFixed(1)}px, 0)`; }
      if (panels12) { const po = ss(SCENE12.panelsAt[0], SCENE12.panelsAt[1], p12) * (1 - ss(c12, e12, p12)) * out12, sw = ss(SCENE12.swapAt[0], SCENE12.swapAt[1], p12);
        panels12.style.opacity = String(po); panels12.style.visibility = po > 0.01 ? 'visible' : 'hidden'; panels12.style.transform = `translate3d(0, ${((1 - po) * 12).toFixed(1)}px, 0)`;
        faces12.forEach(f => { const second = f.dataset.face12 === '1', o = second ? sw : 1 - sw; f.style.opacity = String(o); f.style.transform = `translate3d(0, ${((second ? 1 - sw : -sw) * 8).toFixed(1)}px, 0)`; }); }
      if (s11) { s11.style.opacity = String(v11); s11.style.visibility = v11 > 0.01 ? 'visible' : 'hidden'; head11?.set(v11 > 0.01); s11.style.transform = `translate3d(0, ${((1 - ss(a11, b11, p11)) * 18).toFixed(1)}px, 0)`; textOpacity = Math.max(textOpacity, v11); }
      if (sub11) { const so = ss(SCENE11.subAt[0], SCENE11.subAt[1], p11); sub11.style.opacity = String(so); subC11?.set(so > 0.01 && v11 > 0.01); sub11.style.transform = `translate3d(0, ${((1 - so) * 12).toFixed(1)}px, 0)`; }
      if (s10) { s10.style.opacity = String(v10); s10.style.visibility = v10 > 0.01 ? 'visible' : 'hidden'; head10?.set(v10 > 0.01); s10.style.transform = `translate3d(0, ${((1 - ss(a10, b10, p10)) * 18).toFixed(1)}px, 0)`; textOpacity = Math.max(textOpacity, v10); }
      if (list10) { const lo = ss(SCENE10.listAt[0], SCENE10.listAt[1], p10); list10.style.opacity = String(lo); list10.style.transform = `translate3d(0, ${((1 - lo) * 12).toFixed(1)}px, 0)`; }
      if (s9) { s9.style.opacity = String(v9); s9.style.visibility = v9 > 0.01 ? 'visible' : 'hidden'; head9?.set(v9 > 0.01); s9.style.transform = `translate3d(0, ${((1 - ss(a9, b9, p9)) * 18).toFixed(1)}px, 0)`; textOpacity = Math.max(textOpacity, v9); }
      if (sub9) { const so = ss(0.14, 0.22, p9); sub9.style.opacity = String(so); subC9?.set(so > 0.01 && v9 > 0.01); }
      if (steps9) { const so = ss(SCENE9.stepsAt[0], SCENE9.stepsAt[1], p9); steps9.style.opacity = String(so); steps9.style.transform = `translate3d(0, ${((1 - so) * 12).toFixed(1)}px, 0)`; step9.forEach((s, i) => { s.dataset.on = String(p9 >= SCENE9.step[i]); s.style.setProperty('--fill', ss(SCENE9.step[i] - 0.05, SCENE9.step[i], p9).toFixed(3)); }); }
      if (s8) { s8.style.opacity = String(v8); s8.style.visibility = v8 > 0.01 ? 'visible' : 'hidden'; head8?.set(v8 > 0.01); s8.style.transform = `translate3d(0, ${((1 - ss(a8, b8, p8)) * 18).toFixed(1)}px, 0)`; textOpacity = Math.max(textOpacity, v8); }
      if (list8) { const lo = ss(SCENE8.listAt[0], SCENE8.listAt[1], p8); list8.style.opacity = String(lo); list8.style.transform = `translate3d(0, ${((1 - lo) * 12).toFixed(1)}px, 0)`; }
      if (s7) { s7.style.opacity = String(v7); s7.style.visibility = v7 > 0.01 ? 'visible' : 'hidden'; head7?.set(v7 > 0.01); s7.style.transform = `translate3d(0, ${((1 - ss(a7, b7, p7)) * 18).toFixed(1)}px, 0)`; textOpacity = Math.max(textOpacity, v7); }
      if (steps7) { const so = ss(SCENE7.stepsAt[0], SCENE7.stepsAt[1], p7); steps7.style.opacity = String(so); steps7.style.transform = `translate3d(0, ${((1 - so) * 12).toFixed(1)}px, 0)`; step7.forEach((s, i) => { s.dataset.on = String(p7 >= SCENE7.step[i]); s.style.setProperty('--fill', ss(SCENE7.step[i] - 0.05, SCENE7.step[i], p7).toFixed(3)); }); }
      if (s6) { s6.style.opacity = String(v6); s6.style.visibility = v6 > 0.01 ? 'visible' : 'hidden'; head6?.set(v6 > 0.01); s6.style.transform = `translate3d(0, ${((1 - ss(a6, b6, p6)) * 18).toFixed(1)}px, 0)`; textOpacity = Math.max(textOpacity, v6); }
      if (list6) { const lo = ss(SCENE6.listAt[0], SCENE6.listAt[1], p6); list6.style.opacity = String(lo); list6.style.transform = `translate3d(0, ${((1 - lo) * 12).toFixed(1)}px, 0)`; }
      if (s5) { s5.style.opacity = String(v5); s5.style.visibility = v5 > 0.01 ? 'visible' : 'hidden'; head5?.set(v5 > 0.01); s5.style.transform = `translate3d(0, ${((1 - ss(a5, b5, p5)) * 18).toFixed(1)}px, 0)`; textOpacity = Math.max(textOpacity, v5); }
      if (list5) { const lo = ss(SCENE5.listAt[0], SCENE5.listAt[1], p5); list5.style.opacity = String(lo); list5.style.transform = `translate3d(0, ${((1 - lo) * 12).toFixed(1)}px, 0)`; }
      if (num && (p5 > 0) !== in5) { in5 = p5 > 0; inCar = null; }
      if (num && (p6 > 0) !== in6) { in6 = p6 > 0; inCar = null; }
      if (num && (p7 > 0) !== in7) { in7 = p7 > 0; inCar = null; }
      if (num && (p8 > 0) !== in8) { in8 = p8 > 0; inCar = null; }
      if (num && (p9 > 0) !== in9) { in9 = p9 > 0; inCar = null; }
      if (num && (p10 > 0) !== in10) { in10 = p10 > 0; inCar = null; }
      if (num && (p11 > 0) !== in11) { in11 = p11 > 0; inCar = null; }
      if (num && (p12 > 0) !== in12) { in12 = p12 > 0; inCar = null; }
      if (num && (p13 > 0) !== in13) { in13 = p13 > 0; inCar = null; }
      if (num && (p14 > 0) !== in14) { in14 = p14 > 0; inCar = null; }
      if (num && (p15 > 0) !== in15) { in15 = p15 > 0; inCar = null; }
      if (num && (p16 > 0) !== in16) { in16 = p16 > 0; inCar = null; }
      if (num && (p17 > 0) !== in17) { in17 = p17 > 0; inCar = null; }
      const car = p4 > 0; if (car !== inCar) { inCar = car; brows.forEach(b => { b.textContent = (car ? SCENE4_EYEBROW : SCENE3_EYEBROW)[lang]; }); if (num) num.textContent = (in17 ? SCENE17_NUM : in16 ? SCENE16_NUM : in15 ? SCENE15_NUM : in14 ? SCENE14_NUM : in13 ? SCENE13_NUM : in12 ? SCENE12_NUM : in11 ? SCENE11_NUM : in10 ? SCENE10_NUM : in9 ? SCENE9_NUM : in8 ? SCENE8_NUM : in7 ? SCENE7_NUM : in6 ? SCENE6_NUM : in5 ? SCENE5_NUM : car ? SCENE4_NUM : SCENE3_NUM)[lang]; }   // the car drive is scene 04
      el.dataset.car = p4 > 0 ? 'true' : 'false'; if (scrim) scrim.style.opacity = String(textOpacity * (0.64 - .30*ss(0,.08,p4)));
      if (sun) sun.style.opacity = String(ss(0, 0.1, p4) * (1 - ss(0.58, 0.68, p4)));   // warm midday sun over the daylight part of the drive, gone inside the garage
      // ARS-218 (owner 2026-12-21: "one not dashed and without numbers"): one line, filled as far as the reader is through the scene on screen
      // read in the next frame: the scroll controller stores the story position after it has told every scene
      if (fill && !fillAsked) { fillAsked = requestAnimationFrame(() => { fillAsked = 0; const P = storyNav.at(), sp = storyNav.spans.find(x => P < x.end || x.end === 1);
        fill.style.transform = `scaleX(${sp ? Math.min(1, Math.max(0, (P - sp.start) / (sp.end - sp.start))) : 0})`; }); }
      if (ui) ui.style.opacity = String(ss(0.0, 0.08, p3));
    };
    apply(); const o1 = scene03Progress.subscribe(apply), o2 = scene04Progress.subscribe(apply), o5 = paid.subscribe(apply), o6 = hardware.subscribe(apply), o7 = ticketless.subscribe(apply), o8 = ev.subscribe(apply), o9 = valet.subscribe(apply), o10 = onstreet.subscribe(apply), o11 = wash.subscribe(apply), o12 = digital.subscribe(apply), o13 = app.subscribe(apply), o14 = scale.subscribe(apply), o15 = sectors.subscribe(apply), o16 = corridor.subscribe(apply), o17 = final.subscribe(apply); return () => { o14(); o15(); o16(); o17(); head17?.kill(); head16?.kill(); heads15.forEach(h => h.kill()); subs15.forEach(h => h?.kill()); head14?.kill(); o1(); o2(); o5(); o6(); o7(); o8(); o9(); o10(); o11(); o12(); o13(); head13?.kill(); subC13?.kill(); head10?.kill(); head11?.kill(); subC11?.kill(); head12?.kill(); subC12?.kill(); head5?.kill(); head6?.kill(); head7?.kill(); head8?.kill(); head9?.kill(); subC9?.kill(); heads.forEach(h => h.kill()); subs.forEach(h => h?.kill()); };
  }, [lang]);
  return (
    <div ref={root} className="s03-root" data-car-mode={carMode} dir={d.dir} lang={lang} style={{ visibility: 'hidden' }}>
      <Scene04 mode={carMode} onError={carFailed} lang={lang} />
      <div data-sun className="s04-sun" aria-hidden="true" style={{ opacity: 0 }} />
      <div data-scrim className="s03-scrim" aria-hidden="true" />
      <div data-dark14="" className="s14-dark" aria-hidden="true" style={{ opacity: 0, visibility: 'hidden' }} />
      {SCENE3_SHOTS.map(s => {
        const t = s[lang]; return (
          <section key={s.id} data-shot={s.id} data-left={lang === 'ar' && s.arLeft ? 'true' : 'false'} className="s03-block" style={{ opacity: 0, visibility: 'hidden' }}>
            <p className="t-caption s01-eyebrow" data-brow="">{SCENE3_EYEBROW[lang]}</p>
            <h2 className="t-h1"><RiseWords text={t.head} /></h2>
            {t.sub && <p className="t-body s01-body" data-sub={s.subAt ? '' : undefined} style={s.subAt ? { opacity: 0 } : undefined}><RiseWords text={t.sub} part="sub" /></p>}
          </section>
        );
      })}
      <section data-shot5="" className="s03-block s05-block" style={{ opacity: 0, visibility: 'hidden' }}>
        <p className="t-caption s01-eyebrow">{SCENE5_EYEBROW[lang]}</p>
        <h2 className="t-h1"><RiseWords text={SCENE5[lang].head} /></h2>
        <ul data-list5="" className="t-body s01-body s05-services" style={{ opacity: 0 }}>{SCENE5[lang].services.map(x => <li key={x}>{x}</li>)}</ul>
      </section>
      <section data-shot6="" className="s03-block s05-block" style={{ opacity: 0, visibility: 'hidden' }}>
        <p className="t-caption s01-eyebrow">{SCENE6_EYEBROW[lang]}</p>
        <h2 className="t-h1"><RiseWords text={SCENE6[lang].head} /></h2>
        <ul data-list6="" className="t-body s01-body s05-services" style={{ opacity: 0 }}>{SCENE6[lang].services.map(x => <li key={x}>{x}</li>)}</ul>
      </section>
      <section data-shot7="" className="s03-block s05-block" style={{ opacity: 0, visibility: 'hidden' }}>
        <p className="t-caption s01-eyebrow">{SCENE7_EYEBROW[lang]}</p>
        <h2 className="t-h1"><RiseWords text={SCENE7[lang].head} /></h2>
        <ol data-steps7="" className="s07-steps" style={{ opacity: 0 }}>{SCENE7[lang].steps.map(([k, v]) => <li key={k} data-step7="" data-on="false"><span className="t-caption s07-k">{k}</span><span className="t-body s07-v">{v}</span></li>)}</ol>
      </section>
      <section data-shot8="" className="s03-block s05-block" style={{ opacity: 0, visibility: 'hidden' }}>
        <p className="t-caption s01-eyebrow">{SCENE8_EYEBROW[lang]}</p>
        <h2 className="t-h1"><RiseWords text={SCENE8[lang].head} /></h2>
        <ul data-list8="" className="t-body s01-body s05-services" style={{ opacity: 0 }}>{SCENE8[lang].services.map(x => <li key={x}>{x}</li>)}</ul>
      </section>
      <section data-shot9="" className="s03-block s05-block" style={{ opacity: 0, visibility: 'hidden' }}>
        <p className="t-caption s01-eyebrow">{SCENE9_EYEBROW[lang]}</p>
        <h2 className="t-h1"><RiseWords text={SCENE9[lang].head} /></h2>
        <p className="t-body s01-body" data-sub9="" style={{ opacity: 0 }}><RiseWords text={SCENE9[lang].sub} part="sub" /></p>
        <ol data-steps9="" className="s07-steps s09-ticket" style={{ opacity: 0 }}>{SCENE9[lang].steps.map(([k, v]) => <li key={k} data-step9="" data-on="false"><span className="t-caption s07-k">{k}</span><span className="t-body s07-v">{v}</span></li>)}</ol>
      </section>
      <section data-shot10="" className="s03-block s05-block" style={{ opacity: 0, visibility: 'hidden' }}>
        <p className="t-caption s01-eyebrow">{SCENE10_EYEBROW[lang]}</p>
        <h2 className="t-h1"><RiseWords text={SCENE10[lang].head} /></h2>
        <ul data-list10="" className="t-body s01-body s05-services" style={{ opacity: 0 }}>{SCENE10[lang].services.map(x => <li key={x}>{x}</li>)}</ul>
      </section>
      <section data-shot11="" className="s03-block s05-block" style={{ opacity: 0, visibility: 'hidden' }}>
        <p className="t-caption s01-eyebrow">{SCENE11_EYEBROW[lang]}</p>
        <h2 className="t-h1"><RiseWords text={SCENE11[lang].head} /></h2>
        <p className="t-body s01-body" data-sub11="" style={{ opacity: 0 }}><RiseWords text={SCENE11[lang].sub} part="sub" /></p>
      </section>
      <section data-shot12="" className="s03-block s05-block" style={{ opacity: 0, visibility: 'hidden' }}>
        <p className="t-caption s01-eyebrow">{SCENE12_EYEBROW[lang]}</p>
        <h2 className="t-h1"><RiseWords text={SCENE12[lang].head} /></h2>
        <p className="t-body s01-body" data-sub12="" style={{ opacity: 0 }}><RiseWords text={SCENE12[lang].sub} part="sub" /></p>
      </section>
      <div data-panels12="" className="s12-panels" aria-hidden="true" style={{ opacity: 0, visibility: 'hidden' }}>
        {[0, 1, 2, 3].map(i => (
          <div key={i} className="s12-panel">
            {[0, 1].map(page => { const [k, v, sub] = SCENE12[lang].panels[page * 4 + i]; return (
              <div key={page} data-face12={page} className="s12-face" style={{ opacity: page ? 0 : 1 }}>
                <span className="t-caption s12-k">{k}</span><span className="s12-v">{riyal(v, lang)}</span><span className="s12-s">{sub}</span>
              </div>); })}
          </div>
        ))}
      </div>
      <section data-shot13="" className="s03-block s05-block" style={{ opacity: 0, visibility: 'hidden' }}>
        <p className="t-caption s01-eyebrow">{SCENE13_EYEBROW[lang]}</p>
        <h2 className="t-h1"><RiseWords text={SCENE13[lang].head} /></h2>
        <p className="t-body s01-body" data-sub13="" style={{ opacity: 0 }}><RiseWords text={SCENE13[lang].sub} part="sub" /></p>
      </section>
      <div data-phone13="" className="s13-phone" aria-hidden="true" dir={d.dir} style={{ opacity: 0, visibility: 'hidden' }}>
        <div className="s13-status"><span>{SCENE13[lang].status}</span><i className="s13-battery" /></div>
        <div className="s13-head"><span className="s13-title">{SCENE13[lang].title}</span><span className="t-caption s13-free">{SCENE13[lang].free}</span></div>
        <ul className="s13-rows">{SCENE13[lang].rows.map(([n, m, v], i) => (
          <li key={n} {...(i === 0 ? { 'data-pick13': '' } : {})} data-on="false"><span className="s13-name">{n}<small>{m}</small></span><span className="s13-n">{v}</span></li>))}</ul>
        <div className="s13-actions"><span data-go13="" data-on="false" className="s13-btn s13-go">{SCENE13[lang].actions[0]}</span><span className="s13-btn">{SCENE13[lang].actions[1]}</span></div>
        <div className="s13-tabs">{SCENE13[lang].tabs.map((t, i) => <span key={t} data-on={String(i === 0)}>{t}</span>)}</div>
      </div>
      <section data-shot14="" className="s03-block s05-block s14-ui" style={{ opacity: 0, visibility: 'hidden' }}>
        <p className="t-caption s01-eyebrow">{SCENE14_EYEBROW[lang]}</p>
        <h2 className="t-h1"><RiseWords text={SCENE14[lang].head} /></h2>
        {SCENE14.showCounters && <dl data-counters14="" className="s14-counters" style={{ opacity: 0 }}>{SCENE14[lang].counters.map(c => (
          <div key={c.label} className="s14-c"><dt className="t-caption s14-k">{c.label}</dt><dd className="s14-v" aria-label={digits(c.to, lang) + c.suf}><span data-n14="" aria-hidden="true">{digits(c.still ? c.to : 0, lang)}</span><span aria-hidden="true">{c.suf}</span></dd></div>))}</dl>}
      </section>
      <section data-shot15="" className="s03-block s05-block s15-ui" style={{ opacity: 0, visibility: 'hidden' }}>
        <p className="t-caption s01-eyebrow">{SCENE15_EYEBROW[lang]}</p>
        <div className="s15-count" aria-hidden="true"><span className="s15-n"><span data-i15="">{pad2(1, lang)}</span> / {pad2(SCENE15[lang].length, lang)}</span><span className="s15-dashes">{SCENE15[lang].map((c, i) => <i key={c.name} data-dash15="" data-active={String(i === 0)} />)}</span></div>
        <div className="s15-cards">{SCENE15[lang].map(c => (
          <div key={c.name} data-card15="" className="s15-card" style={{ opacity: 0, visibility: 'hidden' }}>
            <h2 className="t-h1"><RiseWords text={c.name} /></h2>
            <p className="t-body s01-body" data-sub=""><RiseWords text={c.line} part="sub" /></p>
          </div>))}</div>
      </section>
      <section data-shot16="" className="s03-block s05-block s16-ui" style={{ opacity: 0, visibility: 'hidden' }}>
        <p className="t-caption s01-eyebrow">{SCENE16_EYEBROW[lang]}</p>
        <h2 className="t-h1"><RiseWords text={SCENE16[lang].head} /></h2>
      </section>
      <div data-shade17="" className="s17-shade" aria-hidden="true" style={{ opacity: 0, display: 'none' }} />
      <section data-shot17="" className="s17-card" aria-labelledby="s17-head" style={{ visibility: 'hidden', display: 'none' }}>
        <h2 id="s17-head" data-head17="" className="s17-head" style={{ opacity: 0 }}><RiseWords text={SCENE17[lang].head} /></h2>
        <div data-mark17="" className="s17-mark" style={{ opacity: 0 }}>
          <p className="t-caption s17-origin">{SCENE17[lang].origin}</p>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={asset('/brand/arsann-lockup-reverse.provisional.svg')} alt="" width={145} height={58} data-provisional="true" />
        </div>
        <div data-cta17="" className="s17-cta" style={{ opacity: 0, visibility: 'hidden' }}>
          <div className="s17-buttons">{SCENE17_CTA.map(c => c.mail
            ? <a key={c.id} className="s17-btn" href={`mailto:${SCENE17[lang].email}`}>{SCENE17[lang].cta[c.id]}</a>
            : <button key={c.id} type="button" className="s17-btn" data-primary={String(!!c.menu)} onClick={() => { if (c.scene && isLive(c.scene)) goToScene(c.scene); else window.dispatchEvent(new Event('arsann:menu')); }}>
                {SCENE17[lang].cta[c.id]}{c.menu && <svg className="s17-arrow" viewBox="0 0 20 20" aria-hidden="true"><path d="M3 10h13M11 5l5 5-5 5" fill="none" stroke="currentColor" strokeWidth="1.6" /></svg>}
              </button>)}</div>
          <p className="s17-contact"><span>{SCENE17[lang].cities}</span><a href={`mailto:${SCENE17[lang].email}`} dir="ltr">{SCENE17[lang].email}</a></p>
        </div>
      </section>
      <nav data-ui className="s03-ui" aria-hidden="true"><span className="s01-progress-num" data-num="" hidden>{SCENE3_NUM[lang]}</span><span className="s-line"><b data-fill="" /></span></nav>
    </div>
  );
}
