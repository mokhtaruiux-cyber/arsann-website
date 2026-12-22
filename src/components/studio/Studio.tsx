'use client';
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { scheduler } from '@/lib/engine/scheduler';
import { overrides, registry, resetOverrides, setOverride, touchOverrides, type Overrides } from '@/lib/engine/registry';
import { AMBIENT_REF, REFERENCE_FRAMES } from '@/lib/engine/referenceFrames';
import { STORY } from '@/lib/story/scenes';
import { storyNav } from '@/lib/story/nav';
import { backendFor, backendReason, filmOnly } from '@/lib/engine/backend';
import { presentation } from '@/lib/engine/presentation';
import { CITY, cityScene, hasFilm } from '@/lib/film/city';
import { libraryHandles, libraryStats } from '@/lib/materials/library';
import { StudioMaterials } from './StudioMaterials';

/** ARSANN Studio v1 — development-only engine inspector (master plan §20, §49.1 step 0b; docs/STUDIO.md). Marker for the production-bundle
 *  check (kept from v0 so the check stays the same): ARSANN_STUDIO_V0.
 *  Reads the real engine (scheduler, scene registry, renderers, cameras, the story's spans, the backends); never creates a renderer.
 *  v1 (ARS-199): every scene of the story (01-17; the off ones with `npm run dev:studio:all`), how each one is drawn (live, film, still)
 *  and why, the film frame budget, the car world's look controls, and the desert's renderer and camera. Toggle with the ` key. */
type Arsann = { progress(): number; jump(P: number): void; splits(): number[] };
type Span = { id: string; start: number; end: number };
type FilmStats = { bitmapMB?: number; drawn?: number; variant?: string; broken?: boolean };
type Chain = { stats(): { cur: string | null; shown: string | null; ready: string[]; films: Record<string, FilmStats> } };
const ars = () => (window as unknown as { __arsann?: Arsann }).__arsann;
const tracker = () => window.__gpuTracker;
const URL_FLAGS = ['tier', 'dprmax', 'aa', 'msaa', 'desertdpr', 'desertaa', 'scheduler', 'smooth', 'fmt', 'film', 'quality'];
const RESUME = 'arsann-studio-resume';
const f3 = (v: THREE.Vector3 | THREE.Euler) => [v.x, v.y, v.z].map(n => n.toFixed(3)).join(', ');
const deg = (e: THREE.Euler) => [e.x, e.y, e.z].map(n => THREE.MathUtils.radToDeg(n).toFixed(2)).join('°, ') + '°';
const download = (name: string, data: Blob) => { const a = document.createElement('a'); a.href = URL.createObjectURL(data); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); };
const num = (i: number) => String(i + 1).padStart(2, '0');
/** the story's scenes with their number (01-17) and, when live in this build, their span of the story */
const scenes = () => STORY.map((s, i) => ({ id: s.id, n: num(i), title: s.title.en, span: storyNav.spans.find(x => x.id === s.id) as Span | undefined }));
const sceneAt = (P: number) => { const all = scenes().filter(s => s.span); return all.find(s => P < s.span!.end || s.span!.end === 1) ?? all[0]; };

function cameraInfo(c: THREE.Camera | null | undefined) {
  if (!c) return null; const p = c as THREE.PerspectiveCamera; c.updateMatrixWorld(); const pos = new THREE.Vector3().setFromMatrixPosition(c.matrixWorld); const q = new THREE.Quaternion(); c.getWorldQuaternion(q); const e = new THREE.Euler().setFromQuaternion(q);
  return { position: f3(pos), rotation: deg(e), quaternion: [q.x, q.y, q.z, q.w].map(n => n.toFixed(4)).join(', '), fov: p.fov?.toFixed(2), focalLengthMm: p.getFocalLength?.().toFixed(1), filmGaugeMm: p.filmGauge, aspect: p.aspect?.toFixed(4), near: p.near, far: Math.round(p.far ?? 0), viewOffset: p.view?.enabled ? `${p.view.offsetX.toFixed(1)}, ${p.view.offsetY.toFixed(1)} of ${p.view.fullWidth}×${p.view.fullHeight}` : 'off' };
}

