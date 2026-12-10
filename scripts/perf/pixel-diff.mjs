// ARS-120: compare two folders of screenshots with the same file names (e.g. phase0-desktop.mjs visual runs with and without a Phase 1 switch).
// node scripts/perf/pixel-diff.mjs <dirA> <dirB>   -> per image: identical, or how many pixels differ and by how much (max channel step of 255)
import sharp from 'sharp';
import fs from 'node:fs'; import path from 'node:path';
const [a, b] = process.argv.slice(2);
const names = fs.readdirSync(a).filter(f => f.endsWith('.png') && fs.existsSync(path.join(b, f))).sort();
let same = 0; const rows = [];
for (const n of names) {
  const [x, y] = await Promise.all([a, b].map(d => sharp(path.join(d, n)).ensureAlpha().raw().toBuffer({ resolveWithObject: true })));
  if (x.info.width !== y.info.width || x.info.height !== y.info.height) { rows.push(`${n}: size differs`); continue; }
  let diff = 0, max = 0; const px = x.info.width * x.info.height;
  for (let i = 0; i < x.data.length; i += 4) { const d = Math.max(Math.abs(x.data[i] - y.data[i]), Math.abs(x.data[i + 1] - y.data[i + 1]), Math.abs(x.data[i + 2] - y.data[i + 2])); if (d) { diff++; if (d > max) max = d; } }
  if (!diff) same++; rows.push(`${n}: ${diff ? `${diff} of ${px} pixels differ (${(diff / px * 100).toFixed(3)} %), largest step ${max}/255` : 'identical'}`);
}
console.log(rows.join('\n')); console.log(`${same} of ${names.length} identical`);
