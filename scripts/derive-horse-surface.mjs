// Derives the horse surface samples used by the halter straps and the fitted eyes (ARS-003), from the EXPORTED horse.glb only.
// No Blender file is read or written. Output: public/models/scene03/derived/horse-surface-hits.v1.json
// Usage: node scripts/derive-horse-surface.mjs [--check]
// It runs the real runtime modules (HorseHalter.ts, HeritageCharacterFinish.ts, surfaceHits.ts, compiled to CommonJS) against the same geometry
// GLTFLoader builds in the browser, records every ray query and its hit, then replays the record and compares it with live casts.
import { execFileSync } from 'node:child_process'; import { createHash } from 'node:crypto'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module';
import { NodeIO } from '@gltf-transform/core';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..'); process.chdir(root);
const SRC_GLB = 'public/models/scene03/horse.glb', OUT = 'public/models/scene03/derived/horse-surface-hits.v1.json', BUILD = 'node_modules/.cache/arsann-derive';
// 1. compile the runtime modules unchanged (CommonJS so extension-less relative imports resolve in Node)
fs.rmSync(BUILD, { recursive: true, force: true }); fs.mkdirSync(BUILD, { recursive: true }); fs.writeFileSync(path.join(BUILD, 'package.json'), '{"type":"commonjs"}');
try { execFileSync('npx', ['tsc', '--outDir', BUILD, '--rootDir', 'src', '--module', 'commonjs', '--moduleResolution', 'node10', '--target', 'es2022', '--lib', 'es2022,dom', '--esModuleInterop', '--skipLibCheck', '--noEmitOnError', 'false',
  'src/lib/scene03/surfaceHits.ts', 'src/components/experience/HorseHalter.ts', 'src/components/experience/HeritageCharacterFinish.ts'], { stdio: 'pipe' }); } catch (e) { /* type errors are irrelevant here (DOM-only code paths); the JS is still emitted */ if (!fs.existsSync(path.join(BUILD, 'lib/scene03/surfaceHits.js'))) throw e; }
