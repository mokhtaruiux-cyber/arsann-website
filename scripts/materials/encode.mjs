// ARS-199 (master plan §49.1 step 0c, W1): the materials library (~/ARSANN/materials, docs/MATERIALS_LIBRARY.md) to web files.
// Reads library.json and writes, for every material a scene uses (usedBy not empty) that has a colour, a normal and a roughness map:
//   public/materials/<id>/colour.<res>.<hash8>.ktx2   sRGB colour
//   public/materials/<id>/normal.<res>.<hash8>.ktx2   OpenGL normal, normal-map mode (re-normalised after resizing)
//   public/materials/<id>/orm.<res>.<hash8>.ktx2      R ambient occlusion (1 if none), G roughness, B metalness (0 if none)
// at 1024 and 2048 px, <id>/material.json, and public/materials/manifest.json (every material.json: source, licence, tile size in metres,
// mean colour and roughness, files and bytes). Profiles (the quality per scene is the owner's choice, made in Studio):
//   lean (default): colour and ORM ETC1S quality 230, normal UASTC + RDO 4. Clean Asphalt at 1K: about 1.1 MB for the three maps.
//   high: all three UASTC + RDO 1 (as the desert ground, ARS-031). Clean Asphalt at 1K: 2.9 MB; at 2K 13.3 MB.
// Rows are stored top first and not flipped: the engine projects the maps itself (lib/materials), v runs down the picture.
// EXR maps are read with three's EXRLoader (rows bottom first there, so flipped to match the JPG/PNG maps).
// Generated, local only: public/materials/ is ignored by git, like public/film/. Nothing reads Blender files.
// Usage: node scripts/materials/encode.mjs [--profile=lean|high] [--only=id,id] [--res=1024,2048] [--jobs=N] [--force]
//   (one process per material, N at a time; default: half the cores. Basis encoding uses one core per process.)
import { spawn } from 'node:child_process'; import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import crypto from 'node:crypto';
import sharp from 'sharp'; import { encodeToKTX2 } from 'ktx2-encoder';
import * as THREE from 'three'; import { EXRLoader } from 'three/examples/jsm/loaders/EXRLoader.js';

const LIB = process.env.ARSANN_MATERIALS ?? path.join(os.homedir(), 'ARSANN/materials');
const OUT = 'public/materials';
const arg = (k) => process.argv.find(a => a.startsWith(`--${k}=`))?.split('=')[1];
const ONLY = arg('only')?.split(','), RES = (arg('res') ?? '1024,2048').split(',').map(Number), FORCE = process.argv.includes('--force');
const PROFILE = arg('profile') ?? 'lean', JOBS = Number(arg('jobs') ?? Math.max(1, Math.floor(os.cpus().length / 2))), CHILD = process.argv.includes('--child');
if (!['lean', 'high'].includes(PROFILE)) throw new Error(`unknown profile ${PROFILE}`);
const VERSION = 2;   // bump when the encoding below changes (every file is made again); 2: normal maps lose their slow tilt (flattenNormal)
// tile sizes Poly Haven publishes (info API "dimensions", mm); ambientCG publishes none for Concrete048 (assumed, to be checked per scene)
const TILE = { clean_asphalt: [2.1, 2.1], concrete_wall_001: [1.5, 1.5], sparse_grass: [2, 2], floor_tiles_02: [4, 4], marble_01: [1.5, 1.5], marble_tiles: [2, 2], stone_tiles: [3.17, 3.17], concrete048: [2, 2], oak_veneer_01: [1.83, 1.83], metal049a: [1, 1], wood_textured_concrete: [1.8, 1.8], travertine009: [1.2, 1.2], concrete046: [2.4, 2.4] };
const TILE_SOURCE = (id) => id === 'concrete048' ? 'assumed 2 m (ambientCG publishes no size)' : id === 'metal049a' ? 'assumed 1 m (ambientCG publishes no size)' : ['travertine009', 'concrete046'].includes(id) ? 'ambientCG dimensions' : 'Poly Haven dimensions';

