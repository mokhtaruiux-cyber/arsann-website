import { scheduler } from '@/lib/engine/scheduler';
import { readiness } from '@/lib/engine/readiness';
import { CAR_WARP, DIVE_WARP, EARTH_WARP, type Warp } from '@/lib/scene01/warp';
import { asset } from '@/lib/asset';
import { collector, device, progress, rows, snapshot, stats, story } from './collector';
import { perf } from './flags';

/** Phase 0 benchmark runner (ARS-119). Checkpoints are defined in each scene's own timeline (the progress its camera and copy use), so they
 *  stay on the same shot when scenes are added or lengthened; the story position is computed from the live scene list at run time.
 *  Measuring a checkpoint: jump there, wait until its renderer draws, settle, then record while the story moves ±0.25 % around it (a slow
 *  scroll: every frame shows a new view, as when a person scrolls). Passes drive the real scroll path (Lenis, smoothing, scroll gate). */

export type Checkpoint = { id: string; scene: string; prog: number; label: string; renderer: 'earth' | 'desert' | 'car'; handoff?: boolean };
const film = (frame: number) => 0.08 + frame / 239 * 0.92;   // car film frame → Scene 04 progress (first 8 % = desert cross-fade)
export const CHECKPOINTS: Checkpoint[] = [
  { id: 'earth-hero', scene: 'earth', prog: 0.03, label: 'Earth: hero globe', renderer: 'earth' },
  { id: 'earth-cities', scene: 'earth', prog: 0.8, label: 'Earth: arcs + city labels', renderer: 'earth' },
  { id: 'earth-clouds', scene: 'earth', prog: 0.93, label: 'Earth: cloud cover', renderer: 'earth' },
  { id: 'handoff-earth-desert', scene: 'landing', prog: 0.03, label: 'Hand-off Earth → desert renderer', renderer: 'desert', handoff: true },
  { id: 'landing-madinah', scene: 'landing', prog: 0.5, label: 'Landing: RIYADH marker', renderer: 'desert' },
  { id: 'horse-wide', scene: 'horse', prog: 0.2, label: 'Horse: wide orbit', renderer: 'desert' },
  { id: 'horse-close', scene: 'horse', prog: 0.6, label: 'Horse: head close-up', renderer: 'desert' },
  { id: 'horse-rein', scene: 'horse', prog: 0.92, label: 'Horse: rein and gold link', renderer: 'desert' },
  { id: 'handoff-desert-car', scene: 'car', prog: 0.04, label: 'Hand-off desert → car renderer', renderer: 'car', handoff: true },
  { id: 'car-drive', scene: 'car', prog: film(40), label: 'Car: boulevard drive', renderer: 'car' },
  { id: 'car-overview', scene: 'car', prog: film(120), label: 'Car: city overview, light trails', renderer: 'car' },
  { id: 'car-garage', scene: 'car', prog: film(215), label: 'Car: garage', renderer: 'car' },
  { id: 'paid', scene: 'paid', prog: 0.5, label: 'Paid parking', renderer: 'car' },
  { id: 'hardware', scene: 'hardware', prog: 0.5, label: 'Hardware of arrival', renderer: 'car' },
  { id: 'ticketless', scene: 'ticketless', prog: 0.5, label: 'Ticketless', renderer: 'car' },
  { id: 'ev', scene: 'ev', prog: 0.5, label: 'EV charging', renderer: 'car' },
  // ARS-124: the batch B scenes (skipped while their scene is not live; storyP returns null)
  { id: 'valet', scene: 'valet', prog: 0.4, label: 'Valet: over the city', renderer: 'car' },
  { id: 'valet-podium', scene: 'valet', prog: 0.9, label: 'Valet: hotel podium, digital ticket', renderer: 'car' },
  { id: 'onstreet', scene: 'onstreet', prog: 0.6, label: 'On-street: bays and guidance', renderer: 'car' },
  { id: 'wash', scene: 'wash', prog: 0.5, label: 'Steam wash', renderer: 'car' },
  { id: 'digital-dusk', scene: 'digital', prog: 0.3, label: 'Operating system: rising into the night', renderer: 'car' },
  { id: 'digital', scene: 'digital', prog: 0.9, label: 'Operating system: night city, data layer, panels', renderer: 'car' },
  { id: 'app-fly', scene: 'app', prog: 0.55, label: 'App: flying down to the chosen garage', renderer: 'car' },
  { id: 'app', scene: 'app', prog: 0.95, label: 'App: street level at the garage entrance, night', renderer: 'car' },
  // ARS-145: Scene 14 draws our Scene 01 Earth again (the car is hidden)
  { id: 'scale', scene: 'scale', prog: 0.7, label: 'Scale: the Kingdom at night, counters', renderer: 'earth' },
  { id: 'sectors-high', scene: 'sectors', prog: 0.09, label: 'Sectors: the whole city from high above as the dark lifts', renderer: 'car' },
  { id: 'sectors', scene: 'sectors', prog: 0.784, label: 'Sectors: Retail, Kingdom Centre from the south-east, day', renderer: 'car' },
  { id: 'corridor', scene: 'corridor', prog: 0.6, label: 'Corridor: the desert road at dusk, Kingdom Centre ahead', renderer: 'car' },
  // ARS-151: Scene 17's card over the corridor's last view (the film holds its last frame)
  { id: 'final', scene: 'final', prog: 0.6, label: 'Final card: the closing card and its buttons over the corridor at dusk', renderer: 'car' },
];
export const QUICK = ['earth-cities', 'handoff-earth-desert', 'landing-madinah', 'horse-close', 'handoff-desert-car', 'car-drive', 'car-overview', 'car-garage', 'paid', 'ev'];
const WARPS: Record<string, Warp> = { earth: EARTH_WARP, landing: DIVE_WARP, car: CAR_WARP };

