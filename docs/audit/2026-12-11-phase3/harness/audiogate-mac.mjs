// ARS-122 W9 check: setTargetAtTime calls with ?p3=-audiogate vs default, with the audio context running (autoplay allowed) and suspended until a click.
import { chromium } from 'playwright';
// usage: node audiogate-mac.mjs '<site base, e.g. http://localhost:<port>/arsann-website/en/>'   (a PERF=1 build)
const base = process.argv[2] + '?hud=1';
const run = async (policy, q, click) => {
  const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--ignore-gpu-blocklist', `--autoplay-policy=${policy}`] }); const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
  await p.addInitScript(() => { const orig = AudioParam.prototype.setTargetAtTime; window.__at = { n: 0, last: [] };
    AudioParam.prototype.setTargetAtTime = function (v, t, c) { window.__at.n++; window.__at.last.push([+v.toFixed(5), c]); if (window.__at.last.length > 40) window.__at.last.shift(); return orig.call(this, v, t, c); }; });
  await p.goto(base + q); await p.waitForFunction(() => !!window.__arsann && !document.querySelector('.arsann-loader'), null, { timeout: 120000 });
  await p.evaluate(() => window.__arsann.jump(window.__arsann.splits()[2] + 0.03)); await p.waitForTimeout(5000);
  const before = await p.evaluate(() => ({ n: window.__at.n }));
  if (click) { await p.mouse.click(5, 400); await p.waitForTimeout(1500); }
  const out = await p.evaluate(() => { const n0 = window.__at.n; return new Promise(r => setTimeout(() => r({ perSecond: window.__at.n - n0, last: window.__at.last.slice(-16) }), 1000)); });
  await b.close(); return { before: before.n, ...out };
};
for (const [policy, click] of [['no-user-gesture-required', false], ['user-gesture-required', true]]) {
  const off = await run(policy, '&p3=-audiogate', click), on = await run(policy, '', click);
  console.log(policy, click ? '(then one click)' : '', '\n  gate off: calls before', off.before, 'per s after', off.perSecond, '\n  gate on : calls before', on.before, 'per s after', on.perSecond,
    '\n  last 16 targets equal:', JSON.stringify(off.last.map(x => x[1])) === JSON.stringify(on.last.map(x => x[1])), JSON.stringify(on.last.slice(0, 6)));
}
