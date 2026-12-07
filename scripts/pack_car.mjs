// Repacks the car export so that it downloads smaller (same triangles, same values) and arrives in three stages.
//   node scripts/pack_car.mjs [raw] [scene]   reads export/<raw>/{car.json,geo.bin,inst.bin}.gz (default car_raw), writes public/models/<scene>/ (default scene04)
// manifest.json lists every file of the scene with a version, which the browser store uses to tell old copies from new.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const [raw = 'car_raw', scene = 'scene04'] = process.argv.slice(2);
const dir = path.join(root, 'export', raw);
const out = path.join(root, 'public', 'models', scene);
fs.mkdirSync(out, { recursive: true });
const read = n => { const b = zlib.gunzipSync(fs.readFileSync(path.join(dir, n))); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
const data = JSON.parse(Buffer.from(read('car.json.gz')).toString());
const bin = read('geo.bin.gz'), inst = read('inst.bin.gz');

// ---- which stage: 1 = the drive (city, road, our car, driver), 2 = parked cars and garage, 3 = fine detail
const DETAIL = /grass blade|T leaf|T window|T roof|T water tank|Cycad|leaflet/i;
const PARKED = /aluminium|black finished iron|chrome|g100m6|alcantara|^body|^black|^Sedan |FC \| garage/i;   // ^Sedan: the sedans' own paints and tinted glass (ARS-105)
const stageOfItem = it => {
  const name = data.materials[data.geoms[it.g].mat].name;
  if (it.group !== 'static') return 1;
  return DETAIL.test(name) ? 3 : PARKED.test(name) ? 2 : 1;
};
const stage = new Array(data.geoms.length).fill(3);
for (const it of data.instances) stage[it.g] = Math.min(stage[it.g], stageOfItem(it));

const planes = (values, bytes) => {               // all first bytes, then all second bytes … which compresses far better
  const b = Buffer.alloc(values.length * bytes);
  for (let k = 0; k < bytes; k++) for (let i = 0; i < values.length; i++) b[k * values.length + i] = (values[i] >>> (8 * k)) & 255;
  return b;
};

const geoms = [], chunks = [[], [], []];
data.geoms.forEach((g, id) => {
  const pos = new Int16Array(bin, g.p, g.nv * 3), nor = new Int8Array(bin, g.n, g.nv * 3);
  const uv = g.t === undefined ? null : new Uint32Array(bin, g.t, g.nv * 2);
  const index = g.w ? new Uint32Array(bin, g.i, g.ni) : new Uint16Array(bin, g.i, g.ni);
  // number the vertices in the order the triangles first use them
  const to = new Int32Array(g.nv).fill(-1), from = new Uint32Array(g.nv);
  let next = 0;
  const codes = new Uint32Array(g.ni);
  for (let i = 0; i < g.ni; i++) {
    const v = index[i];
    if (to[v] < 0) { to[v] = next; from[next] = v; codes[i] = 0; next++; }
    else codes[i] = next - to[v];
  }
  for (let v = 0; v < g.nv; v++) if (to[v] < 0) from[next++] = v;
  const p = new Uint16Array(g.nv * 3), n = Buffer.alloc(g.nv * 3);
  for (let c = 0; c < 3; c++) {
    let lastP = 0, lastN = 0;
    for (let i = 0; i < g.nv; i++) {
      const v = from[i] * 3 + c, d = ((pos[v] - lastP) << 16) >> 16;
      p[c * g.nv + i] = ((d << 1) ^ (d >> 15)) & 0xffff; lastP = pos[v];
      n[c * g.nv + i] = (nor[v] - lastN) & 255; lastN = nor[v];
    }
  }
  const parts = [planes(p, 2), n, planes(codes, g.nv > 65535 ? 4 : 2)];
  if (uv) {
    const t = new Uint32Array(g.nv * 2);
    for (let i = 0; i < g.nv; i++) { t[i] = uv[from[i] * 2]; t[g.nv + i] = uv[from[i] * 2 + 1]; }
    parts.push(planes(t, 4));
  }
  chunks[stage[id] - 1].push(...parts);
  geoms.push({ s: stage[id], nv: g.nv, ni: g.ni, mat: g.mat, c: g.c, h: g.h, t: uv ? 1 : 0 });
});

// instance placements, in the stage of their geometry
data.instances.forEach(it => {
  const rows = new Uint32Array(inst, it.o, it.n * 12), col = new Uint32Array(it.n * 12);
  for (let k = 0; k < it.n; k++) for (let c = 0; c < 12; c++) col[c * it.n + k] = rows[k * 12 + c];
  chunks[stage[it.g] - 1].push(planes(col, 4));
});

const sizes = [];
const write = (name, buf) => { const z = zlib.gzipSync(buf, { level: 9 }); fs.writeFileSync(path.join(out, name), z); sizes.push([name, z.length]); return z.length; };
const doc = { ...data, geoms, instances: data.instances.map(({ g, group, tog, n }) => ({ g, group, tog, n })) };
const bytes = [write('scene.json.gz', Buffer.from(JSON.stringify(doc)))];
chunks.forEach((c, i) => bytes.push(write(`s${i + 1}.bin.gz`, Buffer.concat(c))));
// textures of the export, then the list of everything in the folder
fs.cpSync(path.join(dir, 'tex'), path.join(out, 'tex'), { recursive: true });
const all = fs.readdirSync(out, { recursive: true }).map(String).filter(n => n !== 'manifest.json' && fs.statSync(path.join(out, n)).isFile()).sort();
const hash = crypto.createHash('sha1');
for (const n of all) hash.update(n).update(fs.readFileSync(path.join(out, n)));
fs.writeFileSync(path.join(out, 'manifest.json'), JSON.stringify({ version: hash.digest('hex').slice(0, 10), files: Object.fromEntries(all.map(n => [n, fs.statSync(path.join(out, n)).size])) }));
const was = ['car.json.gz', 'geo.bin.gz', 'inst.bin.gz'].reduce((s, n) => s + fs.statSync(path.join(dir, n)).size, 0);
console.log(sizes.map(([n, s]) => `${n} ${(s / 1e6).toFixed(2)} MB`).join('\n'));
console.log(`total ${(bytes.reduce((a, b) => a + b, 0) / 1e6).toFixed(2)} MB (was ${(was / 1e6).toFixed(2)} MB)`);
