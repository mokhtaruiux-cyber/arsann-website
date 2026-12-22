/** Master plan §50 (owner, 2026-12-21: "make them yourself"): real buildings from the town kit in place of the stand-in houses along the
 *  route (Ring A). The kit: scripts/townkit/build_town_kit.py → public/models/town-kit/kit.glb (its own Blender file,
 *  scenes/scene-04-the-journey/town-kit/). Where: public/models/town-kit/placements.json (docs/audit/2026-12-21-buildings/harness/
 *  route-houses.mjs, from the exported city). Each house gets the kit variant nearest its height, fitted to its footprint and height,
 *  front to the route; the stand-in's pieces are folded away while the city is decoded (unpackCore.ts, data.hide). The buildings are
 *  merged per material and per 300 m cell (a few draws, culled by cell); the wall colour is the stand-in palette, per house.
 *  Owner, 2026-12-21 ("full realistic buildings in city"): every other stand-in house (rings B and C, 7,433) gets the kit's lighter
 *  version of the same building (208-396 triangles), and the 152 far skyline boxes become towers (stone or glass, by height class).
 *  Those are drawn instanced: one copy of each shape, a matrix and a colour per building, three materials (body, glass, lit), per
 *  1 km cell, so the whole town costs about what the stand-ins did. */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export type KitHouse = { key?: string; kind?: 'villa' | 'apt'; ring?: 'A' | 'B' | 'C'; c: [number, number]; zb: number; face: number; rot?: number; w: number; d: number; h: number };
export type KitTower = { key: string; glass: boolean; c: [number, number]; zb: number; face: number; w: number; d: number; h: number };
/** standins: the export's stand-in houses (their position keys), all folded away; houses: the town's layout (town-layout.mjs, 2026-12-22) */
export type KitPlan = { houses: KitHouse[]; towers: KitTower[]; standins: string[] };
type Def = { name: string; c: number[]; r: number; m: number; e: number[] };

/** the stand-in house pieces (their materials), folded where a kit building stands */
export const isHousePiece = (name: string) => /^T (wall|roof|window|water tank|far stone|far glass)/.test(name);

export async function fetchPlacements(url: string): Promise<KitPlan | null> {
  try { const r = await fetch(url); if (!r.ok) return null; const j = await r.json();
    const houses: KitHouse[] = j.v === 2 ? unpackHouses(j.houses) : j.houses ?? [];
    return { houses, towers: j.towers ?? [], standins: j.standins ?? houses.flatMap(h => h.key ? [h.key] : []) }; } catch { return null; }
}
/** the houses as columns of whole numbers (v 2, docs/audit/2026-12-21-buildings/harness/pack-placements.mjs): centimetres, milliradians */
type Packed = { n: number; dx: number[]; dy: number[]; zb: number[]; face: number[]; rot: (number | null)[]; w: number[]; d: number[]; h: number[]; kind: string; ring: string };
function unpackHouses(p: Packed): KitHouse[] {
  const out: KitHouse[] = []; let x = 0, y = 0;
  for (let i = 0; i < p.n; i++) {
    x += p.dx[i]; y += p.dy[i];
    const h: KitHouse = { c: [x / 100, y / 100], zb: p.zb[i] / 100, face: p.face[i] / 1000, w: p.w[i] / 100, d: p.d[i] / 100, h: p.h[i] / 100, ring: p.ring[i] as KitHouse['ring'] };
    if (p.rot[i] != null) h.rot = p.rot[i]! / 1000;
    if (p.kind[i] !== '-') h.kind = p.kind[i] === 'v' ? 'villa' : 'apt';
    out.push(h);
  }
  return out;
}
/** the stand-ins the kit replaces, by position (unpackCore.ts data.hide) */
export const kitKeys = (plan: KitPlan) => [...plan.standins, ...plan.towers.map(t => t.key)];

