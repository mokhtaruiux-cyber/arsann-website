'use client';
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { scheduler } from '@/lib/engine/scheduler';
import { overrides, registry, resetOverrides, setOverride, type Overrides } from '@/lib/engine/registry';
import { AMBIENT_REF, REFERENCE_FRAMES } from '@/lib/engine/referenceFrames';

/** ARSANN Studio v0 — development-only engine inspector (master plan §20). Marker for the production-bundle check: ARSANN_STUDIO_V0.
 *  Reads the real engine (scheduler, scene registry, renderers, cameras); never creates a renderer. Toggle with the ` key. */
type Arsann = { progress(): number; jump(P: number): void; splits(): number[] };
const ars = () => (window as unknown as { __arsann?: Arsann }).__arsann;
const tracker = () => window.__gpuTracker;
const URL_FLAGS = ['tier', 'dprmax', 'aa', 'msaa', 'desertdpr', 'desertaa', 'scheduler', 'smooth', 'fmt'];
const RESUME = 'arsann-studio-resume';
const f3 = (v: THREE.Vector3 | THREE.Euler) => [v.x, v.y, v.z].map(n => n.toFixed(3)).join(', ');
const deg = (e: THREE.Euler) => [e.x, e.y, e.z].map(n => THREE.MathUtils.radToDeg(n).toFixed(2)).join('°, ') + '°';
const download = (name: string, data: Blob) => { const a = document.createElement('a'); a.href = URL.createObjectURL(data); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); };
const sceneOf = (P: number, s: number[]) => P < s[0] ? 0 : P < s[1] ? 1 : P < s[2] ? 2 : 3;
const SCENES = ['S1 Earth', 'S2 Dive', 'S3 Heritage', 'S4 Car'];

