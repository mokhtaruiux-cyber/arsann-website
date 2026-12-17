// ARS-172 (master plan §47.3): the film asset pipeline's record of what each shipped film is, where it came from and whether it is still
// current. Films are generated files (public/film is gitignored); their manifests (films/manifests/<film>.json) and the page's version map
// (src/lib/film/versions.json) are committed, so any copy of a film can be checked against them, rebuilt from the recorded commands, or
// rolled back to an earlier version.
//
//   node scripts/film/manifest.mjs write <film> [--note "…"] [--recorded-at <commit>]
//        hash the shipped variants (films/catalog.json "ship") and the film's own files, and the sources it was recorded from; write the
//        manifest (version = the first 12 hex digits of SHA-256 over the shipped files' hashes) and the page's version map
//   node scripts/film/manifest.mjs verify [<film>…] [--strict]
//        check public/film against the manifests (a missing or changed file: exit 1) and the sources against the recorded fingerprint
//        (changed sources: "stale", a warning; exit 3 with --strict)
//   node scripts/film/manifest.mjs accept <film> --note "…"
//        the sources changed without changing the film's pictures (say how that was checked): take today's fingerprint, keep the version
//   node scripts/film/manifest.mjs stage <outDir>
//        after a static build: replace <outDir>/film with the shipped files only, each checked against its manifest (the comparison
//        variants, about 110 MB, never reach a preview or a deployment)
//   node scripts/film/manifest.mjs stage <outDir> --require
//        ARS-173: a build made to show films (scripts/perf/build.sh FILMS=1): any catalogued film missing or not matching its manifest
//        stops the build (exit 1) instead of being left out
//   node scripts/film/manifest.mjs pack <outDir> [<film>…]
//        ARS-173 (master plan §47.7): one versioned package per film, film-<id>-<version>.tar (the shipped files exactly as staged, in a
//        fixed order with fixed metadata, so the same files always give the same bytes), and its SHA-256 recorded in the manifest
//   node scripts/film/manifest.mjs fetch --base <url or folder> [--dest public/film] [<film>…]
//        ARS-173: build-time retrieval: each film's package for the version its manifest names, from <base>/film-<id>-<version>.tar
//        (or a template with {id} and {version}, e.g. a GitHub Release per film), checked against the manifest's package SHA-256 before
//        it is opened and every file against its own SHA-256 after; a missing or corrupt package: exit 1, nothing written for that film
//   node scripts/film/manifest.mjs report
//        what public/film holds that no manifest ships (comparison runs), with sizes: candidates to remove (nothing is deleted here)
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import { execFileSync } from 'node:child_process';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const CATALOG = JSON.parse(fs.readFileSync(path.join(ROOT, 'films/catalog.json'), 'utf8')).films;
const MANIFESTS = path.join(ROOT, 'films/manifests'), VERSIONS = path.join(ROOT, 'src/lib/film/versions.json');
const argv = process.argv.slice(2), opt = k => { const i = argv.indexOf('--' + k); return i < 0 ? null : argv.splice(i, 2)[1]; }, flag = k => { const i = argv.indexOf('--' + k); if (i < 0) return false; argv.splice(i, 1); return true; };
const note = opt('note'), recordedAt = opt('recorded-at'), strict = flag('strict'), require_ = flag('require'), base = opt('base'), dest = opt('dest');
const [cmd, ...rest] = argv;
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const git = (...a) => { try { return execFileSync('git', a, { cwd: ROOT }).toString().trim(); } catch { return null; } };
const filesUnder = p => { const abs = path.join(ROOT, p); if (!fs.existsSync(abs)) return []; if (fs.statSync(abs).isFile()) return [p];
  return fs.readdirSync(abs, { recursive: true }).map(f => path.join(p, f)).filter(f => fs.statSync(path.join(ROOT, f)).isFile() && !path.basename(f).startsWith('.')).sort(); };