/** `rest` (phone tuning, 2026-12-22): awaited between pieces of the build, so it never runs as one long main-thread task */
export async function buildTownKit(url: string, plan: KitPlan, defs: Def[], rest: () => Promise<void> = async () => {}) {
  const houses = plan.houses.filter(h => (h.ring ?? 'A') === 'A');
  const gltf = await new GLTFLoader().loadAsync(url);
  const def = (n: string) => defs.find(d => d.name === n)!;
  // Riyadh plaster (owner, 2026-12-21: "stronger colours"): clearly apart in the low warm sun: warm white, deep sand, terracotta,
  // pale stone grey, ochre, rose beige, mud brown. Linear and strongly saturated on purpose: the page's AgX grading turns even pure
  // red into salmon in this light, so these come out as the clearly different plasters the owner asked for
  const walls = [[0.85, 0.82, 0.74], [0.62, 0.36, 0.12], [0.42, 0.12, 0.05], [0.42, 0.43, 0.44], [0.7, 0.38, 0.05], [0.62, 0.3, 0.24], [0.24, 0.12, 0.06]]
    .map(c => new THREE.Color().fromArray(c));
  const white = new THREE.Color(0.92, 0.88, 0.8), trimOf = (c: THREE.Color) => c.clone().lerp(white, 0.55);
  const std = (d: Def | { c: number[]; r: number; m: number; e?: number[] }, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) => {
    const m = new THREE.MeshStandardMaterial({ color: new THREE.Color().fromArray(d.c), roughness: d.r, metalness: d.m, ...extra });
    if (d.e?.some(v => v > 0)) m.emissive.fromArray(d.e);
    return m;
  };
  // the kit's slots on the city's own colours (the stand-in materials), so the new buildings sit in the same light and palette
  const MAT: Record<string, THREE.MeshStandardMaterial> = {
    'K wall': std({ c: [1, 1, 1], r: 0.88, m: 0 }),
    'K trim': std({ c: [1, 1, 1], r: 0.8, m: 0 }),
    'K stone': std({ c: [0.6, 0.52, 0.41], r: 0.75, m: 0 }),
    'K dark': std({ c: [0.04, 0.036, 0.032], r: 0.9, m: 0 }),
    'K sign': std({ c: [0.05, 0.045, 0.04], r: 0.4, m: 0, e: [2.2, 1.8, 1.2] }),
    'K glass': std(def('T window dark')), 'K glass lit': std(def('T window lit')),
    'K wood': std({ c: [0.2, 0.11, 0.055], r: 0.7, m: 0 }),
    'K metal': std(def('T roof metal')), 'K tank': std(def('T water tank')), 'K roof': std(def('T roof b')),
  };
  // the baked shading (COLOR_0, build_town_kit.py) on every surface; the walls' colour per house goes into the same attribute
  for (const [n, m] of Object.entries(MAT)) { m.name = `town kit | ${n}`; m.vertexColors = true; }
  // each variant: its parts by material, in the city's frame (Blender Z up: the glTF's Y up turned back)
  const variants = new Map<string, { top: number; size: number; lod: number; parts: Map<string, THREE.BufferGeometry> }>();
  gltf.scene.traverse((o: THREE.Object3D) => {
    if (!(o as THREE.Mesh).isMesh) return;
    const root = o.userData.top != null ? o : o.parent!;   // a multi-material mesh comes as a group of primitives
    const name = root.name, ex = root.userData;
    const v = variants.get(name) ?? variants.set(name, { top: ex.top, size: ex.size, lod: ex.lod ?? 0, parts: new Map() }).get(name)!;
    const mesh = o as THREE.Mesh, mat = (mesh.material as THREE.Material).name;
    const g = mesh.geometry.clone(); if (g.attributes.uv) g.deleteAttribute('uv'); g.rotateX(Math.PI / 2);
    // the shading as plain floats (glTF stores it normalized), so a house's wall colour can multiply into it
    const c0 = g.attributes.color as THREE.BufferAttribute | undefined, n = g.attributes.position.count, c = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const k = c0 ? c0.getX(i) : 1; c[i * 3] = c[i * 3 + 1] = c[i * 3 + 2] = k; }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    v.parts.set(mat, g);
  });
  const pick = (h: KitHouse) => {
    const big = h.kind ? h.kind === 'apt' : (h.w + h.d) / 2 > 13;
    let best: string | null = null, err = Infinity;
    for (const [n, v] of variants) if (v.lod === 0 && (v.size > 13) === big) { const e = Math.abs(Math.log(h.h / v.top)); if (e < err) { err = e; best = n; } }
    return best!;
  };
  const CELL = 300, cells = new Map<string, Map<string, THREE.BufferGeometry[]>>();
  const m4 = new THREE.Matrix4(), count = new Map<string, number>();
  let tris = 0;
  let step = 0; const pause = async (every: number) => { if (++step % every === 0) await rest(); };
  for (const h of houses) {
    await pause(4);
    const name = pick(h), v = variants.get(name)!; count.set(name, (count.get(name) ?? 0) + 1);
    const s = (h.w + h.d) / 2 / v.size;
    m4.compose(new THREE.Vector3(h.c[0], h.c[1], h.zb), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), h.face), new THREE.Vector3(s, s, h.h / v.top));
    // the wall colour of this house: one of the stand-in palette's five, from its position
    const hash = Math.abs(Math.imul(Math.round(h.c[0] * 10) ^ Math.imul(Math.round(h.c[1] * 10), 0x9e3779b1), 0x85ebca6b) >>> 0);
    const tint = walls[(hash >>> 7) % walls.length];
    const ck = `${Math.floor(h.c[0] / CELL)},${Math.floor(h.c[1] / CELL)}`, cell = cells.get(ck) ?? cells.set(ck, new Map()).get(ck)!;
    for (const [mat, g0] of v.parts) {
      const g = g0.clone().applyMatrix4(m4);
      // the walls in the house's colour; the trim (frames, bands, copings) a lighter shade of it, so each house reads as its own
      const t = mat === 'K wall' ? tint : mat === 'K trim' ? trimOf(tint) : null;
      if (t) { const c = g.attributes.color.array as Float32Array; for (let i = 0; i < c.length; i += 3) { c[i] *= t.r; c[i + 1] *= t.g; c[i + 2] *= t.b; } }
      tris += (g.index ? g.index.count : g.attributes.position.count) / 3;
      (cell.get(mat) ?? cell.set(mat, []).get(mat)!).push(g);
    }
  }
  const group = new THREE.Group(); group.name = 'town kit'; group.matrixAutoUpdate = false; group.matrixWorldNeedsUpdate = true;
  let draws = 0;
  for (const [ck, byMat] of cells) for (const [mat, list] of byMat) {
    await pause(3);
    const merged = mergeGeometries(list, false); list.forEach(g => g.dispose()); if (!merged) continue;
    merged.computeBoundingSphere();
    const mesh = new THREE.Mesh(merged, MAT[mat] ?? MAT['K wall']);
    mesh.name = mesh.userData.vid = `town kit ${ck} ${mat}`;   // vid: a piece of the visibility table (pvs.ts), as the city's own
     mesh.castShadow = false; mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; mesh.matrixWorldNeedsUpdate = true;
    mesh.userData.reach = [1400, 2400]; group.add(mesh); draws++;
  }
  // ---- rings B and C and the skyline: the lighter versions, instanced
  const LOD = {
    main: std({ c: [1, 1, 1], r: 0.85, m: 0 }, { vertexColors: true }),
    glass: std(def('T far glass a'), { vertexColors: true }),
    lit: std(def('T window lit'), { vertexColors: true }),
  };
  LOD.main.name = 'town kit | lod main'; LOD.glass.name = 'town kit | lod glass'; LOD.lit.name = 'town kit | lod lit';
  // phone tuning (2026-12-22): a house's windows ride in the body's one material (one draw per variant and cell, not three): their
  // colour is in the vertex colours, `tintw` 0 keeps the plaster tint off them and `glow` 1 makes the lit ones shine (the lit
  // material's emission). The skyline towers keep their own glass.
  const LIT = def('T window lit'), DARK = def('T window dark'), glowCol = new THREE.Color().fromArray(LIT.e?.some(v => v > 0) ? LIT.e : [1, 0.85, 0.6]);
  LOD.main.onBeforeCompile = sh => {
    sh.uniforms.uGlow = { value: glowCol };
    sh.vertexShader = 'attribute float tintw;\nattribute float glow;\nvarying float vGlow;\n' + sh.vertexShader.replace('#include <color_vertex>',
      THREE.ShaderChunk.color_vertex.replace('vColor.rgb *= instanceColor.rgb;', 'vColor.rgb *= mix(vec3(1.0), instanceColor.rgb, tintw);') + '\nvGlow = glow;');
    sh.fragmentShader = 'uniform vec3 uGlow;\nvarying float vGlow;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += uGlow * vGlow;');
  };
  LOD.main.customProgramCacheKey = () => 'town kit lod main v3';
  // each slot's colour inside the one body material (× the building's colour per instance; > 1 is lighter than the wall)
  const FACTOR: Record<string, [number, number, number]> = { 'K wall': [1, 1, 1], 'K trim': [1.3, 1.3, 1.3], 'K stone': [0.75, 0.7, 0.62], 'K roof': [0.8, 0.74, 0.66],
    'K tank': [1.2, 1.2, 1.2], 'K metal': [0.4, 0.4, 0.42], 'K wood': [0.4, 0.24, 0.12], 'K dark': [0.08, 0.08, 0.08] };
  const groupOf = (mat: string) => mat === 'K glass' ? 'glass' : mat === 'K glass lit' || mat === 'K sign' ? 'lit' : 'main';
  const lodGeo = new Map<string, Record<string, THREE.BufferGeometry>>();
  for (const [name, v] of variants) {
    if (!v.lod) continue;
    await rest();
    const by: Record<string, THREE.BufferGeometry[]> = { main: [], glass: [], lit: [] }, house = name[0] !== 'T';
    for (const [mat, g0] of v.parts) {
      const g = g0.clone(), own = groupOf(mat), gr = house ? 'main' : own, c = g.attributes.color.array as Float32Array, n = c.length / 3;
      const f = own === 'glass' ? DARK.c : own === 'lit' ? LIT.c : FACTOR[mat] ?? [1, 1, 1];
      if (gr === 'main') for (let i = 0; i < c.length; i += 3) { c[i] *= f[0]; c[i + 1] *= f[1]; c[i + 2] *= f[2]; }
      if (gr === 'main') {
        g.setAttribute('tintw', new THREE.BufferAttribute(new Float32Array(n).fill(own === 'main' ? 1 : 0), 1));
        g.setAttribute('glow', new THREE.BufferAttribute(new Float32Array(n).fill(own === 'lit' ? 1 : 0), 1));
      }
      by[gr].push(g);
    }
    const out: Record<string, THREE.BufferGeometry> = {};
    for (const [gr, list] of Object.entries(by)) if (list.length) { const mg = mergeGeometries(list, false); list.forEach(g => g.dispose()); if (mg) out[gr] = mg; }
    lodGeo.set(name, out);
  }
  const pickL = (h: KitHouse) => {
    const big = h.kind ? h.kind === 'apt' : (h.w + h.d) / 2 > 13; let best = '', err = Infinity;
    for (const [n, v] of variants) if (v.lod && n[0] !== 'T' && (v.size > 13) === big) { const e = Math.abs(Math.log(h.h / v.top)); if (e < err) { err = e; best = n; } }
    return best;
  };
  const pickT = (t: KitTower) => { let best = '', err = Infinity; for (const [n, v] of variants) if (n.startsWith(t.glass ? 'TG' : 'TS')) { const e = Math.abs(Math.log(t.h / v.top)); if (e < err) { err = e; best = n; } } return best; };
  // phone tuning (owner, 2026-12-22 "tune phones"): instanced per variant, per cell (?kitcell=<m>, default 400) and class (villas,
  // apartment blocks, towers); measured on the vivo, BatchedMesh was slower (Mali multi-draw is one draw per building). Each mesh
  // carries its distance limits (userData.reach: [from a low camera, from a high one]; carScene's register() hides far cells)
  const BIG = Number(typeof location === "undefined" ? 0 : new URLSearchParams(location.search).get("kitcell")) || 400, place = new Map<string, { name: string; m: THREE.Matrix4; c: THREE.Color }[]>();
  // ?kitreach=<k> scales the limits (a measurement switch)
  const RS = typeof location === 'undefined' ? 1 : Number(new URLSearchParams(location.search).get('kitreach')) || 1;
  const REACH: Record<string, [number, number] | null> = { v: [650 * RS, 1500 * RS], a: [1000 * RS, 2200 * RS], t: null };
  const add = (name: string, x: number, y: number, m: THREE.Matrix4, c: THREE.Color) => {
    const cls = name[0] === 'T' ? 't' : name[0] === 'V' ? 'v' : 'a';
    const k = `${cls}|${Math.floor(x / BIG)},${Math.floor(y / BIG)}`; (place.get(k) ?? place.set(k, []).get(k)!).push({ name, m, c });
  };
  const Z = new THREE.Vector3(0, 0, 1);
  let lodHouses = 0;
  const NOLOD = typeof location !== 'undefined' && new URLSearchParams(location.search).get('kitlod') === '0';   // measurement switch: route houses only
  for (const h of NOLOD ? [] : plan.houses) {
    await pause(800);
    if ((h.ring ?? 'A') === 'A') continue;
    const name = pickL(h), v = variants.get(name); if (!v) continue;
    const oblong = Math.max(h.w, h.d) / Math.min(h.w, h.d) > 1.3, rot = oblong && h.rot != null ? h.rot : h.face;
    const sx = oblong ? h.w / v.size : (h.w + h.d) / 2 / v.size, sy = oblong ? h.d / v.size : sx;
    const hash = Math.abs(Math.imul(Math.round(h.c[0] * 10) ^ Math.imul(Math.round(h.c[1] * 10), 0x9e3779b1), 0x85ebca6b) >>> 0);
    add(name, h.c[0], h.c[1], new THREE.Matrix4().compose(new THREE.Vector3(h.c[0], h.c[1], h.zb), new THREE.Quaternion().setFromAxisAngle(Z, rot), new THREE.Vector3(sx, sy, h.h / v.top)),
      walls[(hash >>> 7) % walls.length]);
    count.set(name, (count.get(name) ?? 0) + 1); lodHouses++;
  }
  const STONE = [[0.8, 0.7, 0.56], [0.72, 0.62, 0.5], [0.86, 0.8, 0.7]].map(c => new THREE.Color().fromArray(c)), STEEL = new THREE.Color(0.7, 0.72, 0.75);
  for (const [i, t] of plan.towers.entries()) {
    const name = pickT(t), v = variants.get(name); if (!v) continue;
    add(name, t.c[0], t.c[1], new THREE.Matrix4().compose(new THREE.Vector3(t.c[0], t.c[1], t.zb), new THREE.Quaternion().setFromAxisAngle(Z, t.face), new THREE.Vector3(t.w / v.size, t.d / v.size, t.h / v.top)),
      t.glass ? STEEL : STONE[i % STONE.length]);
    count.set(name, (count.get(name) ?? 0) + 1);
  }
  for (const [k, list] of place) for (const gr of ['main', 'glass', 'lit'] as const) {
    await pause(6);
    const items = list.filter(p => lodGeo.get(p.name)![gr]); if (!items.length) continue;
    const used = [...new Set(items.map(p => p.name))];
    const finish = (m: THREE.Mesh, id: string) => {
      m.name = m.userData.vid = `town kit ${id} ${gr}`; m.castShadow = false; m.receiveShadow = true; m.matrixAutoUpdate = false; m.matrixWorldNeedsUpdate = true;
      m.userData.reach = REACH[k[0]]; group.add(m); draws++;
    };
    for (const p of items) { const g = lodGeo.get(p.name)![gr]!; tris += (g.index ? g.index.count : g.attributes.position.count) / 3; }
    for (const n of used) {
      const mine = items.filter(p => p.name === n), im = new THREE.InstancedMesh(lodGeo.get(n)![gr]!, LOD[gr], mine.length);
      mine.forEach((p, i) => { im.setMatrixAt(i, p.m); if (gr === 'main') im.setColorAt(i, p.c); });
      if (gr === 'main') im.instanceColor!.needsUpdate = true;
      im.computeBoundingSphere(); finish(im, `${k} ${n}`);
    }
  }
  variants.forEach(v => v.parts.forEach(g => g.dispose()));
  return { group, materials: [...Object.values(MAT), ...Object.values(LOD)],
    stats: { routeHouses: houses.length, lightHouses: lodHouses, towers: plan.towers.length, variants: Object.fromEntries(count), triangles: Math.round(tris), meshes: draws } };
}
