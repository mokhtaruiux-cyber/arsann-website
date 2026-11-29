import { chromium } from '@playwright/test';
import fs from 'node:fs';
const dir = new URL('./results/layout/', import.meta.url).pathname; fs.mkdirSync(dir, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--ignore-gpu-blocklist'] });
const VPS = [['phone-small', 360, 740, 3, true], ['phone-large', 430, 932, 3, true], ['phone-landscape', 844, 390, 3, true], ['tablet', 768, 1024, 2, true], ['tablet-large', 1024, 1366, 2, true]];
for (const [name, w, h, dpr, touch] of VPS) for (const lang of ['en', 'ar']) {
  if (lang === 'ar' && !['phone-small', 'tablet'].includes(name)) continue;
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr, isMobile: touch, hasTouch: touch }); const page = await ctx.newPage();
  await page.goto(`https://mokhtaruiux-cyber.github.io/arsann-website/${lang}/`); await page.waitForFunction(() => !document.querySelector('.arsann-loader') && document.querySelector('.s01-canvas')?.dataset.ready === 'true', null, { timeout: 90000 }); await page.waitForTimeout(1200);
  const info = []; for (const p of [0, 0.2, 0.5]) { await page.evaluate(x => window.__scrollToTotal(x), p); await page.waitForTimeout(2000);
    info.push(await page.evaluate(() => { const vis = [...document.querySelectorAll('.s01-block,.s03-block')].filter(e => getComputedStyle(e).visibility === 'visible' && +getComputedStyle(e).opacity > 0.5); const hdr = document.querySelector('.s01-header')?.getBoundingClientRect(); const prog = document.querySelector('.s01-progress')?.getBoundingClientRect();
      return { hOverflow: document.documentElement.scrollWidth - innerWidth, stageH: Math.round(document.querySelector('.s01-stage').getBoundingClientRect().height), ih: innerHeight, blocks: vis.map(e => { const r = e.getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right), overlapsHeader: hdr ? r.top < hdr.bottom : false, overlapsProgress: prog ? (r.bottom > prog.top && r.left < prog.right && r.right > prog.left) : false, clippedX: r.left < 0 || r.right > innerWidth }; }) }; }));
    await page.screenshot({ path: `${dir}${name}_${lang}_P${Math.round(p * 100)}.jpg`, type: 'jpeg', quality: 60 }); }
  console.log(name, lang, JSON.stringify(info)); await ctx.close();
}
await browser.close();