/** the film's shipped files, as they are deployed: variants.json cut to the shipped variants (written by stage), the rest as they are */
function shipped(id) {
  const c = CATALOG[id]; if (!c) throw new Error(`no film "${id}" in films/catalog.json`);
  const dir = path.join(ROOT, c.dir), out = [];
  const all = JSON.parse(fs.readFileSync(path.join(dir, 'variants.json'), 'utf8'));
  const variants = Object.fromEntries(c.ship.map(v => { if (!all[v]) throw new Error(`${id}: variant ${v} is not in ${c.dir}/variants.json`); return [v, all[v]]; }));
  out.push({ path: 'variants.json', body: Buffer.from(JSON.stringify(variants, null, 1)) });
  out.push({ path: 'meta.json', abs: path.join(dir, 'meta.json') });
  for (const v of c.ship) for (const f of fs.readdirSync(path.join(dir, v)).filter(f => !f.startsWith('.')).sort()) out.push({ path: `${v}/${f}`, abs: path.join(dir, v, f) });
  return { files: out.map(f => { const body = f.body ?? fs.readFileSync(f.abs); return { ...f, body, bytes: body.length, sha256: sha(body) }; }), variants };
}
function sources(id) {
  const out = {};
  for (const kind of ['assets', 'code']) for (const p of CATALOG[id].sources[kind]) for (const f of filesUnder(p)) out[f] = sha(fs.readFileSync(path.join(ROOT, f)));
  return out;
}
const fingerprint = src => sha(Object.entries(src).map(([f, h]) => `${h}  ${f}`).join('\n')).slice(0, 16);
const readManifest = id => { const f = path.join(MANIFESTS, `${id}.json`); return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null; };
const writeVersions = () => { const v = {}; for (const id of Object.keys(CATALOG)) { const m = readManifest(id); if (m) v[id] = m.version; } fs.writeFileSync(VERSIONS, JSON.stringify(v, null, 1) + '\n'); };

