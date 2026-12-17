/** ARS-155 (master plan §46.5, Track B): the scroll-driven film player (prototype, Scene 04).
 *
 *  - Files (scripts/film/encode.mjs): <base>/meta.json (label anchors and the drive sound's inputs per frame) and <base>/<variant>/index.json
 *    plus c000.bin …: raw Annex B samples, about one second per file, each file starting on a key frame; no B-frames.
 *  - Decoding: the browser's WebCodecs VideoDecoder (hardware where the phone has it). A frame is decoded from its key frame forward, one
 *    whole key-frame group at a time; the decoded frames are copied into ImageBitmaps and kept in a cache of bounded size, so scrolling back
 *    inside the group, or forward through it, costs no decode.
 *  - Scroll: show(frame) is called with the timeline's film frame on every change. The nearest frame already decoded stays on screen while
 *    the wanted group decodes; only the newest wanted frame is decoded (a fast flick skips the groups in between).
 *  - Download: index and meta when prepare() is called (the reader approaching the chapter), then the files around the reader, more of them
 *    ahead on a fast connection (navigator.connection), one file at a time, kept within a byte budget.
 *  - Memory: compressed files ≤ MEM_FILES bytes (farthest dropped first); decoded frames ≤ the frame budget (?filmmem=<MB>, default 48).
 *  - Measurements (window.__film.stats()): scroll-to-frame latency forward and back, decode time per frame, presented film frames,
 *    startup, bytes, memory.
 *  - ARS-173 (master plan §47.6): the city's films (one per scene, lib/film/cityChain.ts) share one decoded-frame budget. role('active')
 *    gives the film the reader is in its share; role('primed') makes a neighbour prepared ahead lean: it downloads only the file it needs
 *    and keeps one key-frame group (its first frame, or its last for a reader coming back). */
import VERSIONS from './versions.json';
import { asset } from '@/lib/asset';
import { feature } from '@/lib/engine/features';
import { note } from '@/lib/beta/note';

export type FilmIndex = { v: 1; variant: string; codec: string; width: number; height: number; fps: number; frames: number; from: number; keyint: number; meta?: string;
  chunks: { file: string; first: number; count: number; bytes: number }[]; samples: [number, number, number, number][] };
/** ARS-167: a film with its own timeline (the desert, scripts/film/record-desert.mjs): the timeline value of each frame (frameAt, rising),
 *  and per frame the live view it must match (the rail's view, how far the dive has widened it, the film's own half-view tangent) */
export type FilmTimeline = { kind: string; frameAt: number[]; view: [number, number, number][]; aspect: number; walkAt: number[]; walk: { loop: number; hooves: number[] } };
export type FilmMeta = { from: number; to: number; fps: number; labels: { names: string[]; at: [number, number, number][][] }; audio: [number, number, number, number][]; film?: FilmTimeline };
type Conn = { effectiveType?: string; saveData?: boolean; downlink?: number };

const MEM_FILES = 16 << 20;
/** ARS-172 (master plan §47.3): every film file is fetched with its film's version (films/manifests, src/lib/film/versions.json), so a
 *  re-recorded film never mixes with a cached copy of the old one: a new version is a new address. Without a manifest: no version. */
const versioned = (base: string, file: string) => { const v = (VERSIONS as Record<string, string>)[base.replace(/\/+$/, '').split('/').pop() ?? ''];
  return `${base}/${file}${v ? `?v=${v}` : ''}`; };
const PREFERRED = ['hevc-540-g6', 'h264-540-g6'];
const RETRIES = 6, COOL_MS = 30000;   // ARS-179: tries of one file in a row, then its rest

/** ARS-178: one decoded-frame budget for the page, not one per film. The films that hold frames (the desert's and the city's can both,
 *  round the end of the walk) are listed here; neighbours prepared ahead keep their one group, the films in use share the rest. */
type Claim = { share: number; lean: boolean; fit: () => void };
const ledger = new Set<Claim>();
const refit = () => { for (const c of ledger) c.fit(); };