const lib = JSON.parse(fs.readFileSync(path.join(LIB, 'library.json'), 'utf8'));
const manifestPath = path.join(OUT, 'manifest.json');
const entryPath = (id) => path.join(OUT, id, 'material.json');
const oldEntry = (id) => { try { return JSON.parse(fs.readFileSync(entryPath(id), 'utf8')); } catch { return null; } };
const decoder = async (buf) => { const { data, info } = await sharp(buf).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); return { data: new Uint8Array(data), width: info.width, height: info.height }; };
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');

/** one channel set of a map as RGBA bytes, rows top first, at the source size */
async function readMap(file) {
  const abs = path.join(LIB, file.path);
  if (abs.endsWith('.exr')) {
    const t = new EXRLoader().setDataType(THREE.FloatType).parse(fs.readFileSync(abs).buffer);
    const { width: W, height: H } = t, c = t.data.length / (W * H), out = Buffer.alloc(W * H * 4);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const s = ((H - 1 - y) * W + x) * c, d = (y * W + x) * 4;
      for (let k = 0; k < 3; k++) out[d + k] = Math.round(Math.min(1, Math.max(0, t.data[s + Math.min(k, c - 1)])) * 255); out[d + 3] = 255; }
    return { data: out, width: W, height: H };
  }
  const { data, info } = await sharp(abs).removeAlpha().ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}
/** owner, 2026-12-21 ("pave look like small repetitive tiles?"): a scanned normal map tilts slowly across its tile (Clean Asphalt about
 *  1 degree per quarter), so a low sun lights every tile as a ramp that steps at the seam, and the road shows a grid of squares. Take
 *  out everything wider than an eighth of the tile: subtract a wrap-around, bilinear low pass of x and y on a G x G grid, keep z,
 *  normalise. The fine grain is untouched and the map still tiles. */
function flattenNormal(img, G = 8) {
  const S = img.width, d = img.data, cell = S / G, bx = new Float64Array(G * G), by = new Float64Array(G * G);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = (y * S + x) * 4, b = ((y / cell) | 0) * G + ((x / cell) | 0); bx[b] += d[i] / 127.5 - 1; by[b] += d[i + 1] / 127.5 - 1; }
  const n = cell * cell; for (let b = 0; b < G * G; b++) { bx[b] /= n; by[b] /= n; }
  const w = (k) => (k + G) % G, out = Buffer.from(d);
  for (let y = 0; y < S; y++) { const fy = (y + 0.5) / cell - 0.5, y0 = Math.floor(fy), ty = fy - y0;
    for (let x = 0; x < S; x++) { const fx = (x + 0.5) / cell - 0.5, x0 = Math.floor(fx), tx = fx - x0, i = (y * S + x) * 4;
      const at = (arr) => (arr[w(y0) * G + w(x0)] * (1 - tx) + arr[w(y0) * G + w(x0 + 1)] * tx) * (1 - ty) + (arr[w(y0 + 1) * G + w(x0)] * (1 - tx) + arr[w(y0 + 1) * G + w(x0 + 1)] * tx) * ty;
      let vx = d[i] / 127.5 - 1 - at(bx), vy = d[i + 1] / 127.5 - 1 - at(by), vz = d[i + 2] / 127.5 - 1; const l = Math.hypot(vx, vy, vz) || 1;
      out[i] = Math.round((vx / l + 1) * 127.5); out[i + 1] = Math.round((vy / l + 1) * 127.5); out[i + 2] = Math.round((vz / l + 1) * 127.5); } }
  return { ...img, data: out };
}
const resize = async (img, res) => img.width === res ? img : { ...(await sharp(img.data, { raw: { width: img.width, height: img.height, channels: 4 } }).resize(res, res, { kernel: 'lanczos3' }).raw().toBuffer({ resolveWithObject: true }).then(({ data }) => ({ data }))), width: res, height: res };
const png = (img) => sharp(img.data, { raw: { width: img.width, height: img.height, channels: 4 } }).png({ compressionLevel: 1 }).toBuffer();
const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };

const PROFILES = {
  lean: {
    colour: { isUASTC: false, qualityLevel: 230, compressionLevel: 2, isPerceptual: true, isSetKTX2SRGBTransferFunc: true },
    normal: { isUASTC: true, uastcLDRQualityLevel: 2, isNormalMap: true, isPerceptual: false, enableRDO: true, rdoQualityLevel: 4, isSetKTX2SRGBTransferFunc: false },
    orm: { isUASTC: false, qualityLevel: 230, compressionLevel: 2, isPerceptual: false, isSetKTX2SRGBTransferFunc: false },
  },
  high: {
    colour: { isUASTC: true, uastcLDRQualityLevel: 2, isPerceptual: true, enableRDO: true, rdoQualityLevel: 1, isSetKTX2SRGBTransferFunc: true },
    normal: { isUASTC: true, uastcLDRQualityLevel: 2, isNormalMap: true, isPerceptual: false, enableRDO: true, rdoQualityLevel: 1, isSetKTX2SRGBTransferFunc: false },
    orm: { isUASTC: true, uastcLDRQualityLevel: 2, isPerceptual: false, enableRDO: true, rdoQualityLevel: 1, isSetKTX2SRGBTransferFunc: false },
  },
};
const OPTS = PROFILES[PROFILE];
// the basis encoder prints every slice; keep this script's own lines only
const log = console.log; console.log = (...a) => { const t = String(a[0] ?? ''); if (!/^(Slice|Total slices|Mode:|Encoding slice|basis_compressor)/.test(t)) log(...a); };