/** Story position (0..1) of a checkpoint in the current layout, or null when its scene is not live. */
export function storyP(cp: Checkpoint) {
  const sp = story().spans.find(s => s.id === cp.scene); if (!sp) return null;
  const u = WARPS[cp.scene]?.inv(cp.prog) ?? cp.prog; return sp.start + u * (sp.end - sp.start);
}
export function nearestCheckpoint(P: number) {
  let best: Checkpoint | null = null, d = 0.012; for (const c of CHECKPOINTS) { const p = storyP(c); if (p !== null && Math.abs(p - P) < d) { d = Math.abs(p - P); best = c; } } return best;
}

const ars = () => (window as unknown as { __arsann?: { jump(P: number): void } }).__arsann;
const scrollTotal = (P: number) => (window as unknown as { __scrollToTotal?: (P: number) => void }).__scrollToTotal?.(P);
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
const until = async (ok: () => boolean, timeout: number) => { const t0 = performance.now(); while (!ok()) { if (performance.now() - t0 > timeout) return false; await sleep(100); } return true; };
const drew = (id: string, n = 10) => { const st = collector.states().find(s => s.id === id); if (!st) return false; const f = collector.frame(); return rows(f - n, f + 1).some(r => r.r[st.slot].renders > 0); };
const earthReady = () => !!document.querySelector('.s01-canvas[data-ready="true"]') && !document.querySelector('.arsann-loader');
const rendererReady = (r: Checkpoint['renderer']) => r === 'earth' ? earthReady() : readiness.has(r) && drew(r);

/** Moves the story every frame (input phase, before the scene tasks): a sine around P0 (checkpoints, soak) or a straight run (passes). */
let driver: (() => void) | null = null;
function drive(fn: (t: number) => { P: number; via: 'jump' | 'scroll' }) {
  driver?.(); const t0 = performance.now();
  const off = scheduler.add('input', () => { const { P, via } = fn(performance.now() - t0); if (via === 'jump') ars()?.jump(Math.min(1, Math.max(0, P))); else scrollTotal(Math.min(1, Math.max(0, P))); }, -1000, 'perf-bench');
  driver = () => { off(); driver = null; };
}
export const stopDrive = () => driver?.();

/** What a run has measured so far: sent to the Mac after every checkpoint (same file, overwritten), so nothing is lost if a run is cut short. */
export const live: { kind: string; id: string; items: unknown[]; onItem?: () => void } = { kind: '', id: '', items: [] };
export const errors: { at: number; text: string }[] = [];
export const logError = (e: unknown) => { errors.push({ at: Math.round(performance.now()), text: String((e as Error)?.stack ?? e).slice(0, 600) }); if (errors.length > 50) errors.shift(); };
const runId = (kind: string) => `${new Date().toISOString().replace(/[:.]/g, '-')}_${kind}_${(device().gpu || 'gpu').replace(/[^a-z0-9]+/gi, '-').slice(0, 30)}`;
export function beginLive(kind: string) { live.kind = kind; live.id = runId(kind); live.items = []; live.onItem = () => { void upload(report(), live.id).catch(() => { /* best effort */ }); }; }

