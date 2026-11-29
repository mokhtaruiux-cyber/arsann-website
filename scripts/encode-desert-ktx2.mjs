// E1 / ARS-031: KTX2 (Basis Universal) derivatives of the desert ground textures, from the EXPORTED website JPEGs only (no Blender).
// Usage: node scripts/encode-desert-ktx2.mjs                      -> the production set only (Color.rdo, NormalGL.rdo, Roughness.etc1s) + a size report
//        VARIANTS=uastc,rdo,etc1s node scripts/encode-desert-ktx2.mjs -> every listed variant of every texture, for ?deserttex= comparisons.
//        Comparison variants are local evaluation files: do not commit them (only the production set ships).
// Y is flipped at encode time because WebGL flips the JPEGs on upload (texture.flipY) but cannot flip compressed textures.
import { encodeToKTX2 } from 'ktx2-encoder'; import sharp from 'sharp'; import fs from 'node:fs'; import path from 'node:path';
const SRC = 'public/textures/scene03', OUT = 'public/textures/scene03/ktx2'; fs.mkdirSync(OUT, { recursive: true });
const imageDecoder = async buf => { const { data, info } = await sharp(buf).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); return { data: new Uint8Array(data), width: info.width, height: info.height }; };
const JOBS = [
  { name: 'Color', srgb: true, variants: { uastc: { isUASTC: true, uastcLDRQualityLevel: 2, isPerceptual: true }, rdo: { isUASTC: true, uastcLDRQualityLevel: 2, isPerceptual: true, enableRDO: true, rdoQualityLevel: 1 }, etc1s: { isUASTC: false, qualityLevel: 230, compressionLevel: 2, isPerceptual: true } } },
  { name: 'NormalGL', srgb: false, variants: { uastc: { isUASTC: true, uastcLDRQualityLevel: 2, isNormalMap: true, isPerceptual: false }, rdo: { isUASTC: true, uastcLDRQualityLevel: 2, isNormalMap: true, isPerceptual: false, enableRDO: true, rdoQualityLevel: 1 } } },
  { name: 'Roughness', srgb: false, variants: { uastc: { isUASTC: true, uastcLDRQualityLevel: 2, isPerceptual: false }, rdo: { isUASTC: true, uastcLDRQualityLevel: 2, isPerceptual: false, enableRDO: true, rdoQualityLevel: 1 }, etc1s: { isUASTC: false, qualityLevel: 230, compressionLevel: 2, isPerceptual: false } } },
];
const report = [];
const ONLY = process.env.VARIANTS?.split(',');
const PRODUCTION = { Color: 'rdo', NormalGL: 'rdo', Roughness: 'etc1s' };   // = DESERT_TEX_SETS.rdo in Scene03HorseCanvas.tsx (the default)
for (const j of JOBS) for (const [v, opt] of Object.entries(j.variants)) { if (ONLY ? !ONLY.includes(v) : PRODUCTION[j.name] !== v) continue;
  const src = path.join(SRC, `Ground097_2K-JPG_${j.name}.jpg`); const t = Date.now();
  const out = await encodeToKTX2(new Uint8Array(fs.readFileSync(src)), { ...opt, isYFlip: true, generateMipmap: true, needSupercompression: true, isKTX2File: true, isSetKTX2SRGBTransferFunc: j.srgb, enableDebug: false, imageDecoder });
  const dst = path.join(OUT, `Ground097_2K_${j.name}.${v}.ktx2`); fs.writeFileSync(dst, out);
  report.push({ texture: j.name, variant: v, jpgBytes: fs.statSync(src).size, ktx2Bytes: out.byteLength, seconds: (Date.now() - t) / 1000 });
}
console.table(report);
