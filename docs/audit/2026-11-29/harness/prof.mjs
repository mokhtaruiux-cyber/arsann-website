// CPU profile of the desert/actors mount. node prof.mjs <url> [cpuRate]
import { chromium } from '@playwright/test';
import fs from 'node:fs';
const [url, rate = '1'] = process.argv.slice(2);
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 1728, height: 1117 }, deviceScaleFactor: 2 }); const page = await ctx.newPage(); const cdp = await ctx.newCDPSession(page);
if (+rate > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: +rate });
await page.goto(url); await page.waitForFunction(() => !document.querySelector('.arsann-loader') && document.querySelector('.s01-canvas')?.dataset.ready === 'true', null, { timeout: 120000 });
await page.waitForTimeout(800);
await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 200 }); await cdp.send('Profiler.start');
await page.evaluate(() => window.__scrollToTotal(0.2)); // mounts the desert (scene01 progress > 0.55)
await page.waitForFunction(() => document.querySelector('[data-glb-ready="true"]'), null, { timeout: 60000 });
await page.waitForTimeout(500);
await page.evaluate(() => window.__scrollToTotal(0.36)); await page.waitForTimeout(3000); // first desert frames (shader compile)
const { profile } = await cdp.send('Profiler.stop');
const self = new Map(); const byId = new Map(profile.nodes.map(n => [n.id, n]));
const dt = new Map(); profile.samples.forEach((id, i) => dt.set(id, (dt.get(id) || 0) + profile.timeDeltas[i] / 1000));
for (const [id, ms] of dt) { const n = byId.get(id).callFrame; const k = `${n.functionName || '(anon)'} @${n.url.split('/').pop()}:${n.lineNumber}:${n.columnNumber}`; self.set(k, (self.get(k) || 0) + ms); }
const top = [...self.entries()].filter(([k]) => !k.startsWith('(idle)') && !k.startsWith('(program)')).sort((a, b) => b[1] - a[1]).slice(0, 22);
// map columns back to code
const srcCache = {}; const snippet = async (file, col) => { if (!file.endsWith('.js')) return ''; if (!srcCache[file]) srcCache[file] = await (await fetch(new URL(url).origin + (url.includes('github.io') ? '/arsann-website' : '') + '/_next/static/chunks/' + file)).text().catch(() => ''); return srcCache[file].slice(col, col + 110).replace(/\n/g, ' '); };
for (const [k, ms] of top) { const m = k.match(/@(.+):(\d+):(\d+)$/); console.log(ms.toFixed(0).padStart(6) + 'ms', k, '|', m ? await snippet(m[1], +m[3]) : ''); }
await browser.close();
