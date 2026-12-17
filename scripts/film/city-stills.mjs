// ARS-173 (master plan §47.6): the city scenes' still pictures (Scenes 04-16), the static fallback where neither a film nor the live car
// world can be shown, and what a city scene without a film yet shows. Recorded the way scripts/film/record.mjs records the films: the live
// car world of a diagnostics build (PERF=1 scripts/perf/build.sh <label>) draws each frame itself (window.__car.render(frame, 12)), Ultra,
// the visibility table off, the engine clock held at 12 s; only the 3D is saved (the page text, labels and header stay live on the page).
// Two sets, as for Scenes 01-03 (lib/scene01/stills.ts): portrait 720x1280 (phones; the films' own 9:16) and wide 1280x720 (wider screens).
// Each still is a car frame at a fraction of its scene's scroll (3 per scene, 4 in the long ones); with it the label anchors (fractions of
// the frame) and the drive sound's inputs, so the page places the real labels and keeps the sound in step.
// ARS-174: the steam runs on its own clock (12 s + frame / 24) and each still is preceded by the 240 frames before it, drawn unsaved, so the
// wash scene's jets show as they do at that point of the scene (scripts/film/record.mjs, same rule).
//   node scripts/film/city-stills.mjs <buildDir> <outDir> [--q 74]
// Out: <outDir>/{portrait,wide}/cNN-UUU.webp and <outDir>/city-stills.json (the shape of src/lib/film/city-stills.json; copy both in)
import { chromium } from '@playwright/test';
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs'; import path from 'node:path'; import net from 'node:net';

const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf('--' + k); return i < 0 ? d : argv.splice(i, 2)[1]; };
const q = opt('q', '74'), only = opt('only', null)?.split(',');
const [buildDir, outDir] = argv;
if (!buildDir || !outDir) { console.error('usage: city-stills.mjs <buildDir> <outDir> [--q 74] [--only c16-100,…]'); process.exit(1); }
// --only: just those stills, merged into <outDir>/city-stills.json (the others are kept as they are)
const here = path.dirname(new URL(import.meta.url).pathname);
// the city's scenes in car frames (src/lib/film/city.ts; checked against the live world's own segments below)
const CITY = [['s04', 'car', 0, 239], ['s05', 'paid', 240, 479], ['s06', 'hardware', 480, 719], ['s07', 'ticketless', 720, 959], ['s08', 'ev', 960, 1199],
  ['s09', 'valet', 1200, 1743], ['s10', 'onstreet', 1744, 2260], ['s11', 'wash', 2261, 2748], ['s12', 'digital', 2749, 3108], ['s13', 'app', 3109, 3468],
  ['s15', 'sectors', 3469, 4018], ['s16', 'corridor', 4019, 4348]].map(([id, scene, from, to]) => ({ id, scene, from, to }));
