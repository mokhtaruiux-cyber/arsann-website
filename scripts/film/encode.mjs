// ARS-155 (master plan §46.5): encodes recorded film frames (scripts/film/record.mjs) into the variants the prototype compares, and packs each
// for the page: raw Annex B samples (no container: the page hands them to the browser's WebCodecs decoder as they are), cut into files of
// about one second that always start on a key frame, plus an index. No B-frames, so every frame decodes from the last key frame forward.
//   node scripts/film/encode.mjs <recordDir> <outDir, e.g. public/film/s04> [variant,variant…] [--quality-only]
//   (--quality-only: no encoding; PSNR/SSIM of the variants already packed in outDir, decoded from their files as the page receives them)
// Variants: {h264,hevc}-{540,720}-g{1,6,12,24} (codec, width, key frame every N frames); default: all 16.
// ARS-160: a recording made with record.mjs --count (more frames than the film's 240) gives variants named with their density, e.g.
// hevc-540-g6-x2 (479 frames, every half frame) or -x3 (718); each such variant carries its own meta.json (labels and sound per frame), and
// the film's shared meta.json (the 240-frame one) is left as it is.
// Out: <outDir>/meta.json (labels, sound), <outDir>/<variant>/index.json + c000.bin …, <outDir>/variants.json (sizes and quality)
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os';

