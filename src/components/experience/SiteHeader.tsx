'use client';
import { asset } from '@/lib/asset';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { LanguageSwitcher } from './LanguageSwitcher';
import { Scene03Sound } from './Scene03Sound';
import { scene01Progress } from '@/lib/scene01/progress';
import { DICT, type Lang } from '@/content/scene01';
import { NAV_LINKS } from '@/content/nav';
import { MENU_INDEX, MENU_LINES, NAV_SCENES, SCENE17, SCENE_NAMES } from '@/content/final';
import { currentScene, goToScene, isLive, liveScenes } from '@/lib/story/nav';
import { STORY } from '@/lib/story/scenes';

/** a scene number in the page's digits: 01-17, Arabic-Indic in Arabic */
const num = (n: number, lang: Lang) => { const s = String(n).padStart(2, '0'); return lang === 'ar' ? s.replace(/[0-9]/g, x => '٠١٢٣٤٥٦٧٨٩'[+x]) : s; };
const slugOf = (id: string) => STORY.find(s => s.id === id)?.slug ?? id;
/** ARS-193: the phone and tablet header (site.css, same width); above it the desktop header and menu are as before */
const COMPACT = '(max-width: 1024px)';
/** ARS-193: how long the X takes to turn back into the three lines (site.css --burger-ms) */
const MORPH_MS = 300;
const CLOSE_LABEL = { en: 'Close', ar: 'إغلاق' };
/** ARS-193: three lines that turn into an X; the lines themselves move (site.css .s01-burger), the box and its centre never do */
const Burger = () => <svg className="s01-burger" viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><line x1="4" y1="7" x2="20" y2="7" /><line x1="4" y1="12" x2="20" y2="12" /><line x1="4" y1="17" x2="20" y2="17" /></svg>;

/** Logo is the PROVISIONAL lockup from the PM project (official master pending): shown unmodified, never recoloured or given effects.
 *  ARS-151: the header items jump to their scene (NAV_SCENES) once it is live; the Menu (now on desktop too) holds the items with the
 *  reference's lines, the scene index (live scenes, numbered as in the whole story) and the email; the final card's Explore opens it. */