/** How a scene is drawn in this visit, and why (the same rules as lib/engine/backend.ts and lib/film/cityChain.ts) */
function drawnBy(id: string): { how: string; why: string } { const d = drawnRaw(id); return { how: d.how === 'realtime' ? 'live' : d.how, why: d.why }; }
function drawnRaw(id: string): { how: string; why: string } {
  if (id === 'earth' || id === 'scale') return { how: 'live', why: 'the Earth canvas (always live)' };
  if (id === 'landing' || id === 'horse') return { how: backendFor('desert'), why: backendReason('desert') };
  if (id === 'car') return { how: backendFor('s04'), why: backendReason('s04') };
  // Scenes 05-17: the live car world, unless Scene 04 is film only (then the city chain: each scene's film, or its stills)
  const i = cityScene(id), seg = i >= 0 ? CITY[i] : null;
  if (backendFor('s04') === 'realtime' || !filmOnly()) return { how: 'live', why: 'the car world (one camera path from Scene 04)' };
  if (backendFor('s04') === 'still') return { how: 'still', why: `${seg?.id ?? '—'} still pictures (no film and no WebGL)` };
  const chain = (window as unknown as { __city?: Chain }).__city, f = seg ? chain?.stats().films[seg.id] : undefined;
  return seg && hasFilm(seg.id) && !f?.broken ? { how: 'film', why: `${seg.id} film${f?.variant ? ` (${f.variant})` : ''}` } : { how: 'still', why: `${seg?.id ?? '—'} still pictures (no film for this scene here)` };
}
/** decoded film frames held now, against the shared budget (?filmmem, 48 MB) */
function filmMemory() {
  const w = window as unknown as { __city?: Chain; __film?: { stats(): FilmStats } | null }; let mb = 0; const parts: string[] = [];
  const chain = w.__city?.stats(); if (chain) for (const [k, f] of Object.entries(chain.films)) { mb += f.bitmapMB ?? 0; parts.push(`${k} ${f.bitmapMB ?? 0}`); }
  else if (w.__film) { const f = w.__film.stats(); mb += f.bitmapMB ?? 0; parts.push(`film ${f.bitmapMB ?? 0}`); }
  const budget = Number(new URLSearchParams(location.search).get('filmmem')) || 48;
  return parts.length ? `${mb.toFixed(1)} of ${budget} MB (${parts.join(' · ')})` : 'no film player in this visit';
}

