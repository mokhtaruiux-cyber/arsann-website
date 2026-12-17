// ARS-166 (owner 2026-12-16, master plan §46.17): records the pictures the story without WebGL shows under Scenes 01-03, from today's live
// scenes, the same way scripts/film/record.mjs records the Scene 04 film: the clean build in Chrome with the GPU (Metal), Ultra quality, the
// engine clock held still, every page element except the 3D canvases hidden (the text, labels, header and legibility shades stay live on
// the page). A phone-shaped window (--size, CSS pixels; default 360x720, half as wide as tall, the middle of today's phones at 0.45-0.56)
// at --dsf (default 3: 1080x2160). Each picture is anchored to its scene by the fraction of that scene's share of the scroll, so it fits
// every phone's scroll length.
//   node scripts/film/stills.mjs <buildDir> <outDir> [--size 360x720] [--dsf 3] [--scenes 1,2,3 | 14]
// The Earth's city names are page text, not part of the picture: for the Earth's stills in the names' range it saves where the live label
// layer anchors each city (CSS pixels of the capture window) and how far it faces the camera, so the page can place the real names
// (either language) over the picture.
// Out: <outDir>/<name>.png and <outDir>/stills.json { size, css, stills: [{ name, scene, u, P, labels? }] }; scene 1 = Earth, 2 = the
// dive, 3 = the horse walk; labels: [{ id, x, y, facing }].
import { chromium } from '@playwright/test';
import { spawn } from 'node:child_process';
import fs from 'node:fs'; import path from 'node:path'; import net from 'node:net';