if (cmd === 'write') {
  const [id] = rest; const prev = readManifest(id);
  const { files, variants } = shipped(id), src = sources(id);
  const version = sha(files.map(f => `${f.sha256}  ${f.path}`).join('\n')).slice(0, 12);
  let film = {}; try { film = JSON.parse(fs.readFileSync(path.join(ROOT, CATALOG[id].dir, 'meta.json'), 'utf8')); } catch { /* no meta */ }
  const recording = (() => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, CATALOG[id].dir, 'recording.json'), 'utf8')); } catch { return null; } })();
  const head = git('rev-parse', 'HEAD'), dirty = !!git('status', '--porcelain', '--', ...Object.keys(src));
  const m = {
    film: id, title: CATALOG[id].title, version, written: new Date().toISOString(),
    frames: film.frames ?? null, timeline: film.film ? { kind: film.film.kind, pace: film.film.pace, screens: film.film.screens } : { from: film.from, to: film.to, fps: film.fps },
    variants: Object.fromEntries(Object.entries(variants).map(([v, e]) => [v, { codec: e.codec, size: e.size, keyint: e.keyint, bytes: e.bytes, chunks: e.chunks, psnr: e.psnr, ssim: e.ssim }])),
    reproduce: { record: CATALOG[id].record, encode: CATALOG[id].encode, recording: recording ?? (prev?.reproduce?.recording ?? null), recordedAt: recordedAt ?? prev?.reproduce?.recordedAt ?? null },
    sources: { fingerprint: fingerprint(src), takenAt: head, dirty, files: src },
    files: files.map(f => ({ path: f.path, bytes: f.bytes, sha256: f.sha256 })),
    bytes: files.reduce((a, f) => a + f.bytes, 0),
    history: [...(prev?.history ?? []).filter(h => h.version !== version || h.note !== (note ?? 'written')), { version, at: new Date().toISOString(), sources: fingerprint(src), note: note ?? 'written' }],
  };
  fs.mkdirSync(MANIFESTS, { recursive: true }); fs.writeFileSync(path.join(MANIFESTS, `${id}.json`), JSON.stringify(m, null, 1) + '\n'); writeVersions();
  console.log(`${id}: version ${version}, ${files.length} files, ${(m.bytes / 1e6).toFixed(2)} MB shipped (${Object.keys(variants).join(', ')}), sources ${m.sources.fingerprint} (${Object.keys(src).length} files)`);
} else if (cmd === 'verify') {
  let bad = 0, stale = 0;
  for (const id of rest.length ? rest : Object.keys(CATALOG)) {
    const m = readManifest(id); if (!m) { console.log(`${id}: NO MANIFEST`); bad++; continue; }
    let local; try { local = shipped(id).files; } catch (e) { console.log(`${id}: MISSING locally (${e.message}): a deployment must supply version ${m.version}`); bad++; continue; }
    const have = new Map(local.map(f => [f.path, f.sha256]));
    const wrong = m.files.filter(f => have.get(f.path) !== f.sha256).map(f => f.path), extra = local.filter(f => !m.files.some(x => x.path === f.path)).map(f => f.path);
    if (wrong.length || extra.length) { console.log(`${id}: FILES DIFFER from version ${m.version}: ${[...wrong.map(f => 'changed or missing ' + f), ...extra.map(f => 'not in manifest ' + f)].slice(0, 8).join('; ')}`); bad++; }
    else console.log(`${id}: files OK (version ${m.version}, ${m.files.length} files)`);
    const src = sources(id), was = m.sources.files;
    const changed = [...new Set([...Object.keys(src), ...Object.keys(was)])].filter(f => src[f] !== was[f]);
    if (changed.length) { stale++; console.log(`${id}: STALE: ${changed.length} source file(s) changed since the fingerprint (${m.sources.fingerprint}): ${changed.slice(0, 10).join(', ')}${changed.length > 10 ? ' …' : ''}`); }
    else console.log(`${id}: sources unchanged (${m.sources.fingerprint})`);
  }
  process.exit(bad ? 1 : stale && strict ? 3 : 0);
} else if (cmd === 'accept') {
  const [id] = rest; const m = readManifest(id); if (!m || !note) { console.error('accept <film> --note "how the pictures were checked"'); process.exit(1); }
  const src = sources(id); m.sources = { fingerprint: fingerprint(src), takenAt: git('rev-parse', 'HEAD'), dirty: !!git('status', '--porcelain', '--', ...Object.keys(src)), files: src };
  m.history.push({ version: m.version, at: new Date().toISOString(), sources: m.sources.fingerprint, note: `accepted: ${note}` });
  fs.writeFileSync(path.join(MANIFESTS, `${id}.json`), JSON.stringify(m, null, 1) + '\n'); console.log(`${id}: sources ${m.sources.fingerprint} accepted for version ${m.version}`);
} else if (cmd === 'stage') {
  const [outDir] = rest; if (!outDir) { console.error('stage <outDir>'); process.exit(1); }
  const film = path.join(outDir, 'film'); fs.rmSync(film, { recursive: true, force: true });
  let n = 0, bytes = 0;
  for (const id of Object.keys(CATALOG)) {
    const m = readManifest(id); if (!m) { console.log(`${id}: no manifest, not staged`); continue; }
    let local; try { local = shipped(id).files; } catch (e) { if (require_) throw new Error(`${id}: required (--require) but not present in ${CATALOG[id].dir}: ${e.message}`); console.log(`${id}: not present locally, not staged (the page then keeps the live scene)`); continue; }
    const byPath = new Map(local.map(f => [f.path, f]));
    for (const f of m.files) { const l = byPath.get(f.path); if (!l || l.sha256 !== f.sha256) throw new Error(`${id}/${f.path}: does not match version ${m.version}; run verify`); }
    for (const f of m.files) { const to = path.join(film, path.basename(CATALOG[id].dir), f.path); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.writeFileSync(to, byPath.get(f.path).body); n++; bytes += f.bytes; }
  }
  console.log(`staged ${n} film files, ${(bytes / 1e6).toFixed(2)} MB, into ${film}`);
} else if (cmd === 'pack') {
  const [outDir, ...ids] = rest; if (!outDir) { console.error('pack <outDir> [film…]'); process.exit(1); }
  fs.mkdirSync(outDir, { recursive: true });
  for (const id of ids.length ? ids : Object.keys(CATALOG)) {
    const m = readManifest(id); if (!m) { console.log(`${id}: no manifest, not packed`); continue; }
    const local = new Map(shipped(id).files.map(f => [f.path, f]));
    for (const f of m.files) { const l = local.get(f.path); if (!l || l.sha256 !== f.sha256) throw new Error(`${id}/${f.path}: does not match version ${m.version}; run verify`); }
    const tar = ustar(m.files.map(f => ({ name: `${id}/${f.path}`, body: local.get(f.path).body })));
    const name = `film-${id}-${m.version}.tar`; fs.writeFileSync(path.join(outDir, name), tar);
    m.package = { name, bytes: tar.length, sha256: sha(tar) }; fs.writeFileSync(path.join(outDir, `${name}.sha256`), `${m.package.sha256}  ${name}\n`);
    fs.writeFileSync(path.join(MANIFESTS, `${id}.json`), JSON.stringify(m, null, 1) + '\n');
    console.log(`${name}: ${(tar.length / 1e6).toFixed(2)} MB, sha256 ${m.package.sha256}`);
  }
} else if (cmd === 'fetch') {
  if (!base) { console.error('fetch --base <url or folder> [--dest public/film] [film…]'); process.exit(1); }
  const to = path.resolve(ROOT, dest ?? 'public/film'); let failed = 0;
  for (const id of rest.length ? rest : Object.keys(CATALOG)) {
    const m = readManifest(id); if (!m) { console.log(`${id}: no manifest, nothing to fetch`); continue; }
    try {
      if (!m.package) throw new Error('the manifest names no package (run pack)');
      const where = base.includes('{') ? base.replaceAll('{id}', id).replaceAll('{version}', m.version) : `${base.replace(/\/+$/, '')}/${m.package.name}`;
      const url = /^[a-z]+:\/\//.test(where) && !where.startsWith('file://') ? where : null;
      const tar = url ? Buffer.from(await (async () => { const r = await fetch(url.endsWith('.tar') ? url : `${url}/${m.package.name}`); if (!r.ok) throw new Error(`${r.status} ${r.statusText} from ${r.url}`); return r.arrayBuffer(); })())
        : fs.readFileSync(path.resolve(where.replace(/^file:\/\//, '')).endsWith('.tar') ? path.resolve(where.replace(/^file:\/\//, '')) : path.join(path.resolve(where.replace(/^file:\/\//, '')), m.package.name));
      if (sha(tar) !== m.package.sha256) throw new Error(`package SHA-256 ${sha(tar).slice(0, 16)}… is not the manifest's ${m.package.sha256.slice(0, 16)}…`);
      const entries = unustar(tar), want = new Map(m.files.map(f => [`${id}/${f.path}`, f]));
      if (entries.length !== want.size) throw new Error(`package holds ${entries.length} files, the manifest ${want.size}`);
      for (const e of entries) { const f = want.get(e.name); if (!f || sha(e.body) !== f.sha256) throw new Error(`${e.name}: not the manifest's file`); }
      const dir = path.join(to, path.basename(CATALOG[id].dir));
      for (const e of entries) { const f = path.join(dir, e.name.slice(id.length + 1)); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, e.body); }
      console.log(`${id}: version ${m.version}, ${entries.length} files checked into ${path.relative(ROOT, dir)}`);
    } catch (e) { failed++; console.error(`${id}: NOT fetched: ${e.message}`); }
  }
  if (failed) process.exit(1);
} else if (cmd === 'report') {
  const shippedDirs = new Set(Object.values(CATALOG).flatMap(c => c.ship.map(v => path.join(c.dir, v))));
  for (const c of Object.values(CATALOG)) for (const v of fs.readdirSync(path.join(ROOT, c.dir)).filter(v => fs.statSync(path.join(ROOT, c.dir, v)).isDirectory())) {
    const p = path.join(c.dir, v); const size = filesUnder(p).reduce((a, f) => a + fs.statSync(path.join(ROOT, f)).size, 0);
    console.log(`${shippedDirs.has(p) ? 'shipped   ' : 'comparison'} ${(size / 1e6).toFixed(1).padStart(6)} MB  ${p}`);
  }
} else { console.error('usage: manifest.mjs write|verify|accept|stage|report …'); process.exit(1); }

/** ARS-173: a plain POSIX ustar archive, the same bytes for the same files: names in the given order, mode 0644, owner 0, time 0 */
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
