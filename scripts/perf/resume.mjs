// Slice D: resume after a long gap without frames (the code path a hidden tab takes; automated Chrome never reports a page as hidden while
// DevTools is attached, so the real hidden-tab check is device checklist 6.2). node scripts/perf/resume.mjs <siteBaseUrl>
// Expected: ambient clock advances by about one clamped frame (≤ 0.05 s) plus the following normal frames; story progress unchanged.
import { chromium } from '@playwright/test';
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal'] }); const p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
await p.goto(process.argv[2] + 'en/'); await p.waitForFunction(() => !document.querySelector('.arsann-loader') && window.__engine && window.__arsann && document.querySelector('.s01-canvas')?.dataset.ready === 'true', null, { timeout: 120000 });
for (const P of [0.22, 0.36]) {
  await p.evaluate(x => window.__arsann.jump(x), P); await p.waitForTimeout(1500);
  const r = await p.evaluate(() => new Promise(res => { const E = window.__engine; const a0 = E.ambient(), f0 = E.frame.frame, p0 = window.__arsann.progress(); const t = performance.now(); while (performance.now() - t < 3000) { /* 3 s without frames, as after a hidden tab */ }
    requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(() => res({ gapMs: Math.round(performance.now() - t), framesAfter: E.frame.frame - f0, ambientAdvance: +(E.ambient() - a0).toFixed(4), dtLast: E.frame.dt, progressDrift: +(window.__arsann.progress() - p0).toFixed(5) })))); }));
  console.log(JSON.stringify({ P, ...r }));
}
await b.close();
