'use client';
import { useEffect, useState, type CSSProperties } from 'react';
import type * as THREE from 'three';
import { registry, touchOverrides } from '@/lib/engine/registry';
import { attachLibrary, libraryHandles, libraryManifest, libraryStats, type LibraryHandle, type LibraryManifest } from '@/lib/materials/library';

/** ARS-199 (Studio v1, master plan §49.1 step 0c W4): the materials library side by side. Lists every material with a library material
 *  attached (?p12=+materials attaches CAR_LOOK's at the car world's build), tries any library material on any car-world material, switches
 *  A (as published) and B (with the library material) instantly, and captures both as PNGs. Nothing here reaches production: an adopted
 *  choice goes into lib/materials/carLook.ts after the owner's approval. */
type Car = { scene: THREE.Scene; renderer: THREE.WebGLRenderer };
const car = () => (window as unknown as { __car?: Car }).__car;
const carMaterials = () => { const c = car(); if (!c) return [] as THREE.MeshStandardMaterial[]; const out = new Set<THREE.MeshStandardMaterial>();
  c.scene.traverse(o => { const ms = (o as THREE.Mesh).material; if (!ms) return; for (const m of Array.isArray(ms) ? ms : [ms]) { const s = m as THREE.MeshStandardMaterial; if (s.isMeshStandardMaterial && !s.transparent && s.name && !/^palette/.test(s.name)) out.add(s); } });
  return [...out].sort((a, b) => a.name.localeCompare(b.name)); };
const wait = (ms: number) => new Promise(r => setTimeout(r, ms));

