// ARS-122: CPU cost of the car frame's scene walk + sort (render() entry to the shadow pass) per checkpoint, with GPU work included in
// renderMs. node docs/audit/2026-12-11-phase3/harness/walksort-bench.mjs <url> <out.json> [nocull]
import { chromium } from '@playwright/test'; import fs from 'node:fs';
const [url, out, mode] = process.argv.slice(2);
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--ignore-gpu-blocklist'] });
const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true })).newPage();
await page.goto(url); await page.waitForFunction(() => window.__arsann && window.__perfBench, null, { timeout: 120000 }); await page.waitForTimeout(3000);
await page.evaluate(fs.readFileSync(new URL('./walksort-page.js', import.meta.url), 'utf8'));
const ids = ['handoff-desert-car', 'car-drive', 'car-overview', 'car-garage', 'paid', 'hardware', 'ticketless', 'ev'];
const res = await page.evaluate(([ids, nocull]) => window.__wsBench(ids, { nocull }), [ids, mode === 'nocull']);
fs.writeFileSync(out, JSON.stringify(res, null, 1)); console.log(JSON.stringify(res)); await browser.close();