export type Status = { running: boolean; text: string };
export const status: Status = { running: false, text: 'idle' }; let abort = false;
export const stop = () => { abort = true; stopDrive(); try { sessionStorage.removeItem(MATRIX_KEY); } catch { /* ignore */ } status.running = false; status.text = 'stopped'; };
const say = (t: string) => { status.text = t; };

export async function measure(cp: Checkpoint, { settleMs = 1500, measureMs = 4000, amp = 0.0025, period = 2000 } = {}) {
  const P0 = storyP(cp); if (P0 === null) return { id: cp.id, label: cp.label, skipped: 'scene not live' };
  const t0 = performance.now();
  drive(t => ({ P: P0 + amp * Math.sin(2 * Math.PI * t / period), via: 'jump' }));
  const ready = await until(() => abort || rendererReady(cp.renderer), 90_000);
  const waitMs = Math.round(performance.now() - t0);
  await sleep(settleMs); if (abort) return { id: cp.id, label: cp.label, skipped: 'stopped' };
  const a = collector.frame(), ta = performance.now(); await sleep(measureMs); const b = collector.frame(), tb = performance.now();
  stopDrive(); await sleep(350);   // timer-query results arrive a few frames late
  const mem = snapshot().memory.slice(-1)[0];
  const s = stats(a, b, ta, tb);
  const valid = s.frames > 0 && !s.pageHiddenMs;   // false: the page was paused (screen off, app switched) or produced no frame
  return { id: cp.id, label: cp.label, scene: cp.scene, renderer: cp.renderer, handoff: !!cp.handoff, P: +P0.toFixed(5), ready, waitMs, valid, ...s, heapMB: mem?.heapMB ?? null, gpuEstMB: mem?.gpuEstMB ?? null };
}

/** Visit every checkpoint once (jump, wait until its renderer draws) so that loading, shader compiles and GPU warm-ups are over before a
 *  measurement: the switch matrix compares steady states. Load stalls are measured on their own (cold checkpoints, scroll passes). */
export async function prime(ids: string[] = QUICK) {
  const list = CHECKPOINTS.filter(c => ids.includes(c.id)); const t0 = performance.now();
  for (let i = 0; i < list.length && !abort; i++) {
    const P0 = storyP(list[i]); if (P0 === null) continue; say(`warming ${i + 1}/${list.length}: ${list[i].label}`);
    drive(() => ({ P: P0, via: 'jump' })); await until(() => abort || rendererReady(list[i].renderer), 90_000); await sleep(600);
  }
  stopDrive(); await sleep(1500); return Math.round(performance.now() - t0);
}

export async function checkpoints(ids: string[] = QUICK, opts?: Parameters<typeof measure>[1]) {
  status.running = true; abort = false; const out = [];
  const list = CHECKPOINTS.filter(c => ids.includes(c.id));
  for (let i = 0; i < list.length && !abort; i++) { say(`checkpoint ${i + 1}/${list.length}: ${list[i].label}`); const m = await measure(list[i], opts); out.push(m); live.items.push(m); live.onItem?.(); }
  status.running = false; say(abort ? 'stopped' : `checkpoints done (${out.length})`);
  return { kind: 'checkpoints', config: perf.config || 'baseline', results: out };
}