function cameraInfo(c: THREE.Camera | null | undefined) {
  if (!c) return null; const p = c as THREE.PerspectiveCamera; c.updateMatrixWorld(); const pos = new THREE.Vector3().setFromMatrixPosition(c.matrixWorld); const q = new THREE.Quaternion(); c.getWorldQuaternion(q); const e = new THREE.Euler().setFromQuaternion(q);
  return { position: f3(pos), rotation: deg(e), quaternion: [q.x, q.y, q.z, q.w].map(n => n.toFixed(4)).join(', '), fov: p.fov?.toFixed(2), focalLengthMm: p.getFocalLength?.().toFixed(1), filmGaugeMm: p.filmGauge, aspect: p.aspect?.toFixed(4), near: p.near, far: Math.round(p.far ?? 0), viewOffset: p.view?.enabled ? `${p.view.offsetX.toFixed(1)}, ${p.view.offsetY.toFixed(1)} of ${p.view.fullWidth}×${p.view.fullHeight}` : 'off' };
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
  const config = () => { const a = ars(); const P = a?.progress() ?? 0; const s = a?.splits() ?? [1, 1, 1]; const sc = sceneOf(P, s); const bounds = [0, ...s, 1];
    return { tool: 'ARSANN Studio v0', build: document.querySelector('meta[name="arsann-build"]')?.getAttribute('content') ?? null, url: location.pathname + location.search, viewport: { width: innerWidth, height: innerHeight, dpr: devicePixelRatio },
      progress: { total: +P.toFixed(5), scene: SCENES[sc], local: +((P - bounds[sc]) / (bounds[sc + 1] - bounds[sc])).toFixed(5) }, ambient: { frozen: scheduler.frozen, seconds: +scheduler.ambient().toFixed(4) },
      overrides: { ...overrides }, urlFlags: Object.fromEntries(Object.entries(flags).filter(([, v]) => v)), scenes: registry.list().map(h => ({ id: h.id, camera: cameraInfo(h.camera?.()), info: h.info?.() })) }; };
  const jump = (P: number) => ars()?.jump(Math.min(1, Math.max(0, P)));
  const gotoRef = (id: string) => { const r = REFERENCE_FRAMES.find(x => x.id === id); if (!r) return; scheduler.freeze(AMBIENT_REF); jump(r.P); };
  const capture = () => new Promise<string>(res => { captureReq.current = res; });
  const applyReload = () => { const q = new URLSearchParams(location.search); for (const k of URL_FLAGS) { if (flags[k]) q.set(k, flags[k]); else q.delete(k); } try { sessionStorage.setItem(RESUME, JSON.stringify({ P: ars()?.progress() ?? 0, frozen: scheduler.frozen, ambient: scheduler.ambient() })); } catch { /* ignore */ } location.search = q.toString(); };
  const resetAll = () => { resetOverrides(); scheduler.unfreeze(); const q = new URLSearchParams(location.search); if (URL_FLAGS.some(k => q.has(k))) { URL_FLAGS.forEach(k => q.delete(k)); location.search = q.toString(); } };
  const savePreset = (kind: string) => { try { localStorage.setItem(`studio-preset-${kind}`, JSON.stringify({ overrides: { ...overrides }, urlFlags: flags })); } catch { /* ignore */ } };
  const loadPreset = (kind: string) => { try { const p = JSON.parse(localStorage.getItem(`studio-preset-${kind}`) ?? 'null'); if (!p) return; for (const [k, v] of Object.entries(p.overrides)) if (k !== 'version') setOverride(k as Exclude<keyof Overrides, 'version'>, v as never); setFlags(p.urlFlags); } catch { /* ignore */ } };

  // automation API (harness: scripts/perf/golden.mjs)
  useEffect(() => { (window as unknown as { __studio?: unknown }).__studio = { jump, freeze: (t?: number) => scheduler.freeze(t), run: () => scheduler.unfreeze(), goto: gotoRef, config, capture, setOverride, resetOverrides, hide: () => setOpen(false), show: () => setOpen(true), stats, resetStats, frames: REFERENCE_FRAMES, ambientRef: AMBIENT_REF };
    return () => { delete (window as unknown as { __studio?: unknown }).__studio; }; });

  if (!open) return <button onClick={() => setOpen(true)} style={{ ...S.fab }} title="ARSANN Studio (`)">◧ Studio</button>;
  const a = ars(); const P = a?.progress() ?? 0; const s = a?.splits() ?? [1, 1, 1]; const sc = sceneOf(P, s); const bounds = [0, ...s, 1]; const local = (P - bounds[sc]) / (bounds[sc + 1] - bounds[sc]);
  const st = snap.st; const es = scheduler.stats(); const T = tracker(); const handles = registry.list();
  const ov = overrides;
  return (
    <aside style={S.panel} data-studio="ARSANN_STUDIO_V0" aria-label="ARSANN Studio (development)">
      <header style={S.head}><b>ARSANN Studio v0</b><span style={{ opacity: .6 }}>dev only · ` to hide</span><button style={S.x} onClick={() => setOpen(false)}>×</button></header>

      <details open style={S.sec}><summary style={S.sum}>Scene &amp; timeline</summary>
        <div style={S.row}>{SCENES.map((name, i) => <button key={name} style={{ ...S.btn, ...(i === sc ? S.on : {}) }} onClick={() => jump(bounds[i] + 1e-4)}>{name}</button>)}</div>
        <label style={S.lab}>Story {P.toFixed(4)}<input style={S.range} type="range" min={0} max={1} step={0.0005} value={P} onChange={e => jump(+e.target.value)} /></label>
        <label style={S.lab}>{SCENES[sc]} local {local.toFixed(4)}<input style={S.range} type="range" min={0} max={1} step={0.001} value={local} onChange={e => jump(bounds[sc] + +e.target.value * (bounds[sc + 1] - bounds[sc]))} /></label>
        <div style={S.row}><button style={S.btn} onClick={() => scheduler.frozen ? scheduler.unfreeze() : scheduler.freeze()}>{scheduler.frozen ? '▶ Resume clock' : '⏸ Freeze clock'}</button>
          <span>t = {scheduler.ambient().toFixed(3)} s</span><input style={S.num} value={ambientInput} onChange={e => setAmbientInput(e.target.value)} /><button style={S.btn} onClick={() => scheduler.freeze(+ambientInput)}>Set</button></div>
        <div style={S.row}><select style={S.sel} value={refId} onChange={e => setRefId(e.target.value)}>{REFERENCE_FRAMES.map(r => <option key={r.id} value={r.id}>{r.label} (P {r.P})</option>)}</select><button style={S.btn} onClick={() => gotoRef(refId)}>Go (t={AMBIENT_REF})</button></div>
      </details>

      <details style={S.sec}><summary style={S.sum}>Cameras</summary>
        {handles.filter(h => h.camera).map(h => { const c = cameraInfo(h.camera?.()); const active = es.renderers[h.id]?.lastFrame === scheduler.frame.frame; return <div key={h.id} style={{ marginBottom: 6 }}><b>{h.label}</b>{active && <span style={S.tag}>rendering</span>}{c ? <pre style={S.pre}>{Object.entries(c).map(([k, v]) => `${k}: ${v}`).join('\n')}</pre> : <div>—</div>}</div>; })}
      </details>

      <details style={S.sec}><summary style={S.sum}>Rendering</summary>
        {handles.filter(h => h.renderer).map(h => { const i = h.info?.() ?? {}; return <div key={h.id}><b>{h.label}</b><pre style={S.pre}>{['tier', 'quality', 'pixelRatio', 'canvas', 'actorsReady'].filter(k => k in i).map(k => `${k}: ${String(i[k])}`).join('\n')}</pre></div>; })}
        <div style={S.grid}>{[['tier', ['', 'low', 'medium', 'high']], ['aa', ['', '0', '1']], ['msaa', ['', '0', '2', '4']], ['desertaa', ['', '0', '1']]].map(([k, opts]) => <label key={k as string} style={S.lab}>{k as string}<select style={S.sel} value={flags[k as string]} onChange={e => setFlags(f => ({ ...f, [k as string]: e.target.value }))}>{(opts as string[]).map(o => <option key={o} value={o}>{o || 'production'}</option>)}</select></label>)}
          {['dprmax', 'desertdpr'].map(k => <label key={k} style={S.lab}>{k}<input style={S.num} placeholder="production" value={flags[k]} onChange={e => setFlags(f => ({ ...f, [k]: e.target.value }))} /></label>)}</div>
        <div style={S.row}><button style={S.btn} onClick={applyReload}>Apply &amp; reload (keeps story + clock)</button></div>
        <label style={S.lab}>Earth exposure ×{ov.earthExposure.toFixed(2)}<input style={S.range} type="range" min={0.25} max={2} step={0.01} value={ov.earthExposure} onChange={e => setOverride('earthExposure', +e.target.value)} /></label>
        <label style={S.lab}>Desert exposure ×{ov.desertExposure.toFixed(2)}<input style={S.range} type="range" min={0.25} max={2} step={0.01} value={ov.desertExposure} onChange={e => setOverride('desertExposure', +e.target.value)} /></label>
        <div style={S.row}>{([['earthToneMapping', 'Earth AgX tone map'], ['earthArcs', 'Earth arcs'], ['earthCloudCover', 'Cloud cover'], ['desertFog', 'Desert fog'], ['desertShadows', 'Desert shadows']] as const).map(([k, l]) => <label key={k} style={S.chk}><input type="checkbox" checked={ov[k] as boolean} onChange={e => setOverride(k, e.target.checked)} />{l}</label>)}</div>
        <div style={S.row}><button style={S.btn} onClick={resetAll}>Reset to production defaults</button></div>
      </details>

      <details open style={S.sec}><summary style={S.sum}>Performance (Studio adds overhead: benchmark production builds)</summary>
        <canvas ref={graph} width={320} height={56} style={{ width: '100%', height: 56, background: '#111' }} />
        {st && <div>FPS {st.fps} · p50 {st.p50} · p95 {st.p95} · p99 {st.p99} · worst {st.worst} ms · &gt;34 ms: {st.over34} · &gt;50 ms: {st.over50} <button style={S.mini} onClick={resetStats}>reset</button></div>}
        <pre style={S.pre}>{[`active scene: ${SCENES[sc]} · renders this frame: ${Object.entries(es.renderers).filter(([, r]) => r.lastFrame === scheduler.frame.frame).map(([k]) => k).join(', ') || '—'}`,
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

const S: Record<string, React.CSSProperties> = {
  panel: { position: 'fixed', top: 8, right: 8, zIndex: 5000, width: 360, maxHeight: '94vh', overflow: 'auto', background: 'rgba(14,14,12,.94)', color: '#e8e4d8', font: '11px/1.4 ui-monospace, SFMono-Regular, Menlo, monospace', border: '1px solid #3a3a33', borderRadius: 6, padding: 8, boxShadow: '0 8px 30px rgba(0,0,0,.5)' },
  head: { display: 'flex', gap: 8, alignItems: 'center', marginBottom: 6 }, x: { marginLeft: 'auto', background: 'none', color: '#e8e4d8', border: 0, fontSize: 16, cursor: 'pointer' },
  sec: { borderTop: '1px solid #2c2c27', padding: '6px 0' }, sum: { cursor: 'pointer', fontWeight: 700, color: '#d8c79a' },
  row: { display: 'flex', flexWrap: 'wrap', gap: 4, alignItems: 'center', margin: '4px 0' }, grid: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 4 },
  btn: { background: '#2a2a24', color: '#e8e4d8', border: '1px solid #4a4a40', borderRadius: 3, padding: '2px 6px', cursor: 'pointer', font: 'inherit' }, on: { background: '#6b5a2a', borderColor: '#c8a64a' },
  mini: { background: 'none', color: '#d8c79a', border: 0, cursor: 'pointer', font: 'inherit', textDecoration: 'underline' },
  lab: { display: 'flex', flexDirection: 'column', gap: 2, margin: '4px 0' }, range: { width: '100%' }, num: { width: 70, background: '#1d1d19', color: '#e8e4d8', border: '1px solid #4a4a40', font: 'inherit' },
  sel: { background: '#1d1d19', color: '#e8e4d8', border: '1px solid #4a4a40', font: 'inherit' }, chk: { display: 'inline-flex', gap: 3, alignItems: 'center', marginRight: 6 },
  pre: { margin: '2px 0 6px', whiteSpace: 'pre-wrap', wordBreak: 'break-word', background: '#191915', padding: 4, borderRadius: 3 }, tag: { marginLeft: 6, color: '#7fd39a' },
  fab: { position: 'fixed', top: 8, right: 8, zIndex: 5000, background: 'rgba(14,14,12,.9)', color: '#e8e4d8', border: '1px solid #3a3a33', borderRadius: 4, font: '11px ui-monospace, monospace', padding: '4px 8px', cursor: 'pointer' },
};