/** ARS-180: a server answer worth asking again: a time-out, too many requests, or its own fault */
const temporary = (status: number) => status === 408 || status === 429 || status >= 500;
/** the first variant this browser says it can decode, or the asked one (checked too) */
/** the first variant this browser can decode, on the video hardware if it says so (else in software, which the stats report), or the asked one */
export async function pickVariant(base: string, asked: string | null, lost?: () => void): Promise<{ variant: string; codec: string; accel: HardwareAcceleration } | null> {
  const list: Record<string, { codec: string; size: string }> = await fetch(versioned(base, 'variants.json')).then(r => { if (r.ok) return r.json(); if (temporary(r.status)) lost?.(); return {}; }).catch(() => { lost?.(); return {}; });
  for (const accel of ['prefer-hardware', 'no-preference'] as HardwareAcceleration[])
    for (const v of asked ? [asked] : PREFERRED) {
      const e = list[v]; if (!e) continue;
      const [w, h] = e.size.split('x').map(Number);
      try {
        const s = await VideoDecoder.isConfigSupported({ codec: e.codec, codedWidth: w, codedHeight: h, hardwareAcceleration: accel });
        if (s.supported) return { variant: v, codec: e.codec, accel };
        console.info(`[film] ${v} (${e.codec}) not supported with ${accel}`);
      } catch (err) { console.info(`[film] ${v}: ${String(err)}`); }
    }
  return null;
}