// 2. the eye builder paints an iris on a 2D canvas: give it an inert canvas (only the ray queries matter here)
const ctx2d = new Proxy({}, { get: (_, k) => k === 'createRadialGradient' || k === 'createLinearGradient' ? () => ({ addColorStop() {} }) : k === 'canvas' ? {} : () => {}, set: () => true });
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx2d, style: {} }) };
const require = createRequire(path.join(root, BUILD, 'x.js'));
const THREE = require('three'); const { liveSurfaceHit, bakedSurfaceHit, HORSE_PLACEMENT } = require('./lib/scene03/surfaceHits.js');
const { makeHorseHalter } = require('./components/experience/HorseHalter.js'); const { finishOrganicGeometry, makeHorseEyes } = require('./components/experience/HeritageCharacterFinish.js');
// 3. rebuild the horse exactly like GLTFLoader + Scene03HorseCanvas (scene → node "world" → mesh "geometry_0", identity node transforms, FrontSide material)
async function buildHorse() {
  const doc = await new NodeIO().read(SRC_GLB); const r = doc.getRoot(); const scene = new THREE.Group();
  const walk = (node, parent) => { const mesh = node.getMesh(); let obj;
    if (mesh) { const prim = mesh.listPrimitives()[0]; const g = new THREE.BufferGeometry(); const a = (s) => prim.getAttribute(s);
      g.setAttribute('position', new THREE.BufferAttribute(a('POSITION').getArray(), 3)); if (a('TEXCOORD_0')) g.setAttribute('uv', new THREE.BufferAttribute(a('TEXCOORD_0').getArray(), 2)); g.setIndex(new THREE.BufferAttribute(prim.getIndices().getArray(), 1));
      const mat = prim.getMaterial(); obj = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ side: mat?.getDoubleSided() ? THREE.DoubleSide : THREE.FrontSide })); }
    else obj = new THREE.Object3D();
    obj.name = node.getName(); obj.position.fromArray(node.getTranslation()); obj.quaternion.fromArray(node.getRotation()); obj.scale.fromArray(node.getScale()); parent.add(obj); node.listChildren().forEach(c => walk(c, obj)); };
  r.listScenes()[0].listChildren().forEach(n => walk(n, scene));
  scene.scale.setScalar(HORSE_PLACEMENT.scale); scene.position.set(...HORSE_PLACEMENT.position); scene.rotation.y = HORSE_PLACEMENT.rotationY;
  let mesh = null; scene.traverse(o => { if (!mesh && o.isMesh) mesh = o; }); finishOrganicGeometry(mesh.geometry, 'horse');
  return { scene, mesh };
}
// 4. record
const { scene, mesh } = await buildHorse(); const live = liveSurfaceHit(scene); const inputs = [], hits = [];
const recorder = (o, d, near, far) => { const p = live(o, d, near, far); inputs.push(o.x, o.y, o.z, d.x, d.y, d.z); hits.push(p ? p.x : NaN, p ? p.y : NaN, p ? p.z : NaN); return p; };
const t0 = performance.now(); makeHorseEyes(scene, new THREE.Texture(), recorder); makeHorseHalter(scene, new THREE.MeshStandardMaterial(), recorder); const liveMs = performance.now() - t0;
const count = inputs.length / 6; const b64 = (ta) => Buffer.from(ta.buffer).toString('base64');
const data = { version: 1, generator: 'scripts/derive-horse-surface.mjs', source: { file: 'public/models/scene03/horse.glb', sha256: createHash('sha256').update(fs.readFileSync(SRC_GLB)).digest('hex'), vertices: mesh.geometry.getAttribute('position').count, indices: mesh.geometry.getIndex().count },
  placement: HORSE_PLACEMENT, count, inputs: b64(new Float32Array(inputs)), hits: b64(new Float64Array(hits)) };
// 5. self-check: replay through the runtime player (same call order as at runtime: eyes, then halter), verifying every sample against a fresh live cast
globalThis.atob ??= (s) => Buffer.from(s, 'base64').toString('binary');
const fresh = await buildHorse(); const stats = { mode: 'baked', calls: 0, fallbacks: 0, maxDelta: 0, checked: 0 };
const player = bakedSurfaceHit(data, liveSurfaceHit(fresh.scene), stats, true); makeHorseEyes(fresh.scene, new THREE.Texture(), player); makeHorseHalter(fresh.scene, new THREE.MeshStandardMaterial(), player);
const timed = await buildHorse(); const quiet = { mode: 'baked', calls: 0, fallbacks: 0, maxDelta: 0, checked: 0 }; const replayer = bakedSurfaceHit(data, liveSurfaceHit(timed.scene), quiet);
const t1 = performance.now(); makeHorseEyes(timed.scene, new THREE.Texture(), replayer); makeHorseHalter(timed.scene, new THREE.MeshStandardMaterial(), replayer); const bakedMs = performance.now() - t1;
if (stats.fallbacks || stats.maxDelta !== 0 || stats.checked !== count) { console.error('SELF-CHECK FAILED', stats); process.exit(1); }
const misses = hits.filter((v, i) => i % 3 === 0 && Number.isNaN(v)).length;
if (!process.argv.includes('--check')) { fs.mkdirSync(path.dirname(OUT), { recursive: true }); fs.writeFileSync(OUT, JSON.stringify(data)); }
console.log(JSON.stringify({ out: process.argv.includes('--check') ? '(check only)' : OUT, bytes: JSON.stringify(data).length, rays: count, misses, sourceSha256: data.source.sha256.slice(0, 16), liveMs: Math.round(liveMs), replayMs: Math.round(bakedMs), selfCheck: { calls: stats.calls, fallbacks: stats.fallbacks, checked: stats.checked, maxDelta: stats.maxDelta } }));