const usable = lib.materials.filter(m => m.usedBy?.length && ['colour', 'normal (OpenGL)', 'roughness'].every(k => m.files.some(f => f.map === k)));
const report = [];
if (!CHILD && JOBS > 1) {
  // one process per material, JOBS at a time (each Basis encoder runs on one core)
  const ids = usable.map(m => m.id).filter(id => !ONLY || ONLY.includes(id)), pass = process.argv.slice(2).filter(a => !a.startsWith('--only=') && !a.startsWith('--jobs='));
  let next = 0, failed = 0;
  const run = () => next < ids.length ? new Promise(res => { const id = ids[next++]; const c = spawn(process.execPath, [process.argv[1], `--only=${id}`, '--child', ...pass], { stdio: 'inherit' }); c.on('exit', code => { if (code) { failed++; log(`${id}: FAILED (${code})`); } res(); }); }).then(run) : Promise.resolve();
  await Promise.all(Array.from({ length: Math.min(JOBS, ids.length) }, run));
  if (failed) process.exitCode = 1;
} else for (const m of usable) {
  const pick = (map) => m.files.filter(f => f.map === map).sort((a, b) => (b.resolution ?? '').localeCompare(a.resolution ?? '') || (a.path.endsWith('.exr') ? 1 : -1) - (b.path.endsWith('.exr') ? 1 : -1))[0];
  const src = { colour: pick('colour'), normal: pick('normal (OpenGL)'), rough: pick('roughness'), ao: pick('ambient occlusion'), metal: pick('metalness') };
  if (ONLY && !ONLY.includes(m.id)) continue;
  // the cache key: the source files' hashes (library.json) and this encoder's settings
  const key = sha(JSON.stringify({ VERSION, PROFILE, OPTS, RES, src: Object.fromEntries(Object.entries(src).filter(([, f]) => f).map(([k, f]) => [k, f.sha256 ?? f.path])) })).slice(0, 16);
  const prev = oldEntry(m.id);
  if (!FORCE && prev?.key === key && Object.values(prev.maps).every(r => Object.values(r).every(f => fs.existsSync(path.join(OUT, f.file))))) { console.log(`${m.id}: unchanged`); continue; }
  const dir = path.join(OUT, m.id); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  const t0 = Date.now();
  const colour = await readMap(src.colour), normal = flattenNormal(await readMap(src.normal)), rough = await readMap(src.rough);
  const ao = src.ao ? await readMap(src.ao) : null, metal = src.metal ? await readMap(src.metal) : null;
  const S = colour.width;
  for (const [k, im] of Object.entries({ normal, rough, ao, metal })) if (im && im.width !== S) throw new Error(`${m.id}: ${k} is ${im.width} px, colour ${S} px`);
  const orm = { data: Buffer.alloc(S * S * 4), width: S, height: S };
  for (let i = 0; i < S * S; i++) { orm.data[i * 4] = ao ? ao.data[i * 4] : 255; orm.data[i * 4 + 1] = rough.data[i * 4]; orm.data[i * 4 + 2] = metal ? metal.data[i * 4] : 0; orm.data[i * 4 + 3] = 255; }
  // means: linear colour, roughness, ambient occlusion (the engine's detail mode divides by them, so the material's own colour stays the average)
  const mean = [0, 0, 0]; let r = 0, a = 0; for (let i = 0; i < S * S; i++) { for (let k = 0; k < 3; k++) mean[k] += lin(colour.data[i * 4 + k]); r += orm.data[i * 4 + 1]; a += orm.data[i * 4]; }
  const N = S * S;
  const entry = { name: m.name, source: m.source, page: m.page, authors: m.authors, licence: m.licence, tile: TILE[m.id] ?? [2, 2], tileSource: TILE[m.id] ? TILE_SOURCE(m.id) : 'assumed 2 m',
    mean: { colour: mean.map(v => +(v / N).toFixed(5)), roughness: +(r / N / 255).toFixed(4), ao: +(a / N / 255).toFixed(4) }, metal: !!metal, profile: PROFILE, key, maps: { colour: {}, normal: {}, orm: {} } };
  for (const res of RES) {
    if (res > S) continue;
    let n = await resize(normal, res);
    if (res !== S) { const d = n.data; for (let i = 0; i < res * res; i++) { let x = d[i * 4] / 127.5 - 1, y = d[i * 4 + 1] / 127.5 - 1, z = d[i * 4 + 2] / 127.5 - 1; const l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l; d[i * 4] = Math.round((x + 1) * 127.5); d[i * 4 + 1] = Math.round((y + 1) * 127.5); d[i * 4 + 2] = Math.round((z + 1) * 127.5); } }
    for (const [map, im] of [['colour', await resize(colour, res)], ['normal', n], ['orm', await resize(orm, res)]]) {
      const t = Date.now();
      const out = await encodeToKTX2(new Uint8Array(await png(im)), { ...OPTS[map], isYFlip: false, generateMipmap: true, needSupercompression: true, isKTX2File: true, enableDebug: false, imageDecoder: decoder });
      const h = sha(out).slice(0, 8), file = `${m.id}/${map}.${res}.${h}.ktx2`; fs.writeFileSync(path.join(OUT, file), out);
      entry.maps[map][res] = { file, bytes: out.byteLength };
      report.push({ material: m.id, map, res, kB: Math.round(out.byteLength / 1024), seconds: +((Date.now() - t) / 1000).toFixed(1) });
      console.log(`${m.id} ${map} ${res}: ${Math.round(out.byteLength / 1024)} kB (${((Date.now() - t) / 1000).toFixed(1)} s)`);
    }
  }
  fs.writeFileSync(entryPath(m.id), JSON.stringify(entry, null, 1)); console.log(`${m.id}: done in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
}
if (CHILD) process.exit(0);
// the manifest: every library material whose web files are all here
const manifest = { version: VERSION, about: 'ARSANN materials for the web (scripts/materials/encode.mjs, from ~/ARSANN/materials/library.json). Generated; do not edit.', generated: new Date().toISOString(), materials: {} };
for (const m of usable) { const e = oldEntry(m.id); if (e && Object.values(e.maps).every(r => Object.values(r).every(f => fs.existsSync(path.join(OUT, f.file))))) manifest.materials[m.id] = e; }
fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 1));
if (report.length) console.table(report);
console.log(`manifest: ${Object.keys(manifest.materials).length} materials (${Object.entries(manifest.materials).map(([k, e]) => `${k} ${e.profile}`).join(', ')})`);
const total = (res) => Object.values(manifest.materials).reduce((s, e) => s + Object.values(e.maps).reduce((t, r) => t + (r[res]?.bytes ?? 0), 0), 0);
for (const res of RES) console.log(`all materials at ${res}: ${(total(res) / 1048576).toFixed(1)} MB`);
