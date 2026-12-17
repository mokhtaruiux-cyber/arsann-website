'use client';
import Link from 'next/link';
import { scene01Progress } from '@/lib/scene01/progress';
import { storyNav } from '@/lib/story/nav';
import { BASE_PATH } from '@/lib/asset';
import { DICT, type Lang } from '@/content/scene01';

const NAMES = { en: 'English', ar: 'العربية' };

/** Real route switch (/en <-> /ar). Keeps the scroll position by handing the progress over through sessionStorage. The Earth is never mirrored.
 *  ARS-176: the whole story's position and the new page's full path (with the site's base path); it used to hand over Scene 01's own
 *  fraction under "/ar", which no deployed page's path matched: a switch anywhere in the story started the other language at the top. */
export function LanguageSwitcher({ lang, variant = 'header' }: { lang: Lang; variant?: 'header' | 'menu' }) {
  const d = DICT[lang]; const o = d.otherLang;
  const handOver = () => {
    if (!scene01Progress.api) return;
    try { sessionStorage.setItem('arsann-p', `${BASE_PATH}/${o.code}/:c${storyNav.canon()}`); } catch { /* Storage blocked. */ }
  };
  // ARS-193: in the phone menu both languages are written out, the current one marked; the other one is the same switch as the header's
  if (variant === 'menu') return (
    <div className="s01-langs" role="group" aria-label={lang === 'en' ? 'Language' : 'اللغة'}>
      {(['en', 'ar'] as const).map(code => code === lang
        ? <span key={code} lang={code} aria-current="true">{NAMES[code]}</span>
        : <Link key={code} href={`/${o.code}`} prefetch={false} hrefLang={code} lang={code} onNavigate={handOver}>{NAMES[code]}</Link>)}
    </div>
  );
  return (
    <Link href={`/${o.code}`} prefetch={false} hrefLang={o.code} lang={o.code} className="s01-lang s01-lang-switch" aria-label={o.name} onNavigate={handOver}>
      <span aria-hidden="true" data-active={lang === 'en'}>EN</span><span aria-hidden="true" data-active={lang === 'ar'}>{lang === 'ar' ? 'عربي' : 'AR'}</span>
    </Link>
  );
}