export function createFilmPlayer(host: HTMLElement, baseRel: string, opts: { asked: string | null; onFrame?: () => void; onIndex?: () => void; onState?: () => void; className?: string; chain?: boolean }) {
  const base = asset(baseRel);
  const canvas = document.createElement('canvas'); canvas.className = opts.className ?? 's04-film'; canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block';
  host.prepend(canvas);
  const ctx = canvas.getContext('2d', { alpha: false, desynchronized: false })!;
  let index: FilmIndex | null = null, meta: FilmMeta | null = null, dead = false, prepared: Promise<boolean> | null = null;
  const files = new Map<number, Uint8Array>(), fetching = new Map<number, Promise<Uint8Array>>(), bitmaps = new Map<number, ImageBitmap>();
  let decoder: VideoDecoder | null = null, decoding = false, maxFrames = 12, accel: HardwareAcceleration = 'prefer-hardware';
  let lean = false, share = 1, budget = 0, broken = false, lost = false;   // ARS-173: role() (a neighbour prepared ahead is lean), the share of the budget, the budget in frames; broken: cannot play
  let want = 0, wantAt = 0, wantHit = false, dir = 1, drawn = -1, boxW = 0, boxH = 0;
  // ?filmblend=1 (prototype option, changes the look: a dissolve, not motion): between two film frames, the next one is laid over the
  // current one by the scroll's fraction (in 1/16 steps), so slow scrolling changes the picture every display frame instead of 24 times
  // per film second; off by default
  const blend = typeof location !== 'undefined' && new URLSearchParams(location.search).get('filmblend') === '1';
  let mix = 0, mixed = 0;
  let crop = { sx: 0, sy: 0, sw: 1, sh: 1, s: 1 };
  const t0 = performance.now();
  const st = { variant: '', codec: '', accel: '' as string, preparedMs: 0, firstFrameMs: 0, firstNeedAt: 0, firstNeedToFrameMs: 0, bytes: 0, fileFetchMs: [] as number[],
    decodes: 0, decodeMs: 0, groups: 0, presented: 0, presentedAt: [] as number[], latency: [] as { ms: number; back: boolean; hit: boolean; jump: number }[], maxBitmaps: 0, errors: [] as string[] };
  const fail = (e: string) => { st.errors.push(e); note('film:error', `${baseRel}: ${e}`); };   // ARS-175: also to the beta's measurements
  const conn = () => (navigator as Navigator & { connection?: Conn }).connection;
  /** files (about one second each) kept ahead of the reader in the scroll direction */
  const ahead = () => { const c = conn(); if (c?.saveData) return 1; const t = c?.effectiveType ?? '4g'; return t === 'slow-2g' || t === '2g' ? 1 : t === '3g' ? 2 : 4; };
  const fileOf = (f: number) => index!.samples[f][0];
  const groupOf = (f: number) => f - (f % index!.keyint);

  /** ARS-167: the screen's own live view cut out of a frame of a film that records a wider view (the desert: the live camera widens its
   *  vertical view on narrow screens, record-desert.mjs). Centred, the screen's shape; never more than the frame holds. */
  const viewCrop = (f: number) => {
    const ix = index!, v = meta!.film!.view[Math.min(meta!.film!.view.length - 1, Math.max(0, f))], A = boxW / boxH, Av = ix.width / ix.height;
    const rail = v[0] * Math.max(1, 1.3 / A), fov = v[1] < 1 ? 53 + (rail - 53) * v[1] : rail, t = Math.tan(fov * Math.PI / 360);
    let hf = t / v[2], wf = t * A / (v[2] * Av); const k = Math.max(1, hf, wf); hf /= k; wf /= k;
    const sw = ix.width * wf, sh = ix.height * hf; return { sx: (ix.width - sw) / 2, sy: (ix.height - sh) / 2, sw, sh, s: boxW / sw };
  };
  const fit = () => {
    if (!index) return;
    const W = host.clientWidth, H = host.clientHeight; if (!W || !H) return; boxW = W; boxH = H;
    if (meta?.film?.view.length) {   // ARS-167: the crop follows the frame (paint); the canvas keeps the screen's shape at about the film's pixels
      const cw = Math.max(2, Math.round(Math.min(index.width, W * (window.devicePixelRatio || 1)))), ch = Math.max(2, Math.round(cw * H / W));
      crop = viewCrop(Math.max(0, drawn < 0 ? want : drawn));
      if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; drawn = -1; }
      return;
    }
    const s = Math.max(W / index.width, H / index.height), sw = W / s, sh = H / s;
    crop = { sx: (index.width - sw) / 2, sy: (index.height - sh) / 2, sw, sh, s };
    const cw = Math.max(2, Math.round(sw)), ch = Math.max(2, Math.round(sh));
    if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; drawn = -1; }   // film pixels 1:1; the page scales the canvas
  };
  const ro = new ResizeObserver(() => { fit(); const b = bitmaps.get(want) ?? nearest(want); if (b) paint(b, want); }); ro.observe(host);

  const paint = (img: CanvasImageSource, f: number) => {
    if (meta?.film?.view.length && boxW) crop = viewCrop(f);
    ctx.drawImage(img, crop.sx, crop.sy, crop.sw, crop.sh, 0, 0, canvas.width, canvas.height);
    const over = blend && f === want && mix > 0 ? bitmaps.get(f + 1) : undefined;
    if (over) { ctx.globalAlpha = mix; ctx.drawImage(over, crop.sx, crop.sy, crop.sw, crop.sh, 0, 0, canvas.width, canvas.height); ctx.globalAlpha = 1; }
    const was = mixed; mixed = over ? mix : 0;
    if (f === drawn && mixed !== was) { st.presented++; st.presentedAt.push(performance.now()); }
    if (f !== drawn) { drawn = f; st.presented++; st.presentedAt.push(performance.now()); if (st.presentedAt.length > 4000) st.presentedAt.splice(0, 1000); }
    if (f === want && wantAt) { st.latency.push({ ms: performance.now() - wantAt, back: dir < 0, hit: wantHit, jump: 0 }); wantAt = 0; if (st.latency.length > 5000) st.latency.splice(0, 1000); }
    if (!st.firstFrameMs) { st.firstFrameMs = performance.now() - t0; if (st.firstNeedAt) st.firstNeedToFrameMs = performance.now() - st.firstNeedAt; }
    opts.onFrame?.();
  };
  /** the decoded frame closest to f (on the side the reader comes from first) */
  const nearestAt = (f: number) => { for (let d = 1; d <= 48; d++) { if (bitmaps.has(f - d * dir)) return f - d * dir; if (bitmaps.has(f + d * dir)) return f + d * dir; } return -1; };
  const nearest = (f: number) => { const k = nearestAt(f); return k < 0 ? undefined : bitmaps.get(k); };
  /** keep the frames nearest the reader, those ahead in the scroll direction first; drop the rest */
  const trim = () => {
    if (bitmaps.size <= maxFrames) return;
    const score = (k: number) => Math.abs(k - want) + (Math.sign(k - want) === -dir ? 0.5 : 0);
    const keep = new Set([...bitmaps.keys()].sort((a, b) => score(a) - score(b)).slice(0, maxFrames));
    for (const k of [...bitmaps.keys()]) if (!keep.has(k)) { bitmaps.get(k)!.close(); bitmaps.delete(k); }
  };

  // ARS-177, ARS-179: a file that does not arrive. A temporary failure (network, 408, 429, 5xx) is asked for again after a wait that
  // doubles from 0.5 s to 8 s, with jitter; after RETRIES failures it rests for COOL_MS and is then asked for only if the reader moves.
  // A permanent one (400-404, 410, or wrong bytes twice) is not asked for again. Nothing is asked while the browser is offline.
  const held = new Map<number, { n: number; until: number; reload?: boolean }>(), gone = new Set<number>(), abort = new AbortController();
  const offline = () => navigator.onLine === false;
  const holding = (i: number) => !files.has(i) && (gone.has(i) || offline() || (held.get(i)?.until ?? 0) > performance.now());
  let again = 0;
  /** one timer, for the earliest file due again */
  const arm = () => {
    clearTimeout(again); if (dead || offline()) return;
    const now = performance.now(); let due = Infinity;
    for (const h of held.values()) if (h.n < RETRIES && h.until > now && h.until < due) due = h.until;
    if (due < Infinity) again = window.setTimeout(() => { if (dead) return; void download(); void pump(); arm(); }, due - now + 10);
  };
  const online = () => { held.clear(); if (!dead) { void download(); void pump(); opts.onState?.(); } };
  addEventListener('online', online);
  const fetchFile = (i: number): Promise<Uint8Array> => {
    const have = files.get(i); if (have) return Promise.resolve(have);
    let p = fetching.get(i); if (p) return p;
    const t = performance.now(), chunk = index!.chunks[i]; let status = 0;
    p = fetch(versioned(base, `${index!.variant}/${chunk.file}`), { priority: lean ? 'low' : 'high', signal: abort.signal, ...(held.get(i)?.reload || bad.has(i) ? { cache: 'reload' } : {}) } as RequestInit)
      .then(r => { status = r.status; if (!r.ok) throw new Error(`film file ${i}: ${r.status}`); return r.arrayBuffer(); }).then(b => {
        if (chunk.bytes && b.byteLength !== chunk.bytes) { status = -1; throw new Error(`film file ${i}: ${b.byteLength} bytes, not ${chunk.bytes}`); }
        const u = new Uint8Array(b); files.set(i, u); fetching.delete(i); held.delete(i); st.bytes += u.byteLength; st.fileFetchMs.push(Math.round(performance.now() - t));
        let total = 0; for (const f of files.values()) total += f.byteLength;
        if (total > MEM_FILES) { const far = [...files.keys()].sort((a, b) => Math.abs(b - fileOf(want)) - Math.abs(a - fileOf(want))); for (const k of far) { if (total <= MEM_FILES || Math.abs(k - fileOf(want)) <= 1) break; total -= files.get(k)!.byteLength; files.delete(k); } }
        return u;
      });
    p.catch(e => {
      fetching.delete(i); if (dead) return;
      const before = held.get(i), n = (before?.n ?? 0) + (offline() ? 0 : 1);
      if ((status >= 400 && status < 405) || status === 410 || (status === -1 && before?.reload)) gone.add(i);
      const wait = n >= RETRIES ? COOL_MS : Math.min(8000, 500 * 2 ** Math.max(0, n - 1)) * (0.75 + Math.random() / 2);
      held.set(i, { n, until: performance.now() + wait, reload: status === -1 });
      if (!before) fail(String(e));
      arm(); opts.onState?.();
    });
    fetching.set(i, p); return p;
  };
  /** one file at a time: the one the reader needs, then ahead in the scroll direction, then one behind */
  let downloading = false;
  const download = async () => {
    if (downloading || !index) return; downloading = true;
    try {
      for (;;) {
        if (dead) return;
        const c = fileOf(want), n = index.chunks.length, order = [c]; if (!lean) { for (let k = 1; k <= ahead(); k++) order.push(c + k * dir); order.push(c - dir); }
        const next = order.find(i => i >= 0 && i < n && !files.has(i) && !holding(i)); if (next === undefined) return;
        await fetchFile(next).catch(() => {});
      }
    } finally { downloading = false; }
  };

  let outputs = 0; const bad = new Set<number>();
  const makeDecoder = () => {
    decoder = new VideoDecoder({
      output: (frame: VideoFrame) => {
        outputs++;
        const f = Math.round(frame.timestamp * index!.fps / 1e6) - index!.from;
        if (f === want) paint(frame, f);
        createImageBitmap(frame).then(b => { if (dead || !ledger.has(claim)) { b.close(); return; }   /* ARS-182: let go meanwhile: it is outside the shared budget */ bitmaps.get(f)?.close(); bitmaps.set(f, b); st.maxBitmaps = Math.max(st.maxBitmaps, bitmaps.size); trim(); }).catch(e => fail(String(e))).finally(() => frame.close());
      },
      error: (e: DOMException) => { fail(`decoder: ${e.message}`); decoder = null; broken = true; opts.onState?.(); },
    });
    decoder.configure({ codec: index!.codec, codedWidth: index!.width, codedHeight: index!.height, hardwareAcceleration: accel, optimizeForLatency: true });
  };
  /** decode the key-frame group that starts at g (every frame of it) */
  const decodeGroup = async (g: number) => {
    const idx = index!, end = Math.min(idx.frames, g + idx.keyint);
    const need = new Set<number>(); for (let f = g; f < end; f++) need.add(idx.samples[f][0]);
    if ([...need].some(i => !files.has(i) && holding(i))) return false;
    const data = new Map<number, Uint8Array>(); for (const i of need) data.set(i, await fetchFile(i));
    if (dead) return false;
    if (!decoder || decoder.state === 'closed') makeDecoder();
    const t = performance.now(), before = outputs; let refused = false;
    try {
      for (let f = g; f < end; f++) {
        const [c, off, size, key] = idx.samples[f];
        decoder!.decode(new EncodedVideoChunk({ type: key ? 'key' : 'delta', timestamp: Math.round((f + idx.from) * 1e6 / idx.fps), data: data.get(c)!.subarray(off, off + size) }));
      }
      await decoder!.flush();
    } catch (e) {
      if ((e as DOMException).name !== 'DataError') throw e;   // not the bytes: the decoder's own trouble
      refused = true; try { decoder?.close(); } catch { /* already closed */ } decoder = null;
    }
    // ARS-179: the bytes are there and the decoder refuses them or no picture comes of them: corrupt. Fetched once more past the cache,
    // then given up (the still stands there); it used to be tried again with every step
    if (!dead && (refused || outputs === before)) {
      for (const i of need) { files.delete(i); if (bad.has(i)) gone.add(i); else bad.add(i); }
      fail(`film file ${[...need]}: decodes to no picture`); opts.onState?.(); return false;
    }
    st.decodes += end - g; st.decodeMs += performance.now() - t; st.groups++;
    return true;
  };
  /** the decode loop: the wanted frame's group first; then, while there is room, the next group in the scroll direction */
  const pump = async () => {
    if (decoding || !index) return; decoding = true;
    try {
      for (;;) {
        if (dead || !ledger.has(claim)) return;   // ARS-182: let go: nothing to decode until the next show()
        const g = groupOf(want);
        let target: number | null = bitmaps.has(want) ? null : g;
        if (target === null && !lean) {
          const nx = g + dir * index.keyint;
          if (nx >= 0 && nx < index.frames && !bitmaps.has(nx) && !bitmaps.has(Math.min(index.frames - 1, nx + index.keyint - 1)) && bitmaps.size + index.keyint <= maxFrames) target = nx;
        }
        if (target === null) return;
        try { if (!await decodeGroup(target)) { if (bad.size && !holding(fileOf(target))) continue; return; } } catch (e) { fail(String(e)); return; }
      }
    } finally { decoding = false; }
  };

  /** ARS-173: this film's frames out of the budget: its share; a lean neighbour one key-frame group, a film in use at least a group and two */
  const claim: Claim = { share: 1, lean: false, fit: () => fitBudget() };
  const fitBudget = () => {
    if (!index) return;
    if (lean) maxFrames = Math.max(index.keyint, Math.floor(share * budget));
    else {
      let kept = 0, shares = 0;
      for (const c of ledger) if (c.lean) kept += Math.max(index.keyint, Math.floor(c.share * budget)); else shares += c.share;
      maxFrames = Math.max(index.keyint + 2, Math.floor((budget - kept) * share / Math.max(share, shares)));
    }
    trim();
  };
  const hold = () => { if (!index || dead || ledger.has(claim)) return; ledger.add(claim); refit(); };
  const letGo = () => { if (ledger.delete(claim)) refit(); };
  /** one of the film's lists. ARS-176: `lost` says the network or the server failed it, so the film is worth making again later */
  const json = async <T,>(file: string): Promise<T> => {
    try {
      const r = await fetch(versioned(base, file), { signal: abort.signal });
      if (temporary(r.status)) lost = true;
      if (!r.ok) throw new Error(`${file}: ${r.status}`);
      return await r.json() as T;
    } catch (e) { if (e instanceof TypeError) lost = true; throw e; }
  };
  const prepare = () => prepared ??= (async () => {
    const pick = await pickVariant(base, opts.asked, () => { lost = true; }); if (!pick || dead) return false;
    // ARS-160: a denser film (more frames than 240, e.g. every half frame) carries its own labels and sound per frame (index.meta)
    const ix = await json<FilmIndex>(`${pick.variant}/index.json`);
    const mt = await json<FilmMeta>(ix.meta ? `${pick.variant}/${ix.meta}` : 'meta.json');
    if (dead) return false;
    index = ix; meta = mt; st.variant = ix.variant; st.codec = ix.codec; accel = pick.accel; st.accel = pick.accel;
    const mb = Number(new URLSearchParams(location.search).get('filmmem')) || 48;
    budget = Math.floor(mb * (1 << 20) / (ix.width * ix.height * 4)); hold();
    // ARS-169: the owner names the reader's frame (show) now that the frame count and timeline are known, before anything decodes: a film
    // mounted mid-chapter (after a loss) then starts at the reader's frame, not with the chapter's first frame and a jump
    fit(); if (feature('filmrecover') || opts.chain) try { opts.onIndex?.(); } catch (e) { fail(String(e)); }
    void download(); await pump();
    st.preparedMs = performance.now() - t0;
    return true;
  })().catch(e => { fail(String(e)); return false; }).then(ok => { if (!ok) broken = true; return ok; });

  return {
    canvas,
    prepare,
    get ready() { return !!index && bitmaps.size > 0; },
    /** ARS-173: this film cannot play (no variant this browser decodes, a missing or corrupt file, a decoder error) */
    get broken() { return broken; },
    /** ARS-176: broken only because its files could not be fetched */
    get lost() { return broken && lost; },
    /** ARS-179: the reader's frame cannot be had now (its file failed, or there is no network) and the nearest one is over a second away:
     *  the owner shows its still picture instead of holding a frame from somewhere else */
    get stale() {
      if (!index || bitmaps.has(want)) return false;
      const i = fileOf(want); if (files.has(i)) return false;
      return (gone.has(i) || held.has(i) || offline()) && (drawn < 0 || Math.abs(drawn - want) > 24);
    },
    /** ARS-173: 'active' (the reader is in this film; share of the decoded-frame budget) or 'primed' (a neighbour prepared ahead: lean) */
    role(r: 'active' | 'primed', s: number) { const was = lean; lean = r === 'primed'; share = s; claim.lean = lean; claim.share = s; fitBudget(); refit(); if (was && !lean && index) { void download(); void pump(); } },
    /** the wanted frame is the one on screen */
    get settled() { return drawn === want && (!blend || mixed === (mix > 0 && bitmaps.has(want + 1) ? mix : 0)); },
    get frames() { return index?.frames ?? 0; },
    /** the car film's frame (the live scene's timeline, 0-239 for Scene 04) shown at film frame `frame`: the same number for the 240-frame film */
    carFrame(frame: number) { if (!index || !meta) return frame; return meta.from + frame * (meta.to - meta.from) / Math.max(1, index.frames - 1); },
    /** the timeline's film frame (fractional); shows the nearest frame, or the closest decoded one until it arrives */
    show(frame: number) {
      if (!index) { if (!st.firstNeedAt) st.firstNeedAt = performance.now(); void prepare(); return; }
      hold();
      if (!st.firstNeedAt) st.firstNeedAt = performance.now();
      if (boxW !== host.clientWidth || boxH !== host.clientHeight) fit();
      const fr = Math.min(index.frames - 1, Math.max(0, frame)), f = blend ? Math.floor(fr) : Math.round(fr);
      if (f !== want) { dir = f > want ? 1 : -1; want = f; wantAt = performance.now(); wantHit = bitmaps.has(f); }
      mix = blend ? Math.round((fr - f) * 16) / 16 : 0;
      const b = bitmaps.get(f);
      if (b) { if (drawn !== f || mixed !== (mix > 0 && bitmaps.has(f + 1) ? mix : 0)) paint(b, f); }
      else { const n = nearestAt(f); if (n >= 0 && (drawn < 0 || Math.abs(n - f) < Math.abs(drawn - f))) paint(bitmaps.get(n)!, n); }   // keep moving towards it
      void download(); void pump();
    },
    /** ARS-167: the film's own timeline (the desert's), if it has one */
    get timeline() { return meta?.film ?? null; },
    /** ARS-167: the fractional frame for timeline value x (frameAt rises; between two frames, by how far x is between theirs) */
    frameAt(x: number) {
      const a = meta?.film?.frameAt; if (!a?.length) return 0; if (x <= a[0]) return 0; if (x >= a[a.length - 1]) return a.length - 1;
      let lo = 0, hi = a.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (a[m] <= x) lo = m; else hi = m; }
      return lo + (x - a[lo]) / Math.max(1e-9, a[hi] - a[lo]);
    },
    /** ARS-167: the per-frame record of the frame on screen (the desert: walk time, camera distance to the horse) */
    sample(frame: number) { if (!meta) return null; return meta.audio[Math.min(meta.audio.length - 1, Math.max(0, Math.round(frame)))] ?? null; },
    get drawnFrame() { return drawn; },
    /** ARS-162 (?p6=-filmtrim): drop the decoded frames (the compressed files stay); the next show() decodes again */
    release() { for (const b of bitmaps.values()) b.close(); bitmaps.clear(); drawn = -1; letGo(); },
    /** label anchors for the frame on screen, in the host's CSS pixels (same shape as the live car scene's labels()) */
    labels() {
      if (!index || !meta) return [];
      const f = Math.max(0, drawn < 0 ? want : drawn), at = meta.labels.at[f] ?? [];
      return meta.labels.names.map((name, k) => { const [x, y, on] = at[k] ?? [0, 0, 0]; return { name, x: (x * index!.width - crop.sx) * crop.s, y: (y * index!.height - crop.sy) * crop.s, on }; });
    },
    /** the drive sound's inputs recorded with the frame: speed (m/s), camera gap to the car (m), camera height (m), in the garage (0/1) */
    audio(frame: number) { if (!meta) return null; const a = meta.audio[Math.min(meta.audio.length - 1, Math.max(0, Math.round(frame)))]; return a ? { speed: a[0], gap: a[1], height: a[2], garage: a[3] } : null; },
    stats() {
      const lat = (back: boolean) => { const l = st.latency.filter(x => x.back === back).map(x => x.ms).sort((a, b) => a - b); const q = (p: number) => l.length ? +l[Math.min(l.length - 1, Math.floor(p * l.length))].toFixed(1) : null; return { n: l.length, p50: q(0.5), p95: q(0.95), max: l.length ? +l[l.length - 1].toFixed(1) : null }; };
      let fileBytes = 0; for (const f of files.values()) fileBytes += f.byteLength;
      return { want, drawn, broken, stale: this.stale, variant: st.variant, codec: st.codec, accel: st.accel, blend, preparedMs: Math.round(st.preparedMs), firstFrameMs: Math.round(st.firstFrameMs), firstNeedToFrameMs: Math.round(st.firstNeedToFrameMs), bytes: st.bytes,
        fileFetchMs: st.fileFetchMs, decodes: st.decodes, groups: st.groups, decodeMsPerFrame: st.decodes ? +(st.decodeMs / st.decodes).toFixed(2) : null, presented: st.presented,
        latencyForward: lat(false), latencyBack: lat(true), hitShare: st.latency.length ? +(st.latency.filter(x => x.hit).length / st.latency.length).toFixed(2) : null,
        bitmaps: bitmaps.size, maxBitmaps: st.maxBitmaps, maxFrames, lean, bitmapMB: index ? +(bitmaps.size * index.width * index.height * 4 / 1048576).toFixed(1) : 0, fileMB: +(fileBytes / 1048576).toFixed(2), keyint: index?.keyint ?? 0, ahead: ahead(), errors: st.errors.slice(-5) };
    },
    /** presented-frame timestamps, for frame-rate measurement */
    presentedAt: () => st.presentedAt.slice(),
    resetStats() { st.latency.length = 0; st.presentedAt.length = 0; st.presented = 0; st.decodes = 0; st.decodeMs = 0; st.groups = 0; st.maxBitmaps = bitmaps.size; },
    dispose() { dead = true; letGo(); abort.abort(); clearTimeout(again); removeEventListener('online', online); ro.disconnect(); try { decoder?.close(); } catch { /* closed */ } bitmaps.forEach(b => b.close()); bitmaps.clear(); files.clear(); canvas.remove(); },
  };
}
export type FilmPlayer = ReturnType<typeof createFilmPlayer>;