const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf('--' + k); return i < 0 ? d : argv.splice(i, 2)[1]; };
const [vw, vh] = opt('size', '360x720').split('x').map(Number), dsf = +opt('dsf', '3'), only = opt('scenes', '1,2,3').split(',').map(Number);
const [buildDir, outDir] = argv;
if (!buildDir || !outDir) { console.error('usage: stills.mjs <buildDir> <outDir> [--size WxH] [--dsf N]'); process.exit(1); }
fs.mkdirSync(outDir, { recursive: true });
const here = path.dirname(new URL(import.meta.url).pathname);
const port = await new Promise(r => { const s = net.createServer(); s.listen(0, () => { const p = s.address().port; s.close(() => r(p)); }); });
const server = spawn('node', [path.join(here, '..', 'perf', 'serve.mjs'), path.resolve(buildDir), String(port)], { stdio: 'ignore' });
await new Promise(r => setTimeout(r, 600));
// Earth: Scene 01's own progress (its six states); the dive and the walk: fractions of their share of the scroll
const SHOTS = [
  ...[0, 0.15, 0.4, 0.65, 0.85, 1].map(e => ({ name: `s1-${String(Math.round(e * 100)).padStart(3, '0')}`, scene: 1, earth: e })),
  ...[0.2, 0.5, 0.85].map(u => ({ name: `s2-${String(Math.round(u * 100)).padStart(3, '0')}`, scene: 2, u })),
  ...[0.1, 0.4, 0.7, 0.95].map(u => ({ name: `s3-${String(Math.round(u * 100)).padStart(3, '0')}`, scene: 3, u })),
  // ARS-173 (master plan §47.6, --scenes 14): Scene 14, the Kingdom at night on the Earth, after the dark has lifted (lib/scene01/scale.ts),
  // for the story without WebGL (the Earth renderer cannot always be started again)
  ...[0.3, 0.6, 0.9].map(u => ({ name: `s14-${String(Math.round(u * 100)).padStart(3, '0')}`, scene: 14, u })),
].filter(s => only.includes(s.scene));
function ss(a, b, x) { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }
// The label layer places a name only where it fits beside the others and clear of the text; to read every city's anchor, the names are
// shrunk to a point and the text taken out of the layout for a moment (after the picture is saved). Its opacity is fade × the facing
// term ss(0.18, 0.4, facing): the facing is recovered from it.
async function anchors(page, fade) {
  const tag = await page.addStyleTag({ content: '.s01-labels li span{ font-size:1px !important; padding:0 !important; letter-spacing:0 !important; } .s01-block, .s01-header, .s01-progress, .s14-ui{ display:none !important; }' });
  await page.evaluate(() => window.dispatchEvent(new Event('resize'))); await page.waitForTimeout(500);
  const raw = await page.evaluate(() => [...document.querySelectorAll('.s01-labels li[data-city]')].map(e => {
    const m = /translate3d\(([-\d.]+)px,\s*([-\d.]+)px/.exec(e.style.transform); return { id: e.dataset.city, x: m ? +m[1] : null, y: m ? +m[2] : null, o: +(e.style.opacity || 0) };
  }));
  await tag.evaluate(n => n.remove()); await page.evaluate(() => window.dispatchEvent(new Event('resize'))); await page.waitForTimeout(300);
  const facingOf = v => { let lo = 0.18, hi = 0.4; for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; if (ss(0.18, 0.4, m) < v) lo = m; else hi = m; } return (lo + hi) / 2; };
  return raw.filter(r => r.x !== null && r.o > 0.001).map(r => ({ id: r.id, x: +r.x.toFixed(1), y: +r.y.toFixed(1), facing: +facingOf(Math.min(1, r.o / fade)).toFixed(3) }));
}
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu-rasterization'] });
const out = [];
try {
  const page = await (await browser.newContext({ viewport: { width: vw, height: vh }, deviceScaleFactor: dsf })).newPage();
  const errors = []; page.on('pageerror', e => errors.push(String(e).slice(0, 200)));
  await page.goto(`http://localhost:${port}/arsann-website/en/?quality=ultra`, { timeout: 120000 });
  await page.waitForFunction(() => window.__arsann && window.__engine && window.__scrollTo && !document.querySelector('.arsann-loader'), null, { timeout: 180000 });
  await page.addStyleTag({ content: 'body *{ visibility:hidden !important; } .s01-canvas canvas, .s02-canvas canvas{ visibility:visible !important; }' });
  await page.evaluate(() => window.__engine.freeze(12));
  const splits = await page.evaluate(() => window.__arsann.splits());
  // splits: the three hand-overs, then the later scenes' starts in story order (paid … app, scale, sectors, corridor, final)
  const span = s => s === 1 ? [0, splits[0]] : s === 2 ? [splits[0], splits[1]] : s === 3 ? [splits[1], splits[2]] : [splits[12], splits[13]];
  if (only.includes(14) && splits.length !== 16) throw new Error(`expected 16 story splits (every scene live), got ${splits.length}`);
  for (const shot of SHOTS) {
    const [a, b] = span(shot.scene);
    if (shot.scene === 1) await page.evaluate(e => window.__scrollTo(e), shot.earth);
    const target = shot.scene === 1 ? null : a + shot.u * (b - a);
    // the scroll gate holds the story at the desert until the desert can draw: jump again until it lands (at most 4 minutes)
    const t0 = Date.now(); let P = -1;
    while (Date.now() - t0 < 240000) {
      if (target !== null) await page.evaluate(p => window.__arsann.jump(p), target);
      await page.waitForTimeout(700);
      P = await page.evaluate(() => window.__arsann.progress());
      if (target === null || Math.abs(P - target) < 0.0004) break;
    }
    await page.waitForTimeout(3500);   // textures, the desert's streaming, the camera's damping
    P = await page.evaluate(() => window.__arsann.progress());
    await page.screenshot({ path: path.join(outDir, `${shot.name}.png`) });
    const u = +((P - a) / (b - a)).toFixed(4), rec = { name: shot.name, scene: shot.scene, u, P: +P.toFixed(5) };
    const fade = shot.scene === 1 ? ss(0.64, 0.72, shot.earth) * (1 - ss(0.86, 0.95, shot.earth)) : shot.scene === 14 ? ss(0.14, 0.26, u) : 0;   // SceneLabels' own fade (v3); Scene 14: the names come back over 0.14-0.26
    if (fade > 0.01) rec.labels = await anchors(page, fade);
    out.push(rec); console.log(shot.name, 'scene', shot.scene, 'u', u, 'P', P.toFixed(5), rec.labels ? `labels ${rec.labels.length}` : '');
  }
  fs.writeFileSync(path.join(outDir, 'stills.json'), JSON.stringify({ size: [vw * dsf, vh * dsf], css: [vw, vh], splits: splits.slice(0, 3), stills: out, errors }, null, 1));
  if (errors.length) console.warn('page errors', errors);
} finally { await browser.close(); server.kill(); }