export function StudioMaterials({ capture, S }: { capture: () => Promise<string>; S: Record<string, CSSProperties> }) {
  const [man, setMan] = useState<LibraryManifest | null | undefined>(undefined);
  const [, setTick] = useState(0); const redraw = () => { touchOverrides(); setTick(t => t + 1); };
  const [target, setTarget] = useState(''); const [lib, setLib] = useState('');
  useEffect(() => { void libraryManifest().then(m => { setMan(m); if (m) setLib(Object.keys(m.materials)[0] ?? ''); }); }, []);
  useEffect(() => { const id = setInterval(() => setTick(t => t + 1), 1000); return () => clearInterval(id); }, []);
  if (man === undefined) return <div>Reading public/materials/manifest.json…</div>;
  if (!man) return <div>No library files in this build: run <code>npm run materials</code> (writes public/materials, ignored by git).</div>;
  const st = libraryStats(); const mats = carMaterials();
  // one control set per material name and library material (the car world has several copies of some materials, one per part of the city)
  const groups = [...libraryHandles().reduce((m, h) => { const k = `${h.material.name}|${h.id}`; m.set(k, [...(m.get(k) ?? []), h]); return m; }, new Map<string, LibraryHandle[]>()).values()];
  const tryOn = () => { const c = car(), ms = mats.filter(x => x.name === target), e = man.materials[lib], r = registry.list().find(h => h.id === 'car')?.renderer ?? c?.renderer;
    if (!ms.length || !e || !r) return; ms.forEach(m => attachLibrary(r, m, lib, e, { projection: /wall|facade|pilaster|panel|kerb/i.test(m.name) ? 'box' : 'plan' })); redraw(); };
  const ab = async (g: LibraryHandle[]) => { const h = g[0], keep = h.options.mix; const shots: [string, string][] = [];
    for (const [k, label] of [[0, 'A'], [1, 'B']] as const) { g.forEach(x => x.setMix(k)); touchOverrides(); await wait(50); shots.push([label, await capture()]); }
    g.forEach(x => x.setMix(keep)); redraw();
    for (const [label, url] of shots) { const a = document.createElement('a'); a.href = url; a.download = `arsann_${h.id}_${h.material.name.replace(/[^a-z0-9]+/gi, '_')}_${label}.png`; a.click(); } };
  return <>
    <div>{Object.keys(man.materials).length} library materials · attached {st.attached} · maps loaded {st.maps} ({st.mb} MB files) · maps at {st.res} px (?matres=2048)</div>
    {groups.map(g => { const h = g[0]; const all = (f: (x: LibraryHandle) => void) => { g.forEach(f); redraw(); }; const set = (o: Parameters<LibraryHandle['set']>[0]) => all(x => x.set(o)); return <div key={h.material.uuid} style={{ margin: '6px 0', padding: 4, background: '#191915', borderRadius: 3 }}>
      <div><b>{h.material.name}</b>{g.length > 1 ? ` (${g.length} materials)` : ''} ← {man.materials[h.id]?.name ?? h.id} {g.every(x => x.ready) ? '' : <span style={{ color: '#f2b84b' }}>(loading)</span>}</div>
      <div style={S.row}>
        <button style={{ ...S.btn, ...(h.options.mix === 0 ? S.on : {}) }} onClick={() => all(x => x.setMix(0))}>A as published</button>
        <button style={{ ...S.btn, ...(h.options.mix === 1 ? S.on : {}) }} onClick={() => all(x => x.setMix(1))}>B library</button>
        <button style={S.btn} onClick={() => void ab(g)}>Capture A + B</button>
        <button style={S.btn} onClick={() => all(x => x.detach())}>Remove</button></div>
      <div style={S.row}>
        <select style={S.sel} value={h.options.mode} onChange={e => set({ mode: e.target.value as 'detail' | 'replace' })}><option value="detail">detail (keeps its colour)</option><option value="replace">replace (library colour)</option></select>
        <select style={S.sel} value={h.options.projection} onChange={e => set({ projection: e.target.value as 'plan' | 'box' })}><option value="plan">plan (ground)</option><option value="box">box (walls too)</option></select></div>
      <label style={S.lab}>Scale ×{h.options.scale.toFixed(2)} (tile {(man.materials[h.id]?.tile[0] ?? 0) * h.options.scale} m)<input style={S.range} type="range" min={0.25} max={4} step={0.05} value={h.options.scale} onChange={e => set({ scale: +e.target.value })} /></label>
      {h.options.mode === 'detail' && <label style={S.lab}>Variation contrast ×{h.options.contrast.toFixed(2)}<input style={S.range} type="range" min={0} max={4} step={0.05} value={h.options.contrast} onChange={e => set({ contrast: +e.target.value })} /></label>}
      <label style={S.lab}>Shine (roughness ×{h.options.shine.toFixed(2)})<input style={S.range} type="range" min={0.2} max={1.5} step={0.05} value={h.options.shine} onChange={e => set({ shine: +e.target.value })} /></label>
      <label style={S.lab}>Metalness {h.options.metal < 0 ? 'own' : h.options.metal.toFixed(2)}<input style={S.range} type="range" min={-0.05} max={1} step={0.05} value={h.options.metal} onChange={e => set({ metal: +e.target.value < 0 ? -1 : +e.target.value })} /></label>
      <label style={S.lab}>Reflection ×{h.options.reflect.toFixed(2)}<input style={S.range} type="range" min={0} max={2} step={0.05} value={h.options.reflect} onChange={e => set({ reflect: +e.target.value })} /></label>
      {h.options.projection === 'plan' && <label style={S.lab}>Break tiling ×{h.options.detile.toFixed(2)}<input style={S.range} type="range" min={0} max={1} step={0.05} value={h.options.detile} onChange={e => set({ detile: +e.target.value })} /></label>}
      <label style={S.lab}>Normal strength {h.options.normal.toFixed(2)}<input style={S.range} type="range" min={0} max={2} step={0.05} value={h.options.normal} onChange={e => set({ normal: +e.target.value })} /></label>
      <label style={S.lab}>Ambient occlusion {h.options.ao.toFixed(2)}<input style={S.range} type="range" min={0} max={1} step={0.05} value={h.options.ao} onChange={e => set({ ao: +e.target.value })} /></label>
    </div>; })}
    <b>Try a library material</b>
    {mats.length ? <div style={S.row}>
      <select style={S.sel} value={target} onChange={e => setTarget(e.target.value)}><option value="">car-world material…</option>{[...new Set(mats.map(m => m.name))].map(n => <option key={n} value={n}>{n}</option>)}</select>
      <select style={S.sel} value={lib} onChange={e => setLib(e.target.value)}>{Object.entries(man.materials).map(([k, e]) => <option key={k} value={k}>{e.name} ({e.tile[0]} m, {e.profile})</option>)}</select>
      <button style={S.btn} disabled={!target} onClick={tryOn}>Attach (recompiles that material)</button></div>
      : <div style={{ opacity: .7 }}>The car world is not built yet (scroll or jump to Scene 04).</div>}
  </>;
}