export function SiteHeader({ lang }: { lang: Lang }) {
  const d = DICT[lang];
  // ARS-193: 'opening' shows the dialog with the three lines in place, 'open' turns them into the X, 'closing' turns them back and fades the
  // menu out before the dialog closes. A tap during 'closing' opens it again from where the lines are.
  const [menu, setMenu] = useState<'closed' | 'opening' | 'open' | 'closing'>('closed');
  const open = menu !== 'closed';
  const toggle = useRef<HTMLButtonElement>(null);
  const [spot, setSpot] = useState<{ top: number; left: number } | null>(null);   // where the header's button is: the dialog's sits on it
  const [index, setIndex] = useState<{ id: string; n: number }[]>([]);
  const [here, setHere] = useState<string | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const openMenu = () => { setIndex(liveScenes().map(s => ({ id: s.id, n: s.n }))); setHere(currentScene()); setMenu(m => m === 'closed' ? 'opening' : 'open'); };
  const close = () => {
    const animate = window.matchMedia(COMPACT).matches && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    setMenu(m => m === 'closed' || !animate ? 'closed' : 'closing');
  };
  useEffect(() => {   // the final card's Explore ARSANN opens the menu
    const o = () => { setIndex(liveScenes().map(s => ({ id: s.id, n: s.n }))); setHere(currentScene()); setMenu('opening'); };
    window.addEventListener('arsann:menu', o); return () => window.removeEventListener('arsann:menu', o);
  }, []);
  useEffect(() => {
    if (!open) return;
    const menu = dialog.current;
    if (!menu) return;
    menu.showModal();
    scene01Progress.api?.stop();
    return () => {
      menu.close();
      scene01Progress.api?.start();
    };
  }, [open]);
  useEffect(() => {
    if (menu === 'opening') { let b = 0; const a = requestAnimationFrame(() => { b = requestAnimationFrame(() => setMenu('open')); }); return () => { cancelAnimationFrame(a); cancelAnimationFrame(b); }; }
    if (menu === 'closing') { const t = window.setTimeout(() => setMenu('closed'), MORPH_MS); return () => window.clearTimeout(t); }
  }, [menu]);
  useLayoutEffect(() => {
    if (!open) return;
    const place = () => { const r = toggle.current?.getBoundingClientRect(); if (r?.width) setSpot({ top: r.top, left: r.left }); };
    place(); window.addEventListener('resize', place);
    return () => window.removeEventListener('resize', place);
  }, [open]);
  const go = (id: string) => { goToScene(id); close(); };   // the menu fades out over the scene it went to
  const onNav = (e: React.MouseEvent, id: string) => {
    const scene = NAV_SCENES[id];
    if (scene && isLive(scene)) { e.preventDefault(); go(scene); return; }
    if (!NAV_LINKS[id]) e.preventDefault(); close();   // no destination yet: stay on the page, still react to the click
  };
  // ARS-176: an item whose scene is switched off (a release that ends before it) stays as on main before ARS-151: no destination yet
  const target = (id: string) => NAV_SCENES[id] && STORY.find(s => s.id === NAV_SCENES[id])?.live ? NAV_SCENES[id] : null;   // the switch itself: the same on the server
  const href = (id: string) => NAV_LINKS[id] ?? (target(id) ? `#${slugOf(target(id)!)}` : `#${id}`);
  const pending = (id: string) => NAV_LINKS[id] || target(id) ? 'false' : 'true';
  const items = d.nav.map(n => <li key={n.id}><a href={href(n.id)} data-nav={n.id} data-pending={pending(n.id)} onClick={e => onNav(e, n.id)}>{n.label}</a></li>);
  return (
    <>
    <div data-veil="" className="s01-veil" data-on="false" aria-hidden="true" style={{ display: 'none' }} />
    <header className="s01-header">
      <a className="s01-skip" href="#s01-main">{d.skip}</a>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <a href={asset(`/${lang}/`)} className="s01-logo" aria-label={d.brand}><img src={asset("/brand/arsann-lockup-reverse.provisional.svg")} alt={d.brand} width={121} height={48} data-provisional="true" /></a>
      <nav aria-label={lang === 'en' ? 'Main' : 'الرئيسية'} className="s01-nav"><ul>{items}</ul></nav>
      <div className="s01-header-end">
        <Scene03Sound lang={lang} />
        <LanguageSwitcher lang={lang} />
        <button ref={toggle} type="button" className="s01-menu-btn" data-hidden={open} data-x="false" aria-label={d.menu} aria-expanded={open} aria-controls="s01-menu" onClick={openMenu}><span className="s01-menu-word">{d.menu}</span><Burger /></button>
      </div>
      <dialog ref={dialog} id="s01-menu" className="s01-menu" data-phase={menu} aria-label={d.menu} onCancel={e => { e.preventDefault(); close(); }}
        onClose={() => { if (!dialog.current?.open) setMenu('closed'); }}>
        <button type="button" className="s01-menu-x" style={spot ?? undefined} data-x={menu === 'open'} aria-label={CLOSE_LABEL[lang]} aria-expanded={menu === 'opening' || menu === 'open'}
          onClick={() => { if (menu === 'closing') openMenu(); else close(); }}><Burger /></button>
        <div className="s01-menu-lang"><LanguageSwitcher lang={lang} variant="menu" /></div>
        <button type="button" className="s01-menu-close" onClick={close}>{d.close}</button>
        <div className="s01-menu-body">
          <ul className="s01-menu-nav">{d.nav.map(n => (
            <li key={n.id}><a href={href(n.id)} data-nav={n.id} data-pending={pending(n.id)} onClick={e => onNav(e, n.id)}>
              <span className="s01-menu-k">{n.label}</span><span className="s01-menu-line">{MENU_LINES[lang][n.id]}</span></a></li>))}</ul>
          <section className="s01-menu-index" aria-labelledby="s01-menu-index-h">
            <h2 id="s01-menu-index-h" className="t-caption">{MENU_INDEX[lang]}</h2>
            <ol>{index.map(s => (
              <li key={s.id}><a href={`#${slugOf(s.id)}`} aria-current={s.id === here ? 'true' : undefined} onClick={e => { e.preventDefault(); go(s.id); }}>
                <span className="s01-menu-n">{num(s.n, lang)}</span><span>{SCENE_NAMES[s.id]?.[lang] ?? s.id}</span></a></li>))}</ol>
          </section>
        </div>
        <p className="s01-menu-foot"><a href={`mailto:${SCENE17[lang].email}`} dir="ltr">{SCENE17[lang].email}</a></p>
      </dialog>
    </header>
    </>
  );
}
