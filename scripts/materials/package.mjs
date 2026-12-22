// The library's web files (public/materials, made by encode.mjs from ~/ARSANN/materials) for the published site (owner, 2026-12-22:
// "Ship the textures"). They are generated and not in git, and the Pages workflow has no ~/ARSANN/materials, so, as the films (ARS-173),
// they ship as one versioned package, materials-<version>.tar on a GitHub Release, recorded in materials-web.json (committed): every
// file's SHA-256, the package's SHA-256, and the version (the first 12 hex digits of SHA-256 over the files' hashes).
//
//   node scripts/materials/package.mjs pack <outDir>      write <outDir>/materials-<version>.tar (+ .sha256) and materials-web.json
//   node scripts/materials/package.mjs verify             public/materials against materials-web.json (exit 1 on any difference)
//   node scripts/materials/package.mjs fetch --base <url template or folder>
//        the Pages workflow: the package for the recorded version ({version} in the template), checked against the recorded SHA-256
//        before it is opened and every file after; then written to public/materials. Missing or corrupt: exit 1 (the build stops)
//   node scripts/materials/package.mjs ci                 the same from this repository's Release, only on GitHub Actions (npm prebuild)
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const DIR = path.join(ROOT, 'public/materials'), RECORD = path.join(ROOT, 'materials-web.json');
const argv = process.argv.slice(2), opt = k => { const i = argv.indexOf('--' + k); return i < 0 ? null : argv.splice(i, 2)[1]; };
const base_ = opt('base'); const [cmd, outDir] = argv;
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const local = () => fs.readdirSync(DIR, { recursive: true }).map(String).filter(f => fs.statSync(path.join(DIR, f)).isFile() && !path.basename(f).startsWith('.')).sort()
  .map(f => ({ path: f.split(path.sep).join('/'), body: fs.readFileSync(path.join(DIR, f)) }));
const version = files => sha(files.map(f => `${f.sha256}  ${f.path}`).join('\n')).slice(0, 12);

