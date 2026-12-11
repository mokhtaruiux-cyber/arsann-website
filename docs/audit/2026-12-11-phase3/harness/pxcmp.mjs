// Golden-frame compare: differing pixels per PNG of dir A against the same name in dir B. usage: node pxcmp.mjs <dirA> <dirB>
import sharp from 'sharp'; import fs from 'node:fs';
const [A, B] = process.argv.slice(2); const out = [];
for (const f of fs.readdirSync(A).filter(f => f.endsWith('.png')).sort()) {
  const [x, y] = await Promise.all([A, B].map(d => sharp(`${d}/${f}`).removeAlpha().raw().toBuffer()));
  let n = 0, mx = 0; for (let i = 0; i < x.length; i += 3) { const d = Math.max(Math.abs(x[i] - y[i]), Math.abs(x[i + 1] - y[i + 1]), Math.abs(x[i + 2] - y[i + 2])); if (d) { n++; mx = Math.max(mx, d); } }
  out.push(`${f.slice(0, -4)} ${n}${n ? ` (max ${mx})` : ''}`);
}
console.log(A.split('/').pop(), 'vs', B.split('/').pop(), '|', out.join(' ; '));
