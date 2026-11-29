// Rendering-quality comparison sheets from deterministic golden frames (scripts/perf/golden.mjs, Studio build, time frozen).
// node scripts/perf/quality-sheet.mjs <qualityDir> <outDir>
//   <qualityDir>/golden_Q_<variant>/<desk|phone>/<frame>.png  — Q_prod is the reference.
// Output per view: earth_<view>.png and desert_<view>.png (crops at 1:1 device pixels, production first), plus metrics.json / metrics.md:
// per crop and variant vs production: mean absolute difference (0–255, RGB), % of pixels whose largest channel difference > 24, p99.9, and an
// edge-energy ratio (mean |Laplacian| of luma, variant / production): < 1 = softer or less aliased, > 1 = sharper or more aliased.
import sharp from 'sharp'; import fs from 'node:fs'; import path from 'node:path';
const [Q, OUT] = process.argv.slice(2); fs.mkdirSync(OUT, { recursive: true });
const EARTH = ['Q_prod', 'Q_aa0', 'Q_dpr15', 'Q_msaa2', 'Q_combo', 'Q_aa0_dpr175'];
const DESERT = ['Q_prod', 'Q_desertaa0', 'Q_desertdpr1', 'Q_desertdpr15'];
const LABEL = { Q_prod: 'production', Q_aa0: 'canvas AA off', Q_dpr15: 'DPR cap 1.5', Q_msaa2: 'MSAA ×2', Q_combo: 'AA off + DPR 1.5 + MSAA ×2', Q_aa0_dpr175: 'AA off + DPR 1.75',
  Q_desertaa0: 'desert AA off', Q_desertdpr1: 'desert DPR 1', Q_desertdpr15: 'desert DPR 1.5' };
// crop regions in device pixels (desk = 1728×1117 @2 → 3456×2234; phone = 390×844 @3 → 1170×2532)
const CROPS = {
  desk: { earth: [['Earth limb + atmosphere', 'earth-start', [1800, 700, 640, 420]], ['City labels + arcs', 'earth-network', [1900, 1000, 640, 420]], ['Cloud edges', 'earth-clouds', [700, 200, 640, 420]], ['Arcs through clouds', 'earth-clouds', [2100, 700, 640, 420]]],
    desert: [['Man + horse', 'horse-wide', [1750, 750, 640, 420]], ['Horse eye + halter', 'horse-face', [2300, 650, 640, 420]], ['Golden rope + hand', 'rein-close', [2350, 950, 640, 420]], ['Ground (landing)', 'dive-landing', [1400, 1500, 640, 420]]] },
  phone: { earth: [['Earth limb + atmosphere', 'earth-start', [180, 900, 480, 360]], ['City labels + arcs', 'earth-network', [520, 1080, 480, 360]], ['Cloud edges', 'earth-clouds', [400, 900, 480, 360]], ['Arcs through clouds', 'earth-clouds', [560, 1150, 480, 360]]],
    desert: [['Man + horse', 'horse-wide', [330, 1000, 480, 360]], ['Horse eye + halter', 'horse-face', [640, 1000, 480, 360]], ['Golden rope + hand', 'rein-close', [650, 1150, 480, 360]], ['Ground (landing)', 'dive-landing', [300, 1500, 480, 360]]] },
};
const raw = async (file, [l, t, w, h]) => (await sharp(file).extract({ left: l, top: t, width: w, height: h }).removeAlpha().raw().toBuffer());
const edge = (b, w, h) => { const Y = new Float32Array(w * h); for (let i = 0; i < w * h; i++) Y[i] = .2126 * b[i * 3] + .7152 * b[i * 3 + 1] + .0722 * b[i * 3 + 2]; let s = 0;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; s += Math.abs(4 * Y[i] - Y[i - 1] - Y[i + 1] - Y[i - w] - Y[i + w]); } return s / ((w - 2) * (h - 2)); };
const metrics = []; const PAD = 30, GAP = 6;
for (const view of ['desk', 'phone']) for (const group of ['earth', 'desert']) {
  const variants = (group === 'earth' ? EARTH : DESERT).filter(v => fs.existsSync(path.join(Q, `golden_${v}`, view)));
  const rows = CROPS[view][group]; const [, , cw, ch] = rows[0][2]; const comp = [];
  for (let r = 0; r < rows.length; r++) { const [name, frame, box] = rows[r]; const ref = await raw(path.join(Q, 'golden_Q_prod', view, frame + '.png'), box); const refEdge = edge(ref, box[2], box[3]);
    for (let c = 0; c < variants.length; c++) { const v = variants[c]; const file = path.join(Q, `golden_${v}`, view, frame + '.png'); if (!fs.existsSync(file)) continue;
      const img = await raw(file, box); let sum = 0, over = 0; const hist = new Uint32Array(256);
      for (let i = 0; i < img.length; i += 3) { const d0 = Math.abs(img[i] - ref[i]), d1 = Math.abs(img[i + 1] - ref[i + 1]), d2 = Math.abs(img[i + 2] - ref[i + 2]); sum += d0 + d1 + d2; const m = Math.max(d0, d1, d2); if (m > 24) over++; hist[m]++; }
      const n = img.length / 3; let acc = 0, p999 = 0; for (let k = 0; k < 256; k++) { acc += hist[k]; if (acc >= n * .999) { p999 = k; break; } }
      if (v !== 'Q_prod') metrics.push({ view, group, crop: name, frame, variant: LABEL[v], mad: +(sum / img.length).toFixed(2), pctOver24: +(over / n * 100).toFixed(2), p999, edgeRatio: +(edge(img, box[2], box[3]) / refEdge).toFixed(3) });
      comp.push({ input: await sharp(img, { raw: { width: box[2], height: box[3], channels: 3 } }).png().toBuffer(), left: c * (cw + GAP), top: PAD + r * (ch + PAD) + PAD });
      comp.push({ input: Buffer.from(`<svg width="${cw}" height="${PAD}"><text x="2" y="21" font-size="17" font-family="Helvetica" fill="#ddd">${name} · ${LABEL[v]}</text></svg>`), left: c * (cw + GAP), top: PAD + r * (ch + PAD) }); }
  }
  comp.push({ input: Buffer.from(`<svg width="1600" height="${PAD}"><text x="2" y="22" font-size="19" font-family="Helvetica" fill="#fff">ARSANN quality comparison — ${group} — ${view} (crops at 1:1 device pixels; production first; time frozen, same frame)</text></svg>`), left: 0, top: 0 });
  const W = variants.length * (cw + GAP), H = PAD + rows.length * (ch + PAD) + PAD;
  await sharp({ create: { width: W, height: H, channels: 3, background: '#141414' } }).composite(comp).png().toFile(path.join(OUT, `${group}_${view}.png`));
}
fs.writeFileSync(path.join(OUT, 'metrics.json'), JSON.stringify(metrics, null, 1));
const md = ['| view | crop | variant | MAD | % px > 24 | p99.9 | edge energy vs production |', '|---|---|---|---|---|---|---|', ...metrics.map(m => `| ${m.view} | ${m.crop} | ${m.variant} | ${m.mad} | ${m.pctOver24} | ${m.p999} | ${m.edgeRatio} |`)].join('\n');
fs.writeFileSync(path.join(OUT, 'metrics.md'), md + '\n'); console.log(md);
