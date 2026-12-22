// ARS-167 (master plan §46.18): records the desert film (Scene 02, the dive from 12 km to the horse, and Scene 03, the man and the horse)
// from a diagnostics build (PERF=1 scripts/perf/build.sh <label>), the same way record.mjs records the car film: every frame is drawn by the
// live desert renderer itself (window.__desert.render, Scene03BlenderCanvas.tsx) at Ultra quality, only the 3D is saved, and with each
// frame what the page needs without the 3D (the RIYADH marker, the sound's inputs, the view record). scripts/film/encode.mjs packs it.
//
// Frames and timing:
//  - One film for both scenes. Its timeline x runs 0..1 through Scene 02 (x = the dive's progress) and 1..2 through Scene 03 (x = 1 + its
//    progress). Each frame records its x (film.frameAt); the page shows the frame for the reader's x.
//  - Scene 02 frames are spaced by how much the picture changes (the camera's distance to the horse, its turn and its zoom), not evenly:
//    half of the dive's change happens in a tenth of its scroll. --step is the most a frame may change (default 3 %). Scene 03's camera
//    moves at an almost even rate, so its frames are even in scroll (the walk then advances by the same amount every frame).
//  - The walk, the sand prints, the gold link's pulse and the dive's arcs move with time in the live scene. A film cannot play time while
//    the reader pauses, so here time follows the scroll: --pace vh of phone scroll per second of walk (default 25: a calm read), over the
//    phone lengths of the scenes (80 and 280 vh x 0.55, lib/story/scenes.ts) and the dive's scroll warp (DIVE_WARP, lib/scene01/warp.ts).
//  - Framing: the live desert widens its vertical view on narrow screens (the dive's high part does not). The film's camera holds every
//    live view of screens --screens wide (width / height, default 0.42-0.5675: the phones the film is for, FILM_MAX_ASPECT), and records
//    per frame the rail's view, the dive's widening and its own half-view tangent, so the page cuts each screen's exact view out of it.
//   node scripts/film/record-desert.mjs <buildDir> <outDir> [--size 360x720] [--dsf 1.5] [--step 0.03] [--pace 25] [--screens 0.42-0.5675] [--min-walk 16]
// Out: <outDir>/frames/0000.png …, <outDir>/meta.json (record.mjs's shape, plus film: { kind, frameAt, view, aspect, screens, pace, walk })
import { chromium } from '@playwright/test';
import { execSync, spawn } from 'node:child_process';
import fs from 'node:fs'; import path from 'node:path'; import net from 'node:net';

const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf('--' + k); return i < 0 ? d : argv.splice(i, 2)[1]; };
const [vw, vh] = opt('size', '360x720').split('x').map(Number), dsf = +opt('dsf', '1.5'), step = +opt('step', '0.03'), pace = +opt('pace', '25'), minWalk = +opt('min-walk', '16');
const screens = opt('screens', '0.42-0.5675').split('-').map(Number), query = opt('query', '');   // ARS-192: extra page flags, e.g. p11=+desertfix
const [buildDir, outDir] = argv;
if (!buildDir || !outDir) { console.error('usage: record-desert.mjs <buildDir> <outDir> [--size WxH] [--step 0.03] [--pace 25]'); process.exit(1); }
const here = path.dirname(new URL(import.meta.url).pathname);
// lib/scene01/warp.ts DIVE_WARP (scroll share -> dive progress) and lib/story/scenes.ts (landing 80 vh, horse 280 vh, phones x 0.55)
// 2026-12-22: the story since ARS-211/214: the short landing (40 vh, DIVE_WARP_SHORT) and the horse at three scrolls (150 vh, its touch
// length on a phone); the 16 Dec film used the lengths before (80 vh with DIVE_WARP_OLD, 280 vh x 0.55)
const DIVE_KNOTS = [[0, 0], [0.12, 0.1], [1, 1]], DIVE_VH = 40 * 0.55, HORSE_VH = 150;
const diveInv = p => { for (let i = 1; i < DIVE_KNOTS.length; i++) { const [a0, b0] = DIVE_KNOTS[i - 1], [a1, b1] = DIVE_KNOTS[i]; if (p <= b1 || i === DIVE_KNOTS.length - 1) return a0 + (a1 - a0) * (p - b0) / (b1 - b0); } return 1; };
/** walk time (s) at film timeline x: phone scroll so far, at `pace` vh per second */
const walkAt = x => (x <= 1 ? diveInv(x) * DIVE_VH : DIVE_VH + (x - 1) * HORSE_VH) / pace;
const pose = x => x <= 1 ? [x, 0] : [1, x - 1];   // [dive, p]

