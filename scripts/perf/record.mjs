// Screen recording (phone emulation) of the opening, the first swipes and a rotation. node scripts/perf/record.mjs <siteBaseUrl> <outDir> <label>
import { chromium } from '@playwright/test';
import fs from 'node:fs'; import path from 'node:path';
const [base, outDir, label] = process.argv.slice(2); fs.mkdirSync(outDir, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, recordVideo: { dir: outDir, size: { width: 390, height: 844 } } });
await ctx.addInitScript(() => { Object.defineProperty(navigator, 'connection', { configurable: true, get: () => ({ effectiveType: '4g', downlink: 10, rtt: 50, saveData: false, addEventListener() {}, removeEventListener() {} }) }); });
const page = await ctx.newPage(); const cdp = await ctx.newCDPSession(page);
await page.goto(base + 'en/'); await page.waitForFunction(() => !document.querySelector('.arsann-loader') && window.__scrollToTotal, null, { timeout: 90000 }); await page.waitForTimeout(2500);
for (let i = 0; i < 3; i++) { await cdp.send('Input.synthesizeScrollGesture', { x: 195, y: 600, yDistance: -260, speed: 500, gestureSourceType: 'touch' }); await page.waitForTimeout(700); }
await page.evaluate(() => window.__scrollToTotal(0.27)); await page.waitForTimeout(2000);
await page.setViewportSize({ width: 844, height: 390 }); await page.waitForTimeout(2500); await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(2500);
const video = page.video(); await ctx.close(); const src = await video.path(); const dst = path.join(outDir, `${label}_phone_opening_swipe_rotate.webm`); fs.renameSync(src, dst); console.log('recorded', dst);
await browser.close();
