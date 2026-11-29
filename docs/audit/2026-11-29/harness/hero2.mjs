import { chromium } from '@playwright/test';
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } }); const page = await ctx.newPage();
await ctx.addInitScript(() => { window.__h = []; const poll = () => { const a = document.getAnimations ? document.getAnimations().filter(x => x.animationName === 's01-word-rise') : []; window.__h.push([Math.round(performance.now()), !!document.querySelector('.arsann-loader'), a.filter(x => x.playState === 'running').length]); if (performance.now() < 6000) setTimeout(poll, 100); }; setTimeout(poll, 0); });
await page.goto('https://mokhtaruiux-cyber.github.io/arsann-website/en/'); await page.waitForTimeout(7000);
console.log(JSON.stringify((await page.evaluate(() => window.__h)).filter((x, i, arr) => i === 0 || x[1] !== arr[i - 1][1] || x[2] !== arr[i - 1][2])));
await browser.close();