type Snap = { st: null | { fps: string; p50: string; p95: string; p99: string; worst: string; over34: number; over50: number; samples: number }; measures: { name: string; ms: number }[] };
function computeStats(buf: Float32Array, count: number, longs: { over34: number; over50: number; worst: number }): Snap['st'] {
  const k = Math.min(count, 600); if (!k) return null; const a = Array.from(buf.slice(0, k)).sort((x, y) => x - y); const q = (p: number) => a[Math.min(k - 1, Math.floor(k * p))]; const mean = a.reduce((s, v) => s + v, 0) / k;
  return { fps: (1000 / mean).toFixed(1), p50: q(.5).toFixed(1), p95: q(.95).toFixed(1), p99: q(.99).toFixed(1), worst: longs.worst.toFixed(1), over34: longs.over34, over50: longs.over50, samples: k };
}
function drawGraph(c: HTMLCanvasElement | null, buf: Float32Array, count: number) {
  if (!c) return; const g = c.getContext('2d'); if (!g) return; const W = c.width, H = c.height; g.clearRect(0, 0, W, H); const k = Math.min(count, 240);
  g.strokeStyle = '#555'; for (const ms of [16.7, 33.3]) { const y = H - ms / 50 * H; g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
  for (let i = 0; i < k; i++) { const v = buf[(count - k + i) % 600]; const h = Math.min(H, v / 50 * H); g.fillStyle = v > 34 ? '#ff5a4a' : v > 20 ? '#f2b84b' : '#7fd39a'; g.fillRect(i * (W / 240), H - h, Math.max(1, W / 240 - .5), h); }
}

export function Studio() {
  const [open, setOpen] = useState(() => { try { return localStorage.getItem('studio-open') !== '0'; } catch { return true; } });
  const openRef = useRef(open); const [snap, setSnap] = useState<Snap>({ st: null, measures: [] });
  const buf = useRef(new Float32Array(600)); const n = useRef(0); const lastWall = useRef(0); const longs = useRef({ over34: 0, over50: 0, worst: 0 });
  const graph = useRef<HTMLCanvasElement>(null); const measures = useRef<{ name: string; ms: number }[]>([]);
  const [ambientInput, setAmbientInput] = useState(String(AMBIENT_REF)); const [refId, setRefId] = useState(REFERENCE_FRAMES[0].id);
  const [flags, setFlags] = useState(() => { const q = new URLSearchParams(location.search); return Object.fromEntries(URL_FLAGS.map(k => [k, q.get(k) ?? ''])); });
  const captureReq = useRef<null | ((url: string) => void)>(null);

  useEffect(() => { openRef.current = open; try { localStorage.setItem('studio-open', open ? '1' : '0'); } catch { /* storage blocked */ } }, [open]);
  useEffect(() => scheduler.add('post', f => {
    if (captureReq.current) { const r = registry.list().find(h => h.renderer && scheduler.stats().renderers[h.id]?.lastFrame === f.frame); const c = r?.renderer?.domElement; if (c) { captureReq.current(c.toDataURL('image/png')); captureReq.current = null; } }
    if (!openRef.current) { lastWall.current = 0; return; }
    const d = lastWall.current ? f.wall - lastWall.current : 0; lastWall.current = f.wall; if (!d) return;
    buf.current[n.current++ % 600] = d; if (d > 34) longs.current.over34++; if (d > 50) longs.current.over50++; if (d > longs.current.worst) longs.current.worst = d;
  }, 90, 'studio'), []);
  useEffect(() => { if (typeof PerformanceObserver === 'undefined') return; const o = new PerformanceObserver(l => { for (const e of l.getEntries()) if (e.name.startsWith('arsann:')) { measures.current.push({ name: e.name.slice(7), ms: +e.duration.toFixed(1) }); if (measures.current.length > 40) measures.current.shift(); } }); try { o.observe({ type: 'measure', buffered: true }); } catch { /* unsupported */ } return () => o.disconnect(); }, []);
  useEffect(() => { const id = setInterval(() => { if (!openRef.current) return; setSnap({ st: computeStats(buf.current, n.current, longs.current), measures: measures.current.slice(-12) }); drawGraph(graph.current, buf.current, n.current); }, 250); return () => clearInterval(id); }, []);
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === '`') setOpen(o => !o); }; addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, []);
  // resume after an "apply & reload"
  useEffect(() => { let raw: string | null = null; try { raw = sessionStorage.getItem(RESUME); sessionStorage.removeItem(RESUME); } catch { /* ignore */ } if (!raw) return; const r = JSON.parse(raw) as { P: number; frozen: boolean; ambient: number };
    const id = setInterval(() => { if (ars() && !document.querySelector('.arsann-loader')) { clearInterval(id); ars()!.jump(r.P); if (r.frozen) scheduler.freeze(r.ambient); } }, 200); return () => clearInterval(id); }, []);

  const stats = () => computeStats(buf.current, n.current, longs.current);
  const resetStats = () => { n.current = 0; longs.current = { over34: 0, over50: 0, worst: 0 }; scheduler.resetStats(); };
  const config = () => { const P = ars()?.progress() ?? 0; const s = sceneAt(P); const local = s?.span ? (P - s.span.start) / (s.span.end - s.span.start) : 0; const p = presentation();
    return { tool: 'ARSANN Studio v1', build: document.querySelector('meta[name="arsann-build"]')?.getAttribute('content') ?? null, url: location.pathname + location.search, viewport: { width: innerWidth, height: innerHeight, dpr: devicePixelRatio },
      progress: { total: +P.toFixed(5), scene: s ? `${s.n} ${s.id}` : null, local: +local.toFixed(5) }, ambient: { frozen: scheduler.frozen, seconds: +scheduler.ambient().toFixed(4) },
      presentation: p ? { config: p.config, desert: p.desert, city: p.city, why: p.why } : null, drawnBy: s ? drawnBy(s.id) : null, filmMemory: filmMemory(),
      materials: { ...libraryStats(), attached: libraryHandles().map(h => ({ material: h.material.name, library: h.id, ready: h.ready, ...h.options })) },
      overrides: { ...overrides }, urlFlags: Object.fromEntries(Object.entries(flags).filter(([, v]) => v)), scenes: registry.list().map(h => ({ id: h.id, camera: cameraInfo(h.camera?.()), info: h.info?.() })) }; };
  const jump = (P: number) => ars()?.jump(Math.min(1, Math.max(0, P)));
  const gotoRef = (id: string) => { const r = REFERENCE_FRAMES.find(x => x.id === id); if (!r) return; scheduler.freeze(AMBIENT_REF); jump(r.P); };
  // the next drawn WebGL frame; asks the scenes to draw (the car world draws only when something changed: a still view would never come)
  const capture = () => new Promise<string>(res => { captureReq.current = res; touchOverrides(); });
  const applyReload = () => { const q = new URLSearchParams(location.search); for (const k of URL_FLAGS) { if (flags[k]) q.set(k, flags[k]); else q.delete(k); } try { sessionStorage.setItem(RESUME, JSON.stringify({ P: ars()?.progress() ?? 0, frozen: scheduler.frozen, ambient: scheduler.ambient() })); } catch { /* ignore */ } location.search = q.toString(); };
  const resetAll = () => { resetOverrides(); scheduler.unfreeze(); const q = new URLSearchParams(location.search); if (URL_FLAGS.some(k => q.has(k))) { URL_FLAGS.forEach(k => q.delete(k)); location.search = q.toString(); } };
  const savePreset = (kind: string) => { try { localStorage.setItem(`studio-preset-${kind}`, JSON.stringify({ overrides: { ...overrides }, urlFlags: flags })); } catch { /* ignore */ } };
  const loadPreset = (kind: string) => { try { const p = JSON.parse(localStorage.getItem(`studio-preset-${kind}`) ?? 'null'); if (!p) return; for (const [k, v] of Object.entries(p.overrides)) if (k !== 'version' && k in overrides) setOverride(k as Exclude<keyof Overrides, 'version'>, v as never); setFlags(f => ({ ...f, ...p.urlFlags })); } catch { /* ignore */ } };
  const gotoScene = (id: string) => { const s = storyNav.spans.find(x => x.id === id); if (s) jump(s.start + 1e-4); };

  // automation API (harness: scripts/perf/golden.mjs). v1 adds scenes() and drawnBy(); the v0 calls are unchanged.
  useEffect(() => { (window as unknown as { __studio?: unknown }).__studio = { version: 1, jump, freeze: (t?: number) => scheduler.freeze(t), run: () => scheduler.unfreeze(), goto: gotoRef, gotoScene, config, capture, setOverride, resetOverrides, hide: () => setOpen(false), show: () => setOpen(true), stats, resetStats, frames: REFERENCE_FRAMES, ambientRef: AMBIENT_REF,
      materials: () => ({ ...libraryStats(), handles: libraryHandles() }), scenes: () => scenes().map(s => ({ id: s.id, n: s.n, title: s.title, live: !!s.span, start: s.span?.start ?? null, end: s.span?.end ?? null, drawnBy: s.span ? drawnBy(s.id) : null })), drawnBy };
    return () => { delete (window as unknown as { __studio?: unknown }).__studio; }; });

  if (!open) return <button onClick={() => setOpen(true)} style={{ ...S.fab }} title="ARSANN Studio (`)">◧ Studio</button>;
  const P = ars()?.progress() ?? 0; const all = scenes(); const cur = sceneAt(P); const sp = cur?.span; const local = sp ? (P - sp.start) / (sp.end - sp.start) : 0;
  const st = snap.st; const es = scheduler.stats(); const T = tracker(); const handles = registry.list();
  const ov = overrides; const pres = presentation(); const offCount = all.filter(s => !s.span).length;
  const follow = (k: 'carNight' | 'carDusk', label: string) => <div style={S.row}><label style={S.chk}><input type="checkbox" checked={ov[k] < 0} onChange={e => setOverride(k, e.target.checked ? -1 : 0)} />{label}: as the film</label>
    {ov[k] >= 0 && <input style={{ ...S.range, width: 150 }} type="range" min={0} max={1} step={0.01} value={ov[k]} onChange={e => setOverride(k, +e.target.value)} />}{ov[k] >= 0 && <span>{ov[k].toFixed(2)}</span>}</div>;
  return (
    <aside style={S.panel} data-studio="ARSANN_STUDIO_V0" aria-label="ARSANN Studio (development)">
      <header style={S.head}><b>ARSANN Studio v1</b><span style={{ opacity: .6 }}>dev only · ` to hide</span><button style={S.x} onClick={() => setOpen(false)}>×</button></header>

      <details open style={S.sec}><summary style={S.sum}>Scene &amp; timeline</summary>
        <div style={S.row}>{all.map(s => <button key={s.id} disabled={!s.span} title={`${s.n} ${s.title}${s.span ? '' : ' (off in this build: npm run dev:studio:all)'}`} style={{ ...S.btn, ...(s.id === cur?.id ? S.on : {}), ...(s.span ? {} : S.off) }} onClick={() => gotoScene(s.id)}>{s.n}</button>)}</div>
        <div><b>{cur ? `${cur.n} ${cur.title}` : '—'}</b>{offCount > 0 && <span style={{ opacity: .6 }}> · {offCount} scenes off in this build</span>}</div>
        <label style={S.lab}>Story {P.toFixed(4)}<input style={S.range} type="range" min={0} max={1} step={0.0005} value={P} onChange={e => jump(+e.target.value)} /></label>
        {sp && <label style={S.lab}>Scene {cur!.n} local {local.toFixed(4)}<input style={S.range} type="range" min={0} max={1} step={0.001} value={local} onChange={e => jump(sp.start + +e.target.value * (sp.end - sp.start))} /></label>}
        <div style={S.row}><button style={S.btn} onClick={() => scheduler.frozen ? scheduler.unfreeze() : scheduler.freeze()}>{scheduler.frozen ? '▶ Resume clock' : '⏸ Freeze clock'}</button>
          <span>t = {scheduler.ambient().toFixed(3)} s</span><input style={S.num} value={ambientInput} onChange={e => setAmbientInput(e.target.value)} /><button style={S.btn} onClick={() => scheduler.freeze(+ambientInput)}>Set</button></div>
        <div style={S.row}><select style={S.sel} value={refId} onChange={e => setRefId(e.target.value)}>{REFERENCE_FRAMES.map(r => <option key={r.id} value={r.id}>{r.label} (P {r.P.toFixed(4)})</option>)}</select><button style={S.btn} onClick={() => gotoRef(refId)}>Go (t={AMBIENT_REF})</button></div>
      </details>

      <details open style={S.sec}><summary style={S.sum}>How each scene is drawn</summary>
        <div>Configuration {pres ? <b>{pres.config}</b> : '…'} {pres && <span style={{ opacity: .75 }}>· desert {pres.desert} · city {pres.city} · {pres.why}</span>}</div>
        <div style={S.table}>{all.filter(s => s.span).map(s => { const d = drawnBy(s.id); return <div key={s.id} style={{ display: 'contents' }}>
          <span style={s.id === cur?.id ? { color: '#d8c79a', fontWeight: 700 } : undefined}>{s.n} {s.id}</span><span style={{ color: HOW[d.how] ?? '#e8e4d8' }}>{d.how}</span><span style={S.why} title={d.why}>{d.why}</span></div>; })}</div>
        <div>Decoded film frames: {filmMemory()}</div>
      </details>

      <details style={S.sec}><summary style={S.sum}>Cameras</summary>
        {handles.filter(h => h.camera).map(h => { const c = cameraInfo(h.camera?.()); const active = es.renderers[h.id]?.lastFrame === scheduler.frame.frame; return <div key={h.id} style={{ marginBottom: 6 }}><b>{h.label}</b>{active && <span style={S.tag}>rendering</span>}{c ? <pre style={S.pre}>{Object.entries(c).map(([k, v]) => `${k}: ${v}`).join('\n')}</pre> : <div>—</div>}</div>; })}
      </details>

      <details style={S.sec}><summary style={S.sum}>Rendering</summary>
        {handles.filter(h => h.renderer).map(h => { const i = h.info?.() ?? {}; return <div key={h.id}><b>{h.label}</b><pre style={S.pre}>{['tier', 'quality', 'pixelRatio', 'canvas', 'actorsReady'].filter(k => k in i).map(k => `${k}: ${String(i[k])}`).join('\n')}</pre></div>; })}
        <div style={S.grid}>{[['tier', ['', 'low', 'medium', 'high']], ['quality', ['', 'auto', 'ultra', 'high', 'medium', 'low']], ['aa', ['', '0', '1']], ['msaa', ['', '0', '2', '4']], ['desertaa', ['', '0', '1']], ['film', ['', 'A', 'B', 'C']]].map(([k, opts]) => <label key={k as string} style={S.lab}>{k as string}<select style={S.sel} value={flags[k as string]} onChange={e => setFlags(f => ({ ...f, [k as string]: e.target.value }))}>{(opts as string[]).map(o => <option key={o} value={o}>{o || 'production'}</option>)}</select></label>)}
          {['dprmax', 'desertdpr'].map(k => <label key={k} style={S.lab}>{k}<input style={S.num} placeholder="production" value={flags[k]} onChange={e => setFlags(f => ({ ...f, [k]: e.target.value }))} /></label>)}</div>
        <div style={S.row}><button style={S.btn} onClick={applyReload}>Apply &amp; reload (keeps story + clock)</button></div>
        <label style={S.lab}>Earth exposure ×{ov.earthExposure.toFixed(2)}<input style={S.range} type="range" min={0.25} max={2} step={0.01} value={ov.earthExposure} onChange={e => setOverride('earthExposure', +e.target.value)} /></label>
        <label style={S.lab}>Desert exposure ×{ov.desertExposure.toFixed(2)}<input style={S.range} type="range" min={0.25} max={2} step={0.01} value={ov.desertExposure} onChange={e => setOverride('desertExposure', +e.target.value)} /></label>
        <div style={S.row}>{([['earthToneMapping', 'Earth AgX tone map'], ['earthArcs', 'Earth arcs'], ['earthCloudCover', 'Cloud cover'], ['desertFog', 'Desert fog'], ['desertShadows', 'Desert shadows']] as const).map(([k, l]) => <label key={k} style={S.chk}><input type="checkbox" checked={ov[k] as boolean} onChange={e => setOverride(k, e.target.checked)} />{l}</label>)}</div>
        <b>Car world (Scenes 04-17)</b>
        <label style={S.lab}>Car world exposure ×{ov.carExposure.toFixed(2)}<input style={S.range} type="range" min={0.25} max={2} step={0.01} value={ov.carExposure} onChange={e => setOverride('carExposure', +e.target.value)} /></label>
        <div style={S.row}><label style={S.chk}><input type="checkbox" checked={ov.carFog} onChange={e => setOverride('carFog', e.target.checked)} />Car world haze</label></div>
        {follow('carNight', 'Night (Scene 12)')}{follow('carDusk', 'Dusk (Scene 16)')}
        <div style={{ opacity: .7 }}>Night and dusk apply where the world includes Scene 12 (the night layer is built with it).</div>
        <div style={S.row}><button style={S.btn} onClick={resetAll}>Reset to production defaults</button></div>
      </details>

      <details style={S.sec}><summary style={S.sum}>Materials library (?p12=-materials: off)</summary><StudioMaterials capture={capture} S={S} /></details>

      <details open style={S.sec}><summary style={S.sum}>Performance (Studio adds overhead: benchmark production builds)</summary>
        <canvas ref={graph} width={320} height={56} style={{ width: '100%', height: 56, background: '#111' }} />
        {st && <div>FPS {st.fps} · p50 {st.p50} · p95 {st.p95} · p99 {st.p99} · worst {st.worst} ms · &gt;34 ms: {st.over34} · &gt;50 ms: {st.over50} <button style={S.mini} onClick={resetStats}>reset</button></div>}
        <pre style={S.pre}>{[`active scene: ${cur ? `${cur.n} ${cur.id}` : '—'} · renders this frame: ${Object.entries(es.renderers).filter(([, r]) => r.lastFrame === scheduler.frame.frame).map(([k]) => k).join(', ') || '—'}`,
          ...handles.filter(h => h.renderer).map(h => { const i = h.info?.() ?? {}; return `${h.id}: draws ${i.drawCalls} · tris ${i.triangles} · programs ${i.programs} · textures ${i.textures} · geometries ${i.geometries}`; }),
          ...handles.filter(h => !h.renderer).map(h => `${h.id}: ${JSON.stringify(h.info?.())}`),
          `WebGL contexts created: ${T?.contexts ?? '?'} (incl. boot probe) · lost: ${T?.lost ?? '?'}`,
          `GPU allocations (est.): ${T ? Object.entries(T.mem()).map(([k, v]) => `${k} ${v} MB`).join(' · ') || '—' : 'tracker off'}`,
          `texture upload time (total): ${T ? T.uploadMs.toFixed(0) : '?'} ms · JS heap: ${(performance as unknown as { memory?: { usedJSHeapSize: number } }).memory ? ((performance as unknown as { memory: { usedJSHeapSize: number } }).memory.usedJSHeapSize / 1048576).toFixed(1) + ' MB' : 'n/a'}`,
          `scheduler: ${es.frames} frames · phase ms ${Object.entries(es.phaseMs).map(([k, v]) => `${k} ${v.toFixed(2)}`).join(' · ')}`,
          `renders/skips: ${Object.entries(es.renderers).map(([k, r]) => `${k} ${r.renders}/${r.skipped}${r.duplicate ? ` dup ${r.duplicate}` : ''}`).join(' · ')}`].join('\n')}</pre>
        <b>Shader programs linked (latest)</b><pre style={S.pre}>{(T?.links ?? []).slice(-8).map(l => `#${l.frame} ctx${l.ctx} ${l.name}`).join('\n') || '—'}</pre>
        <b>Preparation events (arsann:* measures)</b><pre style={S.pre}>{snap.measures.map(m => `${m.name}: ${m.ms} ms`).join('\n') || '—'}</pre>
      </details>

      <details style={S.sec}><summary style={S.sum}>Capture &amp; presets</summary>
        <div style={S.row}><button style={S.btn} onClick={async () => download(`arsann_P${(ars()?.progress() ?? 0).toFixed(4)}_t${scheduler.ambient().toFixed(2)}.png`, await (await fetch(await capture())).blob())}>Capture WebGL PNG</button>
          <button style={S.btn} onClick={() => download(`arsann_config_P${(ars()?.progress() ?? 0).toFixed(4)}.json`, new Blob([JSON.stringify(config(), null, 2)], { type: 'application/json' }))}>Export config JSON</button></div>
        <div style={S.row}>{['desktop', 'mobile'].map(k => <span key={k}><button style={S.btn} onClick={() => savePreset(k)}>Save {k}</button><button style={S.btn} onClick={() => loadPreset(k)}>Load {k}</button></span>)}</div>
        <div style={{ opacity: .7 }}>Full-page deterministic frames: node scripts/perf/golden.mjs &lt;url&gt; &lt;label&gt;. Presets stay in this browser; commit an exported JSON to adopt settings — nothing reaches production automatically.</div>
      </details>
    </aside>
  );
}