/** A full run through the story on the real scroll path. normal ≈ a calm read, fast ≈ a flick-through, reverse = back from the end. */
export async function pass(kind: 'normal' | 'fast' | 'reverse' = 'normal') {
  status.running = true; abort = false; const dur = { normal: 90_000, fast: 25_000, reverse: 90_000 }[kind]; const from = kind === 'reverse' ? 1 : 0, to = 1 - from;
  say(`pass ${kind}: positioning`); ars()?.jump(from);
  await until(() => abort || (from === 0 ? earthReady() : rendererReady('car')), 90_000); await sleep(1500);
  const a = collector.frame(), ta = performance.now(); let lagMs = 0, last = ta; const sp = story().spans;
  drive(t => ({ P: from + (to - from) * Math.min(1, t / dur), via: 'scroll' }));
  const done = await until(() => { const now = performance.now(), want = from + (to - from) * Math.min(1, (now - ta) / dur);
    if (Math.abs(progress() - want) > 0.01) lagMs += now - last; last = now; say(`pass ${kind}: ${(100 * Math.abs(progress() - from)).toFixed(0)} %`);
    return abort || Math.abs(progress() - to) < 0.002; }, dur * 3);
  await sleep(600); stopDrive(); await sleep(350); const b = collector.frame(), tb = performance.now();
  const all = rows(a, b); const bound = (i: number) => sp[i]?.end ?? 2;
  const near = (x: number, w = 0.006) => (r: { P: number }) => Math.abs(r.P - x) < w;
  const res = {
    kind: `pass-${kind}`, config: perf.config || 'baseline', completed: done && !abort, durationMs: Math.round(tb - ta), storyBehindScrollMs: Math.round(lagMs),
    overall: stats(a, b, ta, tb),
    perScene: sp.map((s, i) => ({ scene: s.id, ...stats(a, b, ta, tb, r => r.scene === i) })),
    handoffs: [{ id: 'earth→desert', P: bound(0) }, { id: 'desert→car', P: bound(2) }].map(h => ({ ...h, ...stats(a, b, ta, tb, near(h.P)) })),
    hitches: all.filter(r => r.dt > 50).map(r => ({ P: +r.P.toFixed(4), scene: sp[r.scene]?.id, ms: +r.dt.toFixed(1), at: Math.round(r.wall) })).slice(0, 60),
  };
  status.running = false; say(abort ? 'stopped' : `pass ${kind} done`); return res;
}

/** Sustained load: the heaviest view (default the car's city overview) kept moving for `minutes`; one row per 10 s window. Phones lower their
 *  clocks when they heat up: the first and last minute are compared. */
export async function soak(minutes = 5, id = 'car-overview') {
  status.running = true; abort = false; const cp = CHECKPOINTS.find(c => c.id === id)!; const P0 = storyP(cp) ?? 0.5;
  const windows: { t: number; fps: number | null; p50: number | null; p95: number | null; dropped: number | null; gpuP50: number | null; heapMB: number | null }[] = [];
  drive(t => ({ P: P0 + 0.015 * Math.sin(2 * Math.PI * t / 6000), via: 'jump' }));
  await until(() => abort || rendererReady(cp.renderer), 90_000); await sleep(1500);
  const n = Math.round(minutes * 6);
  for (let w = 0; w < n && !abort; w++) {
    say(`soak ${cp.label}: ${Math.floor(w / 6)}:${String((w % 6) * 10).padStart(2, '0')} / ${minutes}:00`);
    const a = collector.frame(), ta = performance.now(); await sleep(10_000); const b = collector.frame(), s = stats(a, b, ta, performance.now());
    const g = s.renderers.find(r => r.id === cp.renderer)?.gpuMs as { p50?: number | null } | undefined;
    windows.push({ t: (w + 1) * 10, fps: s.fps, p50: s.frameMs.p50, p95: s.frameMs.p95, dropped: s.droppedPct, gpuP50: g?.p50 ?? null, heapMB: snapshot().memory.slice(-1)[0]?.heapMB ?? null });
    live.items.push(windows[windows.length - 1]); if (w % 3 === 2) live.onItem?.();
  }
  stopDrive();
  const avg = (l: typeof windows) => l.reduce((x, w) => x + (w.fps ?? 0), 0) / Math.max(1, l.length);
  const first = avg(windows.slice(0, 6)), lastMin = avg(windows.slice(-6));
  status.running = false; say(abort ? 'stopped' : 'soak done');
  return { kind: 'soak', config: perf.config || 'baseline', checkpoint: cp.id, minutes, windows, firstMinuteFps: +first.toFixed(1), lastMinuteFps: +lastMin.toFixed(1), degradationPct: +(100 * (1 - lastMin / Math.max(1e-6, first))).toFixed(1) };
}