const qualityOnly = process.argv.includes('--quality-only');
const [recordDir, outDir, list] = process.argv.slice(2).filter(a => !a.startsWith('--'));
if (!recordDir || !outDir) { console.error('usage: encode.mjs <recordDir> <outDir> [variants]'); process.exit(1); }
const meta = JSON.parse(fs.readFileSync(path.join(recordDir, 'meta.json'), 'utf8'));
const frames = meta.count ?? (meta.to - meta.from + 1), W0 = meta.width, H0 = meta.height, ext = meta.ext ?? 'png';
const density = (frames - 1) / (meta.to - meta.from), dense = frames !== meta.to - meta.from + 1, suffix = dense ? `-x${Math.round(density)}` : '';
const ALL = ['h264', 'hevc'].flatMap(c => [540, 720].flatMap(w => [1, 6, 12, 24].map(g => `${c}-${w}-g${g}`)));
const variants = (list ? list.split(',') : ALL.map(v => v + suffix));
for (const v of variants) if (dense ? !v.endsWith(suffix) : /-x\d+$/.test(v)) throw new Error(`${v}: this recording has ${frames} frames; name its variants with ${suffix || 'no density suffix'}`);
fs.mkdirSync(outDir, { recursive: true });
// only the labels that show somewhere in this stretch of the film
const keepL = meta.labels.names.map((_, k) => meta.labels.at.some(f => f[k][2] > 0));
const labels = { names: meta.labels.names.filter((_, k) => keepL[k]), at: meta.labels.at.map(f => f.filter((_, k) => keepL[k])) };
const filmMeta = JSON.stringify({ from: meta.from, to: meta.to, fps: 24 * density, frames, labels, audio: meta.audio, ...(meta.film ? { film: meta.film } : {}) });   // ARS-167: a film's own timeline (record-desert.mjs)
if (!dense) fs.writeFileSync(path.join(outDir, 'meta.json'), filmMeta);
// ARS-172: the recording's own record (record.mjs, record-desert.mjs) goes with the film, for its manifest (scripts/film/manifest.mjs)
if (fs.existsSync(path.join(recordDir, 'recording.json'))) fs.copyFileSync(path.join(recordDir, 'recording.json'), path.join(outDir, 'recording.json'));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'film-'));
const run = (cmd, args) => execFileSync(cmd, args, { maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'pipe'] }).toString();
const quality = (file, fmt, w, h) => {   // PSNR and SSIM of the decoded film against the recorded frames: at its own size, and scaled up to 720 as a screen would
  const lavfi = `[0:v]split=2[a][u];[u]scale=${W0}:${H0}:flags=bilinear,format=yuv420p,split=2[u1][u2];[1:v]format=yuv420p,split=4[r1][r2][r3][r4];[r1]scale=${w}:${h}:flags=lanczos[s1];[r2]scale=${w}:${h}:flags=lanczos[s2];[a]split=2[a1][a2];[a1][s1]psnr;[a2][s2]ssim;[u1][r3]psnr;[u2][r4]ssim`;
  const r = spawnSync('ffmpeg', ['-hide_banner', '-f', fmt, '-i', file, '-framerate', '24', '-i', path.join(recordDir, 'frames', `%04d.${ext}`), '-lavfi', lavfi, '-f', 'null', '-'], { maxBuffer: 1 << 26 });
  return r.stderr.toString();   // ffmpeg prints the averages on stderr
};
const summary = fs.existsSync(path.join(outDir, 'variants.json')) ? JSON.parse(fs.readFileSync(path.join(outDir, 'variants.json'), 'utf8')) : {};
const measure = (v, codec, w, h, dir, chunks) => {
  const packed = path.join(tmp, `${v}.packed.${codec}`); fs.writeFileSync(packed, Buffer.concat(chunks.map(c => fs.readFileSync(path.join(dir, c.file)))));
  const q = quality(packed, codec, w, h);
  const psnrs = [...q.matchAll(/PSNR .*?average:([0-9.inf]+)/g)].map(m => +m[1]), ssims = [...q.matchAll(/SSIM .*?All:([0-9.]+)/g)].map(m => +m[1]);
  if (psnrs.length < 2 || ssims.length < 2) throw new Error(`${v}: no quality figures from ffmpeg:\n${q.slice(-800)}`);
  return { psnr: psnrs[0], ssim: ssims[0], psnrAt720: psnrs[1], ssimAt720: ssims[1] };
};
for (const v of variants) {
  const [codec, ws, gs] = v.split('-'), w = +ws, g = +gs.slice(1), h = Math.round(H0 * w / W0 / 2) * 2, raw = path.join(tmp, `${v}.${codec}`);
  if (qualityOnly) {
    const dir = path.join(outDir, v), ix = JSON.parse(fs.readFileSync(path.join(dir, 'index.json'), 'utf8'));
    const bytes = ix.chunks.reduce((a, c) => a + c.bytes, 0);
    summary[v] = { ...summary[v], codec: ix.codec, size: `${ix.width}x${ix.height}`, keyint: ix.keyint, bytes, kbPerFrame: +(bytes / 1024 / ix.frames).toFixed(2), chunks: ix.chunks.length, ...measure(v, codec, ix.width, ix.height, dir, ix.chunks) };
    console.log(v.padEnd(14), `PSNR ${summary[v].psnr} dB (at 720: ${summary[v].psnrAt720})  SSIM ${summary[v].ssim} (at 720: ${summary[v].ssimAt720})`);
    continue;
  }
  const scale = w === W0 ? 'format=yuv420p' : `scale=${w}:${h}:flags=lanczos,format=yuv420p`;
  const t0 = Date.now();
  const enc = codec === 'h264'
    ? ['-c:v', 'libx264', '-preset', 'slow', '-crf', '23', '-g', String(g), '-keyint_min', String(g), '-sc_threshold', '0', '-bf', '0', '-x264-params', 'repeat-headers=1:scenecut=0', '-f', 'h264']
    // every frame a key frame: x265 would signal the intra-only range-extension profile for keyint=1, which phones do not decode in
    // hardware; forcing each frame to a key frame under a normal interval keeps the Main profile
    : ['-c:v', 'libx265', '-preset', 'slow', '-crf', '26', '-profile:v', 'main', ...(g === 1 ? ['-force_key_frames', 'expr:1'] : []), '-x265-params', `keyint=${g === 1 ? 250 : g}:min-keyint=${g}:scenecut=0:bframes=0:open-gop=0:repeat-headers=1:log-level=error`, '-f', 'hevc'];
  run('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '24', '-i', path.join(recordDir, 'frames', `%04d.${ext}`), '-vf', scale, ...enc, raw]);
  const encMs = Date.now() - t0;
  const pk = run('ffprobe', ['-v', 'error', '-f', codec, '-show_entries', 'packet=pos,size,flags', '-of', 'csv=p=0', raw]).trim().split('\n').map(l => { const [size, pos, flags] = l.split(','); return { pos: +pos, size: +size, key: flags.startsWith('K') }; });
  if (pk.length !== frames) throw new Error(`${v}: ${pk.length} packets for ${frames} frames`);
  pk.forEach((p, i) => { if ((i % g === 0) !== p.key) throw new Error(`${v}: key frame pattern broken at ${i}`); });
  const bytes = fs.readFileSync(raw);
  // codec string from the stream: H.264 from its SPS (profile, constraints, level); HEVC Main profile at the level ffprobe reads
  let codecString;
  if (codec === 'h264') { const i = bytes.indexOf(Buffer.from([0, 0, 1, 0x67])); codecString = 'avc1.' + [...bytes.subarray(i + 4, i + 7)].map(b => b.toString(16).padStart(2, '0')).join(''); }
  else { const s = JSON.parse(run('ffprobe', ['-v', 'error', '-f', 'hevc', '-show_streams', '-of', 'json', raw])).streams[0]; const pr = { Main: 1, 'Main 10': 2, 'Main Still Picture': 3, Rext: 4 }[s.profile]; if (pr !== 1) throw new Error(`${v}: HEVC profile ${s.profile}, not Main (phones decode Main in hardware)`); codecString = `hvc1.1.6.L${s.level}.B0`; }
  const per = g * Math.max(1, Math.round(24 * density / g)), dir = path.join(outDir, v); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  const chunks = [], samples = [];
  for (let first = 0; first < frames; first += per) {
    const count = Math.min(per, frames - first), file = `c${String(chunks.length).padStart(3, '0')}.bin`; let off = 0; const parts = [];
    for (let k = first; k < first + count; k++) { const p = pk[k]; parts.push(bytes.subarray(p.pos, p.pos + p.size)); samples.push([chunks.length, off, p.size, p.key ? 1 : 0]); off += p.size; }
    fs.writeFileSync(path.join(dir, file), Buffer.concat(parts)); chunks.push({ file, first, count, bytes: off });
  }
  const total = chunks.reduce((a, c) => a + c.bytes, 0);
  if (dense) fs.writeFileSync(path.join(dir, 'meta.json'), filmMeta);
  fs.writeFileSync(path.join(dir, 'index.json'), JSON.stringify({ v: 1, variant: v, codec: codecString, width: w, height: h, fps: 24 * density, frames, from: meta.from * density, keyint: g, chunks, samples, ...(dense ? { meta: 'meta.json' } : {}) }));
  const qa = measure(v, codec, w, h, dir, chunks);
  summary[v] = { codec: codecString, size: `${w}x${h}`, keyint: g, bytes: total, kbPerFrame: +(total / 1024 / frames).toFixed(2), chunks: chunks.length, ...qa, encodeS: +(encMs / 1000).toFixed(1) };
  console.log(v.padEnd(14), `${(total / 1024).toFixed(0).padStart(6)} KB  ${summary[v].kbPerFrame} KB/frame  PSNR ${qa.psnr} dB (at 720: ${qa.psnrAt720})  SSIM ${qa.ssim} (at 720: ${qa.ssimAt720})  ${codecString}`);
}
fs.writeFileSync(path.join(outDir, 'variants.json'), JSON.stringify(summary, null, 1));
fs.rmSync(tmp, { recursive: true, force: true });