const HOW: Record<string, string> = { live: '#7fd39a', film: '#f2b84b', still: '#9a9a90' };
const S: Record<string, React.CSSProperties> = {
  panel: { position: 'fixed', top: 8, right: 8, zIndex: 5000, width: 380, maxHeight: '94vh', overflow: 'auto', background: 'rgba(14,14,12,.94)', color: '#e8e4d8', font: '11px/1.4 ui-monospace, SFMono-Regular, Menlo, monospace', border: '1px solid #3a3a33', borderRadius: 6, padding: 8, boxShadow: '0 8px 30px rgba(0,0,0,.5)' },
  head: { display: 'flex', gap: 8, alignItems: 'center', marginBottom: 6 }, x: { marginLeft: 'auto', background: 'none', color: '#e8e4d8', border: 0, fontSize: 16, cursor: 'pointer' },
  sec: { borderTop: '1px solid #2c2c27', padding: '6px 0' }, sum: { cursor: 'pointer', fontWeight: 700, color: '#d8c79a' },
  row: { display: 'flex', flexWrap: 'wrap', gap: 4, alignItems: 'center', margin: '4px 0' }, grid: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 4 },
  btn: { background: '#2a2a24', color: '#e8e4d8', border: '1px solid #4a4a40', borderRadius: 3, padding: '2px 6px', cursor: 'pointer', font: 'inherit' }, on: { background: '#6b5a2a', border: '1px solid #c8a64a' }, off: { opacity: .35, cursor: 'not-allowed' },
  mini: { background: 'none', color: '#d8c79a', border: 0, cursor: 'pointer', font: 'inherit', textDecoration: 'underline' },
  lab: { display: 'flex', flexDirection: 'column', gap: 2, margin: '4px 0' }, range: { width: '100%' }, num: { width: 70, background: '#1d1d19', color: '#e8e4d8', border: '1px solid #4a4a40', font: 'inherit' },
  sel: { background: '#1d1d19', color: '#e8e4d8', border: '1px solid #4a4a40', font: 'inherit', maxWidth: '100%' }, chk: { display: 'inline-flex', gap: 3, alignItems: 'center', marginRight: 6 },
  pre: { margin: '2px 0 6px', whiteSpace: 'pre-wrap', wordBreak: 'break-word', background: '#191915', padding: 4, borderRadius: 3 }, tag: { marginLeft: 6, color: '#7fd39a' },
  table: { display: 'grid', gridTemplateColumns: 'auto auto 1fr', columnGap: 8, background: '#191915', padding: 4, borderRadius: 3, margin: '2px 0 6px' }, why: { opacity: .7, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' },
  fab: { position: 'fixed', top: 8, right: 8, zIndex: 5000, background: 'rgba(14,14,12,.9)', color: '#e8e4d8', border: '1px solid #3a3a33', borderRadius: 4, font: '11px ui-monospace, monospace', padding: '4px 8px', cursor: 'pointer' },
};