const SETS = [{ dir: 'portrait', size: [720, 1280] }, { dir: 'wide', size: [1280, 720] }];
const port = await new Promise(r => { const s = net.createServer(); s.listen(0, () => { const p = s.address().port; s.close(() => r(p)); }); });
const server = spawn('node', [path.join(here, '..', 'perf', 'serve.mjs'), path.resolve(buildDir), String(port)], { stdio: 'ignore' });
await new Promise(r => setTimeout(r, 600));
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu-rasterization'] });
const out = { about: "ARS-173 (master plan §47.6): the city scenes' still pictures (Scenes 04-16, the static fallback), written by scripts/film/city-stills.mjs" };
try {
  for (const set of SETS) {
    const [vw, vh] = set.size;
    const page = await (await browser.newContext({ viewport: { width: vw, height: vh }, deviceScaleFactor: 1 })).newPage();
    const errors = []; page.on('pageerror', e => errors.push(String(e).slice(0, 200)));
    await page.goto(`http://localhost:${port}/arsann-website/en/?quality=ultra&p1=-pvs`, { timeout: 120000 });
    await page.waitForFunction(() => window.__arsann && window.__engine && !document.querySelector('.arsann-loader'), null, { timeout: 180000 });
    await page.evaluate(() => window.__arsann.jump(window.__arsann.splits()[2] + 0.002));
    await page.waitForFunction(() => window.__car && window.__carAudio, null, { timeout: 240000 });
    await page.evaluate(() => window.__car.complete);
    await page.waitForFunction(() => window.__car.caughtUp(), null, { timeout: 120000 }).catch(() => {});
    await page.waitForTimeout(3000);
    await page.evaluate(() => window.__engine.freeze(12));
    const world = await page.evaluate(() => window.__car.segments);
    for (const s of CITY.slice(1)) { const w = world.find(x => x.id === s.scene); if (!w || w.from !== s.from || w.to !== s.to) throw new Error(`${s.id}: the live world has ${JSON.stringify(w)}, the table ${s.from}-${s.to}`); }
    const size = await page.evaluate(() => { const c = window.__car.renderer.domElement; return [c.width, c.height]; });
    if (size[0] !== vw || size[1] !== vh) throw new Error(`car canvas ${size} in a ${vw}x${vh} window`);
    fs.mkdirSync(path.join(outDir, set.dir), { recursive: true });
    const stills = [];
    for (const s of CITY) {
      // the last scene also at its very end: Scene 17 holds that frame under its card (master plan §47.6)
      const n = s.to - s.from + 1, us = [...(n >= 480 ? [0.1, 0.37, 0.63, 0.9] : [0.15, 0.5, 0.85]), ...(s === CITY.at(-1) ? [1] : [])];
      for (const u of us) {
        // the car frame at u of the scene's scroll (Scene04CarLive frame(): Scene 04 maps its film over 0-239; a later scene from its
        // previous frame through its own)
        const frame = +(s.id === 's04' ? u * 239 : s.from - 1 + u * n).toFixed(2), name = `c${s.id.slice(1)}-${String(Math.round(u * 100)).padStart(3, '0')}`;
        if (only && !only.includes(name)) continue;
        const r = await page.evaluate(k => { const car = window.__car; for (let j = 240; j > 0; j--) if (k - j >= 0) car.render(k - j, 12, 12 + (k - j) / 24); car.render(k, 12, 12 + k / 24);
          const png = car.renderer.domElement.toDataURL('image/png'), a = window.__carAudio;
          return { png, labels: car.labels(1, 1).filter(l => l.on > 0).map(l => [l.name, +l.x.toFixed(5), +l.y.toFixed(5), +l.on.toFixed(3)]), audio: [+a.speed.toFixed(3), +a.gap.toFixed(3), +a.height.toFixed(3), a.garage] }; }, frame);
        const png = path.join(outDir, set.dir, `${name}.png`), webp = path.join(outDir, set.dir, `${name}.webp`);
        fs.writeFileSync(png, Buffer.from(r.png.split(',')[1], 'base64'));
        execFileSync('cwebp', ['-quiet', '-q', q, '-m', '6', png, '-o', webp]); fs.rmSync(png);
        stills.push({ name, seg: s.id, frame, labels: r.labels, audio: r.audio });
        console.log(set.dir, name, 'frame', frame, `${(fs.statSync(webp).size / 1024).toFixed(0)} KB`, 'labels', r.labels.length);
      }
    }
    out[set.dir] = { dir: set.dir, size: set.size, stills };
    if (errors.length) console.warn('page errors', errors);
    await page.close();
  }
  const file = path.join(outDir, 'city-stills.json');
  if (only && fs.existsSync(file)) {   // merge: the stills made now replace their namesakes, the others stay; each set in scene and frame order
    const old = JSON.parse(fs.readFileSync(file, 'utf8'));
    for (const set of SETS) { const made = out[set.dir].stills, keep = old[set.dir].stills.filter(x => !made.some(y => y.name === x.name));
      out[set.dir].stills = [...keep, ...made].sort((a, b) => a.frame - b.frame); }
  }
  fs.writeFileSync(file, JSON.stringify(out));
} finally { await browser.close(); server.kill(); }
