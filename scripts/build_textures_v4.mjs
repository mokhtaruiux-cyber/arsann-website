// Web tiers for the approved Scene 01 v4 Earth. Reads the NASA sources next to the Blender file (never the .blend). Run: node scripts/build_textures_v4.mjs
import sharp from 'sharp'; import fs from 'node:fs';
const S = '../scenes/scene-01-the-origin/textures', T = 'public/textures/scene01/v4';
fs.mkdirSync(T, { recursive: true });
const open = f => sharp(`${S}/${f}`, { limitInputPixels: false });
const out = async (img, name, q) => { await img.webp({ quality: q, effort: 5 }).toFile(`${T}/${name}.webp`); console.log(name, fs.statSync(`${T}/${name}.webp`).size); };
for (const w of [2048, 4096]) await out(open('bmng_topobathy_apr2004_5400x2700.jpg').resize(w, w / 2), `day_global_${w}`, 88);
for (const [w, h] of [[2048, 1536], [3584, 2688]]) await out(open('region_ksa_gulf.jpg').resize(w, h), `day_region_${w}`, 86);
for (const w of [1024, 2048, 4096]) await out(open('clouds_gibs_8192x4096.jpg').resize(w, w / 2).grayscale(), `clouds_${w}`, 74);
// cumulus sprites -> one 3x2 atlas. Clear pixels get a cloud colour so mipmaps do not draw dark rims.
const tile = 512, parts = [];
for (let k = 0; k < 6; k++) parts.push({ input: await sharp(`${S}/cloud_sprites/puff_${k}.png`).resize(tile, tile).png().toBuffer(), left: (k % 3) * tile, top: Math.floor(k / 3) * tile });
const { data, info } = await sharp({ create: { width: tile * 3, height: tile * 2, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite(parts).raw().toBuffer({ resolveWithObject: true });
for (let i = 0; i < data.length; i += 4) if (data[i + 3] < 6) { data[i] = 214; data[i + 1] = 220; data[i + 2] = 230; }
await sharp(data, { raw: info }).webp({ quality: 86, alphaQuality: 90, effort: 5, exact: true }).toFile(`${T}/puffs.webp`); console.log('puffs', fs.statSync(`${T}/puffs.webp`).size);
