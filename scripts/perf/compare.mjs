// Pixel comparison of two screenshot folders (same file names). node scripts/perf/compare.mjs <dirA> <dirB> [--diff outDir]
// Per image: mean absolute difference (0–255, all channels), % of pixels whose largest channel difference > 24, and the 99.9th percentile difference.
// Live WebGL frames are not bit-identical between runs (time-driven shimmer, cloud drift), so always compare against a same-build noise floor (A vs A').
import { chromium } from '@playwright/test';
import fs from 'node:fs'; import path from 'node:path';
const [a, b] = process.argv.slice(2); const di = process.argv.indexOf('--diff'); const diffDir = di > 0 ? process.argv[di + 1] : null; if (diffDir) fs.mkdirSync(diffDir, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true }); const page = await browser.newPage();
const rows = [];
for (const f of fs.readdirSync(a).filter(x => /\.(png|jpg)$/.test(x)).sort()) {
  if (!fs.existsSync(path.join(b, f))) continue;
  const da = 'data:image/png;base64,' + fs.readFileSync(path.join(a, f)).toString('base64'), db = 'data:image/png;base64,' + fs.readFileSync(path.join(b, f)).toString('base64');
  const r = await page.evaluate(async ([da, db, wantDiff]) => {
    const load = src => new Promise(res => { const i = new Image(); i.onload = () => res(i); i.src = src; }); const [A, B] = await Promise.all([load(da), load(db)]);
    if (A.width !== B.width || A.height !== B.height) return { error: `size ${A.width}x${A.height} vs ${B.width}x${B.height}` };
    const c = new OffscreenCanvas(A.width, A.height), x = c.getContext('2d'); x.drawImage(A, 0, 0); const pa = x.getImageData(0, 0, A.width, A.height).data; x.drawImage(B, 0, 0); const pb = x.getImageData(0, 0, A.width, A.height).data;
    let sum = 0, over = 0; const hist = new Uint32Array(256); const out = wantDiff ? new ImageData(A.width, A.height) : null;
    for (let i = 0; i < pa.length; i += 4) { const d0 = Math.abs(pa[i] - pb[i]), d1 = Math.abs(pa[i + 1] - pb[i + 1]), d2 = Math.abs(pa[i + 2] - pb[i + 2]); const m = Math.max(d0, d1, d2); sum += d0 + d1 + d2; hist[m]++; if (m > 24) over++; if (out) { const v = Math.min(255, m * 4); out.data[i] = v; out.data[i + 1] = v * 0.3; out.data[i + 2] = 0; out.data[i + 3] = 255; } }
    const n = pa.length / 4; let acc = 0, p999 = 0; for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc >= n * 0.999) { p999 = v; break; } }
    let diffUrl = null; if (out) { x.putImageData(out, 0, 0); const blob = await c.convertToBlob({ type: 'image/png' }); diffUrl = await new Promise(res => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.readAsDataURL(blob); }); }
    return { mad: +(sum / (n * 3)).toFixed(3), pctOver24: +(over / n * 100).toFixed(3), p999, diffUrl };
  }, [da, db, !!diffDir]);
  if (r.diffUrl) fs.writeFileSync(path.join(diffDir, f), Buffer.from(r.diffUrl.split(',')[1], 'base64')); delete r.diffUrl;
  rows.push({ f, ...r });
}
console.log(JSON.stringify(rows)); await browser.close();
