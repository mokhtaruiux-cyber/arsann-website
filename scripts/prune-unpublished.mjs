#!/usr/bin/env node
// ARS-181: the built site must not carry pictures of unpublished scenes (they stay in public/ for the next releases).
//   node scripts/prune-unpublished.mjs <outDir>
// Stills are named by scene number (s1-…, s14-…, c13-…); every one above the last published scene is left out of the build.
import fs from 'node:fs'; import path from 'node:path';
const out = process.argv[2];
const live = [...fs.readFileSync(new URL('../src/lib/story/scenes.ts', import.meta.url), 'utf8').matchAll(/\{ id: '\w+', slug: .*?live: (true|false)/g)].map(m => m[1] === 'true');
const last = live.indexOf(false) < 0 ? live.length : live.indexOf(false);
if (!out || last < 1 || live.slice(last).includes(true)) { console.error('prune-unpublished: no build folder, or the published scenes are not the first ones'); process.exit(1); }
let n = 0;
for (const set of fs.readdirSync(path.join(out, 'stills'), { withFileTypes: true })) {
  if (!set.isDirectory()) continue;
  for (const f of fs.readdirSync(path.join(out, 'stills', set.name))) { const m = /^[sc](\d+)-/.exec(f); if (m && +m[1] > last) { fs.rmSync(path.join(out, 'stills', set.name, f)); n++; } }
}
// ARS-187: the car world's model folders of unpublished scenes (lib/scene04/carFiles.ts LATER_SCENES). The car scene asks only for the
// folders of live scenes (carScene.ts `laterLive`), so nothing on the site can ask for these. public/ keeps them.
const ids = [...fs.readFileSync(new URL('../src/lib/story/scenes.ts', import.meta.url), 'utf8').matchAll(/\{ id: '(\w+)', slug: .*?live: (true|false)/g)];
const isLive = Object.fromEntries(ids.map(m => [m[1], m[2] === 'true']));
const later = [...fs.readFileSync(new URL('../src/lib/scene04/carFiles.ts', import.meta.url), 'utf8').matchAll(/\{ id: '(\w+)', dir: '\/models\/(scene\d+)\/'/g)];
const dirs = [];
for (const [, id, dir] of later) {
  if (!(id in isLive)) { console.error(`prune-unpublished: ${id} (models/${dir}) is not a scene in scenes.ts`); process.exit(1); }
  if (!isLive[id] && fs.existsSync(path.join(out, 'models', dir))) { fs.rmSync(path.join(out, 'models', dir), { recursive: true }); dirs.push(dir); }
}
console.log(`prune-unpublished: ${n} pictures of scenes after ${last} left out${dirs.length ? `; model folders of unpublished scenes left out: ${dirs.join(', ')}` : ''}`);
