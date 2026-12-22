// ARS-155 (master plan §46.5): records the car film's frames from a diagnostics build (PERF=1 scripts/perf/build.sh <label>) for the film
// prototype. Each frame is drawn by the live car scene itself (window.__car.render(frame, 12)) at Ultra quality, with the visibility table
// off and the engine clock held at 12 s (as ARSANN Studio does), in a 9:16 window of 720x1280 (--size WxH, --dsf N): the car canvas is
// 720x1280. The live camera keeps the film's vertical view on every screen narrower than 16:9 and crops the sides, so a 9:16 recording
// shows exactly what the live 3D shows on any phone up to 9:16 (cropped at the sides, never at top and bottom). With browser bars, real
// phone windows are about 0.45-0.54 wide per unit of height. Only the 3D is saved (no page text). With each frame it
// saves what the page needs without the 3D: the label anchor points (as fractions of the frame) and the drive sound's inputs.
//   node scripts/film/record.mjs <buildDir> <outDir> [from=0] [to=239] [--size 720x1280] [--dsf 1] [--count N] [--jpeg Q]
// ARS-160: --count N records N frames evenly spaced from `from` to `to` (the live scene draws between its baked frames: camera and car are
// interpolated, so N = 2×239+1 = 479 gives every half frame, 3×239+1 = 718 every third); --jpeg Q saves JPEG at quality Q (0-1) instead of PNG
// (a fifth of the disk; at 0.95 far finer than the film's own compression).
// ARS-174: the steam (Scene 11's wash) runs on its own clock, the frame at the car film's 24 fps (12 s + frame / 24), and the 240 frames before
// `from` are drawn first, unsaved: its jets switch on and off with the film frames but ease by elapsed time, and with the world's clock held
// they stayed as they were at the first frame (no steam at all). Traffic, light trails and data pulses stay held at 12 s, as before.
// Out: <outDir>/frames/0000.png …, <outDir>/meta.json { width, height, from, to, labels: { names, at: [frame][name] = [x, y, on] }, audio: [frame] = [speed, gap, height, garage] }
import { chromium } from '@playwright/test';
import { execSync, spawn } from 'node:child_process';
import fs from 'node:fs'; import path from 'node:path'; import net from 'node:net';