fs.mkdirSync(path.join(outDir, 'frames'), { recursive: true });
const port = await new Promise(r => { const s = net.createServer(); s.listen(0, () => { const p = s.address().port; s.close(() => r(p)); }); });
const server = spawn('node', [path.join(here, '..', 'perf', 'serve.mjs'), path.resolve(buildDir), String(port)], { stdio: 'ignore' });
await new Promise(r => setTimeout(r, 600));
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu-rasterization'] });
try {
  const page = await (await browser.newContext({ viewport: { width: vw, height: vh }, deviceScaleFactor: dsf })).newPage();   // Ultra's pixel ratio (1.5) is capped at the window's: 360x720 at 1.5 gives 540x1080
  const errors = []; page.on('pageerror', e => errors.push(String(e).slice(0, 200)));
  // noadaptive: the pixel-ratio governor must not change the canvas during the recording
  await page.goto(`http://localhost:${port}/arsann-website/en/?quality=ultra&perf=noadaptive${query ? `&${query}` : ''}`, { timeout: 120000 });
  await page.waitForFunction(() => window.__arsann && window.__engine && !document.querySelector('.arsann-loader'), null, { timeout: 180000 });
  await page.evaluate(() => window.__arsann.jump(window.__arsann.splits()[1] + 0.002));
  await page.waitForFunction(() => window.__desert && window.__desert.ready, null, { timeout: 240000 });
  await page.waitForTimeout(3000);
  const render = (x, t) => page.evaluate(([d, p, t, s]) => window.__desert.render(d, p, t, s), [...pose(x), t, screens]);
  // 1. how much the picture changes along the dive (camera only: its distance to the horse, its turn against half its view, its zoom)
  const C = [0.45, 0.9, -1.2], S = 1200, cams = [];
  for (let i = 0; i <= S; i++) cams.push((await render(i / S, walkAt(i / S))).camera);
  const change = (a, b) => { const da = Math.hypot(a[0] - C[0], a[1] - C[1], a[2] - C[2]), db = Math.hypot(b[0] - C[0], b[1] - C[1], b[2] - C[2]);
    const turn = Math.acos(Math.min(1, a[3] * b[3] + a[4] * b[4] + a[5] * b[5])) / (a[6] * Math.PI / 360);
    return Math.max(Math.abs(Math.log(db / da)), turn, Math.abs(b[6] - a[6]) / a[6]); };
  const cum = [0]; for (let i = 1; i <= S; i++) cum.push(cum[i - 1] + change(cams[i - 1], cams[i]));
  const diveFrames = Math.ceil(cum[S] / step) + 1;
  const diveAt = Array.from({ length: diveFrames }, (_, k) => { const want = cum[S] * k / (diveFrames - 1); let i = 1; while (i < S && cum[i] < want) i++;
    return +((i - 1 + (want - cum[i - 1]) / Math.max(1e-9, cum[i] - cum[i - 1])) / S).toFixed(6); });
  // 2. Scene 03: the camera's change over the whole walk, and enough frames per walk loop
  const H = 400, hc = []; for (let i = 0; i <= H; i++) hc.push((await render(1 + i / H, walkAt(1 + i / H))).camera);
  let hTotal = 0; for (let i = 1; i <= H; i++) hTotal += change(hc[i - 1], hc[i]);
  const walk = await page.evaluate(() => window.__desert.walk());
  const loops = (walkAt(2) - walkAt(1)) / walk.loop, horseFrames = Math.max(Math.ceil(hTotal / step), Math.ceil(loops * minWalk));
  const frameAt = [...diveAt, ...Array.from({ length: horseFrames }, (_, j) => +(1 + (j + 1) / horseFrames).toFixed(6))];
  console.log(`dive: picture change ${cum[S].toFixed(2)} -> ${diveFrames} frames at ≤${step * 100} % each; walk: change ${hTotal.toFixed(2)}, ${loops.toFixed(1)} loops -> ${horseFrames} frames; ${frameAt.length} in all`);
  console.log(`walk time: dive ${walkAt(1).toFixed(2)} s, horse ${(walkAt(2) - walkAt(1)).toFixed(2)} s (pace ${pace} vh/s)`);
  // 3. the frames
  const size = await page.evaluate(() => { const c = window.__desert.renderer.domElement; return { width: c.width, height: c.height }; });
  const meta = { ...size, from: 0, to: frameAt.length - 1, count: frameAt.length, ext: 'png', clock: 'scroll', quality: 'ultra', labels: { names: ['riyadh'], at: [] }, audio: [],
    film: { kind: 'desert', frameAt, view: [], aspect: +(size.width / size.height).toFixed(5), screens, pace, phoneVh: [DIVE_VH, HORSE_VH], walkAt: [], walk } };
  const t0 = Date.now();
  for (let n = 0; n < frameAt.length; n++) {
    const x = frameAt[n], t = walkAt(x);
    const r = await page.evaluate(([d, p, t, s]) => { const o = window.__desert.render(d, p, t, s); return { ...o, png: window.__desert.renderer.domElement.toDataURL('image/png') }; }, [...pose(x), t, screens]);
    fs.writeFileSync(path.join(outDir, 'frames', `${String(n).padStart(4, '0')}.png`), Buffer.from(r.png.split(',')[1], 'base64'));
    meta.labels.at.push([r.marker]); meta.audio.push([...r.audio, 0, 0]); meta.film.view.push(r.view); meta.film.walkAt.push(+t.toFixed(4));
    if (n % 40 === 0) process.stdout.write(`frame ${n} at x ${x} (${((Date.now() - t0) / 1000).toFixed(0)} s)\n`);
  }
  fs.writeFileSync(path.join(outDir, 'meta.json'), JSON.stringify(meta));

  // ARS-172 (master plan §47.3): how this recording was made, for the film's manifest (scripts/film/manifest.mjs): the command, the build's
  // commit, the browser, the time. encode.mjs carries it next to the encoded film.
  fs.writeFileSync(path.join(outDir, 'recording.json'), JSON.stringify({ script: path.basename(new URL(import.meta.url).pathname), args: process.argv.slice(2), at: new Date().toISOString(),
    browser: browser.version(), build: (() => { try { return JSON.parse(fs.readFileSync(path.join(buildDir, 'version.json'), 'utf8')); } catch { return null; } })(),
    git: (() => { try { return execSync('git rev-parse HEAD', { cwd: path.dirname(new URL(import.meta.url).pathname) }).toString().trim(); } catch { return null; } })() }, null, 1));
  console.log(`recorded ${frameAt.length} frames ${size.width}x${size.height} in ${((Date.now() - t0) / 1000).toFixed(0)} s; page errors: ${errors.length}`, errors.slice(0, 3));
} finally { await browser.close(); server.kill(); }