if (cmd === 'pack') {
  if (!outDir) throw new Error('pack <outDir>');
  const files = local().map(f => ({ ...f, sha256: sha(f.body) })), v = version(files);
  const tar = ustar(files.map(f => ({ name: `materials/${f.path}`, body: f.body }))), name = `materials-${v}.tar`;
  fs.mkdirSync(outDir, { recursive: true }); fs.writeFileSync(path.join(outDir, name), tar); fs.writeFileSync(path.join(outDir, `${name}.sha256`), `${sha(tar)}  ${name}\n`);
  const rec = { about: 'The materials library\'s web files (public/materials) as shipped: scripts/materials/package.mjs. Generated; do not edit.',
    version: v, written: new Date().toISOString(), package: { name, bytes: tar.length, sha256: sha(tar) },
    files: files.map(f => ({ path: f.path, bytes: f.body.length, sha256: f.sha256 })) };
  fs.writeFileSync(RECORD, JSON.stringify(rec, null, 1) + '\n');
  console.log(`${name}: ${files.length} files, ${(tar.length / 1e6).toFixed(1)} MB, sha256 ${rec.package.sha256}`);
} else if (cmd === 'verify') {
  const rec = JSON.parse(fs.readFileSync(RECORD, 'utf8')), have = new Map(local().map(f => [f.path, sha(f.body)]));
  const bad = rec.files.filter(f => have.get(f.path) !== f.sha256).map(f => f.path), extra = [...have.keys()].filter(p => !rec.files.some(f => f.path === p));
  console.log(bad.length || extra.length ? `materials ${rec.version}: ${bad.length} missing or changed, ${extra.length} not recorded` : `materials ${rec.version}: ${rec.files.length} files match`);
  if (bad.length || extra.length) { console.log([...bad, ...extra].slice(0, 20).join('\n')); process.exit(1); }
} else if (cmd === 'fetch' || cmd === 'ci') {
  // ci: `npm run build`'s prebuild step. On GitHub Actions (the Pages workflow) the package comes from this repository's Release
  // materials-<version>; anywhere else nothing happens (a local build uses the encoder's files, MATERIALS=1 in scripts/perf/build.sh)
  if (cmd === 'ci' && process.env.GITHUB_ACTIONS !== 'true') { console.log('materials: not on GitHub Actions, nothing fetched'); process.exit(0); }
  const base = cmd === 'ci' ? `https://github.com/${process.env.GITHUB_REPOSITORY}/releases/download/materials-{version}` : base_;
  if (!base) throw new Error('fetch --base <url template or folder>');
  const rec = JSON.parse(fs.readFileSync(RECORD, 'utf8')), where = base.replaceAll('{version}', rec.version);
  const tar = /^https?:\/\//.test(where)
    ? Buffer.from(await (async () => { const r = await fetch(where.endsWith('.tar') ? where : `${where}/${rec.package.name}`); if (!r.ok) throw new Error(`${r.status} ${r.statusText} from ${r.url}`); return r.arrayBuffer(); })())
    : fs.readFileSync(where.endsWith('.tar') ? where : path.join(where, rec.package.name));
  if (sha(tar) !== rec.package.sha256) { console.error(`materials: package SHA-256 ${sha(tar).slice(0, 16)}… is not the recorded ${rec.package.sha256.slice(0, 16)}…`); process.exit(1); }
  const entries = new Map(unustar(tar).map(e => [e.name, e.body]));
  for (const f of rec.files) { const b = entries.get(`materials/${f.path}`); if (!b || sha(b) !== f.sha256) { console.error(`materials: ${f.path} missing or changed in the package`); process.exit(1); } }
  fs.rmSync(DIR, { recursive: true, force: true });
  for (const f of rec.files) { const p = path.join(DIR, f.path); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, entries.get(`materials/${f.path}`)); }
  console.log(`materials ${rec.version}: ${rec.files.length} files fetched and checked`);
} else { console.error('usage: package.mjs pack <outDir> | verify | fetch --base <url template or folder>'); process.exit(2); }

/** a plain POSIX ustar archive, the same bytes for the same files (as scripts/film/manifest.mjs): mode 0644, owner 0, time 0 */
function ustar(files) {
  const blocks = [];
  for (const f of files) {
    if (Buffer.byteLength(f.name) > 100) throw new Error(`${f.name}: name over 100 bytes`);
    const h = Buffer.alloc(512); h.write(f.name, 0); h.write('0000644\0', 100); h.write('0000000\0', 108); h.write('0000000\0', 116);
    h.write(f.body.length.toString(8).padStart(11, '0') + '\0', 124); h.write('00000000000\0', 136); h.write('        ', 148); h.write('0', 156);
    h.write('ustar\0', 257); h.write('00', 263);
    let sum = 0; for (const b of h) sum += b; h.write(sum.toString(8).padStart(6, '0') + '\0 ', 148);
    blocks.push(h, f.body, Buffer.alloc((512 - f.body.length % 512) % 512));
  }
  blocks.push(Buffer.alloc(1024)); return Buffer.concat(blocks);
}
function unustar(tar) {
  const out = []; let o = 0;
  while (o + 512 <= tar.length) {
    const h = tar.subarray(o, o + 512); if (h.every(b => b === 0)) break;
    const name = h.subarray(0, 100).toString().replace(/\0.*$/s, ''), size = parseInt(h.subarray(124, 136).toString().replace(/\0.*$/s, '').trim(), 8);
    if (!name || !(size >= 0) || name.includes('..') || name.startsWith('/')) throw new Error(`bad entry at ${o}`);
    out.push({ name, body: Buffer.from(tar.subarray(o + 512, o + 512 + size)) }); o += 512 + Math.ceil(size / 512) * 512;
  }
  return out;
}