// ---- isolation matrix: one page load per configuration (creation-time switches need a fresh renderer), state kept in sessionStorage ----
export const MATRIX: Record<string, string[]> = {
  // dpr=0.5: a fixed, very low resolution (adaptiveDpr off): if a scene does not speed up, its cost is not in pixels
  quick: ['', 'dpr=0.5', 'noshadows', 'noaa', 'nodetail', 'noclouds,nosteam,notrails,nofog,noatmo', 'noreflect,noenv', 'cull=all', ''],
  full: ['', 'res=0.5', 'res=0.75', 'dpr=1', 'dpr=0.5', 'noshadows', 'shadowsize=512', 'noaa', 'nodetail', 'nodetail.road', 'nodetail.building', 'nopost', 'noclouds', 'nosteam,notrails', 'nofog,noatmo', 'noreflect', 'noenv', 'inactive=skip', 'cull=all', ''],
};
const MATRIX_KEY = 'arsann-perf-matrix';
type MatrixState = { kind: string; configs: string[]; i: number; cps: string[]; startedAt: string; results: { config: string; at: string; primeMs: number; checkpoints: unknown[]; snapshot: unknown }[] };
const readMatrix = (): MatrixState | null => { try { return JSON.parse(sessionStorage.getItem(MATRIX_KEY) ?? 'null'); } catch { return null; } };
const urlFor = (cfg: string) => { const q = new URLSearchParams(location.search); q.set('hud', '1'); q.set('bench', 'matrix'); if (cfg) q.set('perf', cfg); else q.delete('perf'); return `${location.pathname}?${q}`; };

export function startMatrix(kind: 'quick' | 'full' = 'quick') {
  const st: MatrixState = { kind, configs: MATRIX[kind], i: 0, cps: QUICK, startedAt: new Date().toISOString(), results: [] };
  sessionStorage.setItem(MATRIX_KEY, JSON.stringify(st)); location.href = urlFor(st.configs[0]);
}

/** Called on every page load of a diagnostics build: continues a matrix that is in progress. Returns the finished report at the end. */
export async function resumeMatrix(): Promise<unknown | null> {
  const st = readMatrix(); if (!st || new URLSearchParams(location.search).get('bench') !== 'matrix') return null;
  status.running = true; abort = false;
  say(`matrix ${st.kind} ${st.i + 1}/${st.configs.length}: ${st.configs[st.i] || 'baseline'} — loading`);
  await until(() => abort || earthReady(), 120_000); await sleep(2500); if (abort) return null;
  const primeMs = await prime(st.cps); if (abort) return null;
  const run = await checkpoints(st.cps);
  st.results.push({ config: st.configs[st.i] || 'baseline', at: new Date().toISOString(), primeMs, checkpoints: run.results, snapshot: snapshot() });
  st.i++;
  void upload({ tool: 'ARSANN_PERF_PHASE0', device: device(), errors, matrixInProgress: { kind: st.kind, done: st.i, of: st.configs.length, comparison: compare(st.results), runs: st.results } }, `matrix-${st.kind}_${st.startedAt.replace(/[:.]/g, '-')}`).catch(() => { /* best effort */ });
  if (st.i < st.configs.length) { sessionStorage.setItem(MATRIX_KEY, JSON.stringify(st)); say(`matrix: next ${st.configs[st.i] || 'baseline'}`); await sleep(500); location.href = urlFor(st.configs[st.i]); return null; }
  sessionStorage.removeItem(MATRIX_KEY); status.running = false; say('matrix done');
  return { kind: `matrix-${st.kind}`, startedAt: st.startedAt, finishedAt: new Date().toISOString(), comparison: compare(st.results), runs: st.results };
}

type CpStats = { id: string; valid?: boolean; frames?: number; frameMs?: { mean: number | null; p95: number | null }; fps?: number | null; renderers?: { id: string; gpuMs: { p50?: number | null } }[]; renderer?: string };
/** Each configuration against the first baseline, per checkpoint: change in mean frame time and in GPU time of the checkpoint's renderer.
 *  The last baseline against the first shows drift (heat, caches) over the whole matrix. */
