#!/usr/bin/env node
// Asset integrity manifest for ~/ARSANN (read-only: this script never writes to any asset).
//
//   node scripts/integrity/asset-manifest.mjs create <out.tsv>
//   node scripts/integrity/asset-manifest.mjs verify <baseline.tsv> [--label "<milestone>"] [--log <log.md>]
//
// Every run hashes every file in scope again (no reuse of sizes or timestamps).
// Scope (paths relative to ~/ARSANN; generated folders skipped: node_modules, .git, .next*, out,
// perf-results, test-results, playwright-report, and website/public/film, whose films have their own manifests (ARS-172)):
//   blender  any *.blend / *.blend1… file, anywhere (including _backups and legacy copies)
//   model3d  *.glb *.gltf *.bin *.ktx2 *.drc *.fbx *.obj *.usdz, anywhere
//   public   every file under website/public/ and website/export/ (the shipped runtime assets)
//   media    textures, images, video and audio elsewhere (*.png *.jpg *.jpeg *.webp *.avif *.exr *.hdr
//            *.tga *.tif *.tiff *.mp4 *.webm *.mov *.mp3 *.ogg *.wav)
// Columns: group, sha256, size (bytes), mtime (UTC ISO), path.
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { opendir, stat, readFile, writeFile, appendFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const SKIP_DIRS = new Set(['node_modules', '.git', 'out', 'perf-results', 'test-results', 'playwright-report']);
const BLEND = /\.blend\d*$/i;
const MODEL = new Set(['.glb', '.gltf', '.bin', '.ktx2', '.drc', '.fbx', '.obj', '.usdz']);
const MEDIA = new Set(['.png', '.jpg', '.jpeg', '.webp', '.avif', '.exr', '.hdr', '.tga', '.tif', '.tiff', '.mp4', '.webm', '.mov', '.mp3', '.ogg', '.wav']);
const PUBLIC_PREFIXES = ['website/public/', 'website/export/'];

function groupOf(rel) {
  const base = path.basename(rel);
  if (base === '.DS_Store') return null;
  if (BLEND.test(base)) return 'blender';
  const ext = path.extname(base).toLowerCase();
  if (MODEL.has(ext)) return 'model3d';
  if (PUBLIC_PREFIXES.some((p) => rel.startsWith(p))) return 'public';
  if (MEDIA.has(ext)) return 'media';
  return null;
}

async function walk(dir, out) {
  const d = await opendir(dir);
  for await (const e of d) {
    const abs = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (SKIP_DIRS.has(e.name) || e.name.startsWith('.next')) continue;
      // ARS-172: the films are generated (scripts/film/encode.mjs); films/manifests and scripts/film/manifest.mjs verify them
      if (path.relative(ROOT, path.join(dir, e.name)) === 'website/public/film') continue;
      await walk(abs, out);
    } else if (e.isFile()) {
      const rel = path.relative(ROOT, abs).split(path.sep).join('/');
      const g = groupOf(rel);
      if (g) out.push({ rel, abs, group: g });
    }
  }
  return out;
}

function sha256(abs) {
  return new Promise((resolve, reject) => {
    const h = createHash('sha256');
    createReadStream(abs).on('data', (c) => h.update(c)).on('end', () => resolve(h.digest('hex'))).on('error', reject);
  });
}

async function scan() {
  const files = (await walk(ROOT, [])).sort((a, b) => (a.rel < b.rel ? -1 : 1));
  const rows = new Array(files.length);
  let i = 0;
  const worker = async () => {
    while (i < files.length) {
      const k = i++;
      const f = files[k];
      const st = await stat(f.abs);
      rows[k] = { group: f.group, sha: await sha256(f.abs), size: st.size, mtime: st.mtime.toISOString(), rel: f.rel };
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
  return rows;
}

const HEADER = 'group\tsha256\tsize\tmtime_utc\tpath';
const toTsv = (rows) => [HEADER, ...rows.map((r) => [r.group, r.sha, r.size, r.mtime, r.rel].join('\t'))].join('\n') + '\n';
async function readTsv(file) {
  const lines = (await readFile(file, 'utf8')).split('\n').filter((l) => l && l !== HEADER);
  return lines.map((l) => {
    const [group, sha, size, mtime, ...p] = l.split('\t');
    return { group, sha, size: Number(size), mtime, rel: p.join('\t') };
  });
}

function summarize(rows) {
  const g = {};
  for (const r of rows) {
    g[r.group] ??= { files: 0, bytes: 0 };
    g[r.group].files++;
    g[r.group].bytes += r.size;
  }
  return g;
}

const [, , cmd, file, ...rest] = process.argv;
const opt = (k) => {
  const j = rest.indexOf(k);
  return j >= 0 ? rest[j + 1] : undefined;
};

if (cmd === 'create' && file) {
  const t0 = Date.now();
  const rows = await scan();
  await writeFile(file, toTsv(rows));
  const s = summarize(rows);
  console.log(`root ${ROOT}\n${rows.length} files hashed in ${((Date.now() - t0) / 1000).toFixed(1)} s → ${file}`);
  for (const [k, v] of Object.entries(s)) console.log(`  ${k}: ${v.files} files, ${(v.bytes / 1e6).toFixed(1)} MB`);
} else if (cmd === 'verify' && file) {
  const t0 = Date.now();
  const base = await readTsv(file);
  const now = await scan();
  const byPath = new Map(now.map((r) => [r.rel, r]));
  const changed = [], missing = [], touched = [];
  for (const b of base) {
    const n = byPath.get(b.rel);
    if (!n) missing.push(b);
    else {
      if (n.sha !== b.sha || n.size !== b.size) changed.push({ b, n });
      else if (n.mtime !== b.mtime) touched.push({ b, n });
      byPath.delete(b.rel);
    }
  }
  const added = [...byPath.values()];
  const ok = changed.length === 0 && missing.length === 0;
  const stamp = new Date().toISOString();
  const lines = [
    `### ${stamp} · ${opt('--label') ?? 'verification'} · ${ok ? 'PASS' : 'FAIL'}`,
    `- re-hashed ${now.length} files in ${((Date.now() - t0) / 1000).toFixed(1)} s against ${path.basename(file)} (${base.length} files)`,
    `- unchanged ${base.length - changed.length - missing.length}, changed ${changed.length}, missing ${missing.length}, same content with a new timestamp ${touched.length}, new files ${added.length}`,
    ...changed.map(({ b, n }) => `  - CHANGED [${b.group}] ${b.rel} (written ${n.mtime})`),
    ...missing.map((b) => `  - MISSING [${b.group}] ${b.rel}`),
    ...touched.slice(0, 20).map(({ b, n }) => `  - timestamp only [${b.group}] ${b.rel} (${b.mtime} → ${n.mtime})`),
    ...added.slice(0, 40).map((r) => `  - new [${r.group}] ${r.rel} (written ${r.mtime})`),
    added.length > 40 ? `  - … ${added.length - 40} more new files` : '',
  ].filter(Boolean);
  console.log(lines.join('\n'));
  const log = opt('--log');
  if (log) await appendFile(log, lines.join('\n') + '\n\n');
  process.exit(ok ? 0 : 1);
} else {
  console.error('usage: asset-manifest.mjs create <out.tsv> | verify <baseline.tsv> [--label text] [--log file.md]');
  process.exit(2);
}