const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf('--' + k); return i < 0 ? d : argv.splice(i, 2)[1]; };
const [vw, vh] = opt('size', '720x1280').split('x').map(Number), dsf = +opt('dsf', '1'), count = +opt('count', '0'), jpeg = opt('jpeg', null), query = opt('query', '');   // ARS-191: extra page flags, e.g. p11=+spikefix (they come first, so a p1= there replaces -pvs)
const [buildDir, outDir, fromArg = '0', toArg = '239'] = argv;
if (!buildDir || !outDir) { console.error('usage: record.mjs <buildDir> <outDir> [from] [to]'); process.exit(1); }
const from = +fromArg, to = +toArg, here = path.dirname(new URL(import.meta.url).pathname);
fs.mkdirSync(path.join(outDir, 'frames'), { recursive: true });
const port = await new Promise(r => { const s = net.createServer(); s.listen(0, () => { const p = s.address().port; s.close(() => r(p)); }); });
const server = spawn('node', [path.join(here, '..', 'perf', 'serve.mjs'), path.resolve(buildDir), String(port)], { stdio: 'ignore' });
await new Promise(r => setTimeout(r, 600));
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu-rasterization'] });
try {
  const page = await (await browser.newContext({ viewport: { width: vw, height: vh }, deviceScaleFactor: dsf })).newPage();
  const errors = []; page.on('pageerror', e => errors.push(String(e).slice(0, 200)));
  await page.goto(`http://localhost:${port}/arsann-website/en/?quality=ultra${query ? `&${query}` : ''}&p1=-pvs${/(^|&)p3=/.test(query) ? '' : '&p3=-mirroridle'}`, { timeout: 120000 });
  await page.waitForFunction(() => window.__arsann && window.__engine && !document.querySelector('.arsann-loader'), null, { timeout: 180000 });
  await page.evaluate(() => window.__arsann.jump(window.__arsann.splits()[2] + 0.002));
  await page.waitForFunction(() => window.__car && window.__carAudio, null, { timeout: 240000 });
  await page.evaluate(() => window.__car.complete);
  await page.waitForFunction(() => window.__car.caughtUp(), null, { timeout: 120000 }).catch(() => {});
  await page.waitForTimeout(3000);   // mirror captures and the warm-up finish
  // 2026-12-22: the live page captures the mirrors only once the story stands still (mirroridle); the recorder turns that off (above,
  // unless --query sets p3) and waits until every mirror carries its capture, so each film shows the mirrors as the live page does
  await page.waitForFunction(() => { let n = 0, done = 0; window.__car.scene.traverse(o => { if (/^mirror(\.\d+)?$/.test(o.material?.name ?? '')) { n++; if (o.material.isMeshBasicMaterial) done++; } }); return n === 0 || done === n; }, null, { timeout: 60000 });
  await page.evaluate(() => window.__engine.freeze(12));
  const size = await page.evaluate(() => { const c = window.__car.renderer.domElement; return { width: c.width, height: c.height }; });
  const at = count > 1 ? Array.from({ length: count }, (_, i) => +(from + i * (to - from) / (count - 1)).toFixed(4)) : Array.from({ length: to - from + 1 }, (_, i) => from + i);
  const ext = jpeg ? 'jpg' : 'png';
  // ARS-173: the car world's scene ranges (car frames of each later scene), so the page's city film table (lib/film/city.ts) can be checked
  const segments = await page.evaluate(() => window.__car.segments);
  const meta = { ...size, from, to, count: at.length, ext, frameAt: at, clock: 12, steamClock: '12 + frame / 24', quality: 'ultra', segments, labels: { names: [], at: [] }, audio: [] };
  await page.evaluate(([a, b]) => { for (let k = a; k < b; k++) window.__car.render(k, 12, 12 + k / 24); }, [Math.max(0, Math.floor(from) - 240), Math.floor(from)]);   // ARS-174: steam run-up
  const t0 = Date.now();
  for (let n = 0; n < at.length; n++) {
    const k = at[n];
    const r = await page.evaluate(([k, jpeg]) => {
      const car = window.__car; car.render(k, 12, 12 + k / 24);
      const png = jpeg ? car.renderer.domElement.toDataURL('image/jpeg', +jpeg) : car.renderer.domElement.toDataURL('image/png');   // same task as the draw: the drawing buffer still holds this frame
      const a = window.__carAudio;
      return { png, labels: car.labels(1, 1).map(l => [l.name, +l.x.toFixed(5), +l.y.toFixed(5), +l.on.toFixed(3)]), audio: [+a.speed.toFixed(3), +a.gap.toFixed(3), +a.height.toFixed(3), a.garage] };
    }, [k, jpeg]);
    fs.writeFileSync(path.join(outDir, 'frames', `${String(n).padStart(4, '0')}.${ext}`), Buffer.from(r.png.split(',')[1], 'base64'));
    if (!meta.labels.names.length) meta.labels.names = r.labels.map(l => l[0]);
    meta.labels.at.push(r.labels.map(l => [l[1], l[2], l[3]])); meta.audio.push(r.audio);
    if (n % 40 === 0) process.stdout.write(`frame ${n} at ${k} (${((Date.now() - t0) / 1000).toFixed(0)} s)\n`);
  }
  fs.writeFileSync(path.join(outDir, 'meta.json'), JSON.stringify(meta));

  // ARS-172 (master plan §47.3): how this recording was made, for the film's manifest (scripts/film/manifest.mjs): the command, the build's
  // commit, the browser, the time. encode.mjs carries it next to the encoded film.
  fs.writeFileSync(path.join(outDir, 'recording.json'), JSON.stringify({ script: path.basename(new URL(import.meta.url).pathname), args: process.argv.slice(2), at: new Date().toISOString(),
    browser: browser.version(), build: (() => { try { return JSON.parse(fs.readFileSync(path.join(buildDir, 'version.json'), 'utf8')); } catch { return null; } })(),
    git: (() => { try { return execSync('git rev-parse HEAD', { cwd: path.dirname(new URL(import.meta.url).pathname) }).toString().trim(); } catch { return null; } })() }, null, 1));
  console.log(`recorded ${at.length} frames ${size.width}x${size.height} in ${((Date.now() - t0) / 1000).toFixed(0)} s; page errors: ${errors.length}`);
} finally { await browser.close(); server.kill(); }