function compare(runs: MatrixState['results']) {
  if (!runs.length) return [];
  const ok = (c?: CpStats) => !!c && c.valid !== false && (c.frames ?? 1) > 0;
  // reference per checkpoint: the first baseline run where that checkpoint was measured properly (else the later, closing baseline)
  const ref = (id: string) => runs.filter(r => r.config === 'baseline').map(r => (r.checkpoints as CpStats[]).find(x => x.id === id)).find(ok);
  return runs.map((r, k) => ({ config: r.config, index: k, checkpoints: (r.checkpoints as CpStats[]).map(c => {
    const b = ref(c.id); if (!ok(c)) return { id: c.id, invalid: true, fps: null, frameMean: null, frameP95: null, deltaFrameMs: null, deltaFramePct: null, gpuP50: null, deltaGpuMs: null }; const g = (s?: CpStats) => s?.renderers?.find(x => x.id === s.renderer)?.gpuMs?.p50 ?? null;
    const dm = c.frameMs?.mean != null && b?.frameMs?.mean != null ? +(c.frameMs.mean - b.frameMs.mean).toFixed(2) : null;
    const gb = g(b), gc = g(c);
    return { id: c.id, fps: c.fps ?? null, frameMean: c.frameMs?.mean ?? null, frameP95: c.frameMs?.p95 ?? null, deltaFrameMs: dm, deltaFramePct: dm != null && b?.frameMs?.mean ? +(100 * dm / b.frameMs.mean).toFixed(1) : null,
      gpuP50: gc, deltaGpuMs: gc != null && gb != null ? +(gc - gb).toFixed(2) : null };
  }) }));
}

// ---- results: kept in memory, sent to the Mac (LAN preview server), copied or downloaded ----
export const results: unknown[] = [];
export function report() { return { tool: 'ARSANN_PERF_PHASE0', device: device(), snapshot: snapshot(), results, inProgress: status.running ? { kind: live.kind, status: status.text, items: live.items } : null, errors }; }
/** `id`: the same run saves into one file on the Mac (overwritten as it grows); without it every send makes a new file. */
export async function upload(body: unknown = report(), id?: string) {
  const d = device(); const name = `${(d.gpu || 'gpu').replace(/[^a-z0-9]+/gi, '-').slice(0, 40)}`;
  const r = await fetch(asset('/__perf') + `?name=${encodeURIComponent(name)}${id ? `&id=${encodeURIComponent(id)}` : ''}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error(`upload ${r.status}`); return (await r.json()) as { file: string };
}
export function download(body: unknown = report()) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(body, null, 1)], { type: 'application/json' })); a.download = `arsann-perf-${Date.now()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 3000);
}
/** Short text summary for pasting into chat (the clipboard API needs https; plain http on the LAN falls back to a selected textarea). */
export function summaryText(body: { results?: unknown[] } = report()) {
  const d = device(); const lines = [`ARSANN perf · ${d.gpu} · ${d.viewport} @${d.dpr} · refresh ${d.refreshIntervalMs} ms · config ${perf.config || 'baseline'}`];
  for (const r of (body.results ?? []) as { kind?: string; results?: (CpStats & { valid?: boolean; label?: string; frameMs?: { p50: number | null; p95: number | null; mean: number | null }; droppedPct?: number })[]; comparison?: { config: string; checkpoints: { id: string; fps: number | null; deltaFramePct: number | null }[] }[] }[]) {
    if (r.results) for (const c of r.results) lines.push(`${c.id.padEnd(22)}${c.valid === false ? ' (PAUSED: not valid)' : ''} fps ${c.fps ?? '-'}  p50 ${c.frameMs?.p50 ?? '-'}  p95 ${c.frameMs?.p95 ?? '-'} ms  gpu ${c.renderers?.find(x => x.id === c.renderer)?.gpuMs?.p50 ?? 'n/a'}  drop ${c.droppedPct ?? '-'}%`);
    if (r.comparison) for (const k of r.comparison) lines.push(`${(k.config || 'baseline').padEnd(34)} ${k.checkpoints.map(c => `${c.id.split('-').pop()}:${c.deltaFramePct ?? 0}%`).join(' ')}`);
  }
  return lines.join('\n');
}
export async function copy(text = summaryText()) {
  try { if (navigator.clipboard && isSecureContext) { await navigator.clipboard.writeText(text); return true; } } catch { /* fall through */ }
  const t = document.createElement('textarea'); t.value = text; t.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;opacity:0'; document.body.appendChild(t); t.focus(); t.select();
  let ok = false; try { ok = document.execCommand('copy'); } catch { /* ignore */ } t.remove(); return ok;
}

export const bench = { live, errors, logError, beginLive, CHECKPOINTS, QUICK, MATRIX, storyP, nearestCheckpoint, measure, prime, checkpoints, pass, soak, startMatrix, resumeMatrix, stop, status, results, report, upload, download, copy, summaryText };
