import * as THREE from 'three';
import { asset } from '@/lib/asset';
import { acquireKTX2 } from '@/lib/engine/ktx2';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

/** ARS-199 (master plan §49.1 step 0c, W2): the materials library in the engine.
 *  The library (~/ARSANN/materials, docs/MATERIALS_LIBRARY.md) is turned into web files by scripts/materials/encode.mjs:
 *  public/materials/manifest.json and, per material, colour (sRGB), normal (OpenGL) and ORM (AO, roughness, metalness) KTX2 files at 1K and 2K.
 *  - One download and one texture object per map and size for the whole page, shared by every material and scene that uses it
 *    (reference-counted; the last user's release disposes it). The KTX2 transcoder is the page's shared one (engine/ktx2.ts).
 *  - attachLibrary() adds the material to a MeshStandardMaterial (or Physical) after its own shader patches (the car world's
 *    procedural detail, baked shadows...): world-space planar or box projection, so no UVs are needed, with the tile size in metres.
 *    Detail mode keeps the material's own colour and roughness as the average and adds the library's variation; replace mode uses the
 *    library's colour and roughness. Mix, mode, projection, scale and normal strength are uniforms: Studio changes them without a recompile.
 *  - Nothing here runs unless a scene asks for it (the car world, on by default since ARS-205, ?p12=-materials: off; or ARSANN Studio). Without the web files
 *    (a fresh checkout, the published site) the manifest is missing and nothing changes. */
export type MapKind = 'colour' | 'normal' | 'orm';
export type LibraryEntry = { name: string; source: string; page: string; licence: string; authors: string[]; tile: [number, number]; tileSource: string;
  mean: { colour: [number, number, number]; roughness: number; ao: number }; profile: string; maps: Record<MapKind, Record<string, { file: string; bytes: number }>> };
export type LibraryManifest = { version: number; generated: string; materials: Record<string, LibraryEntry> };
export type LibraryOptions = { projection?: 'plan' | 'box'; mode?: 'detail' | 'replace'; scale?: number; normal?: number; ao?: number; mix?: number;
  /** detail mode: how strongly the library's variation shows (1 = as photographed; the average colour stays the material's own) */ contrast?: number;
  /** roughness × this (1 = as before; below 1 is glossier) */ shine?: number;
  /** metalness to blend to (-1 = keep the material's own) */ metal?: number;
  /** reflections of a small neutral room (envMapIntensity; 0 = none, as before). The car world has no environment map, so a smooth
   *  metal there has nothing to reflect and only gets darker: this is what makes it read as shiny */ reflect?: number;
  /** plan projection: break the tile grid (0 = off, as before; 1 = full). A second sample of the same maps, turned and shifted, is
   *  blended in by soft world-space noise a few tiles across, so the photo's light and dark patches no longer repeat every tile */
  detile?: number };

let manifestP: Promise<LibraryManifest | null> | null = null;
/** the web manifest, or null when this build has no library files */
export const libraryManifest = () => manifestP ??= fetch(asset('/materials/manifest.json')).then(r => r.ok ? r.json() as Promise<LibraryManifest> : null).catch(() => null);

/** the map size: ?matres=1024|2048, else 1024 (2 mm a pixel for Clean Asphalt; 2K is a per-scene choice for close views) */
export const libraryRes = () => { if (typeof window === 'undefined') return 1024; const q = Number(new URLSearchParams(location.search).get('matres')); return q === 2048 ? 2048 : 1024; };

type Shared = { p: Promise<THREE.Texture | null>; tex: THREE.Texture | null; users: number; bytes: number; release: () => void };
const shared = new Map<string, Shared>();
function texture(renderer: THREE.WebGLRenderer, entry: LibraryEntry, map: MapKind, res: number) {
  const f = entry.maps[map][res] ?? entry.maps[map][Object.keys(entry.maps[map]).sort((a, b) => +b - +a)[0]];
  const key = f.file; let s = shared.get(key);
  if (!s) {
    const k = acquireKTX2(renderer);
    const made: Shared = { tex: null, users: 0, bytes: f.bytes, release: k.release, p: Promise.resolve(null) };
    made.p = k.loader.loadAsync(asset(`/materials/${f.file}`)).then(t => {
      t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); t.name = `library ${f.file}`;
      if (made.users === 0) { t.dispose(); return null; }   // let go while it loaded
      made.tex = t; return t;
    }).catch(e => { console.warn('[materials] could not load', f.file, e); return null; });
    shared.set(key, s = made);
  }
  s.users++;
  const own = s; let done = false;
  return { p: own.p, release: () => { if (done) return; done = true; if (--own.users > 0) return; own.tex?.dispose(); own.release(); shared.delete(key); } };
}

// 1×1 stand-ins while the maps load (mix stays 0 until all three are in)
const px = (r: number, g: number, b: number, srgb = false) => { const t = new THREE.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
let blank: Record<MapKind, THREE.Texture> | null = null;
/** one prefiltered neutral room per renderer, made on first use (a PMREM of three's RoomEnvironment, ~256 px cube faces) */
const rooms = new WeakMap<THREE.WebGLRenderer, THREE.Texture>();
const roomFor = (r: THREE.WebGLRenderer) => { let t = rooms.get(r); if (!t) { const g = new THREE.PMREMGenerator(r); t = g.fromScene(new RoomEnvironment(), 0.04).texture; g.dispose(); rooms.set(r, t); } return t; };
const blanks = () => blank ??= { colour: px(255, 255, 255, true), normal: px(128, 128, 255), orm: px(255, 255, 0) };

export type LibraryHandle = {
  material: THREE.Material; id: string; options: Required<LibraryOptions>; ready: boolean;
  /** 0 = the material as before, 1 = with the library material (instant: a uniform) */
  setMix(k: number): void;
  set(o: LibraryOptions): void;
  detach(): void;
};
const handles = new Set<LibraryHandle>();
/** every material with a library material attached (Studio lists them) */
export const libraryHandles = () => [...handles];
/** what the library holds on this page: materials attached, maps loaded, their file bytes */
export function libraryStats() {
  const maps = [...shared.values()].filter(s => s.tex);
  return { attached: handles.size, maps: maps.length, mb: +(maps.reduce((a, s) => a + s.bytes, 0) / 1048576).toFixed(2), res: libraryRes() };
}

const VERT_PARS = 'varying vec3 vLibP; varying vec3 vLibN;';
const VERT = `{ vec4 lw = vec4(transformed, 1.0); vec3 ln = objectNormal;
  #ifdef USE_BATCHING
    lw = batchingMatrix * lw; ln = mat3(batchingMatrix) * ln;
  #endif
  #ifdef USE_INSTANCING
    lw = instanceMatrix * lw; ln = mat3(instanceMatrix) * ln;
  #endif
  vLibP = (modelMatrix * lw).xyz; vLibN = normalize(mat3(modelMatrix) * ln); }`;
const FRAG_PARS = `varying vec3 vLibP; varying vec3 vLibN;
uniform sampler2D libColour, libNormal, libORM; uniform vec3 libMean; uniform vec2 libMeanRA;
uniform float libTile, libMix, libReplace, libBox, libNormalK, libAOK, libContrast, libShine, libMetal, libDetile;
vec4 libC; vec3 libO; vec3 libPert; vec3 libN;
void libFace(vec2 uv, vec3 T, vec3 B, float w) {
  libC += texture2D(libColour, uv) * w; libO += texture2D(libORM, uv).rgb * w;
  vec2 t = texture2D(libNormal, uv).xy * 2.0 - 1.0; libPert += (T * t.x + B * t.y) * w; }
float libHash(vec2 q) { return fract(sin(dot(q, vec2(127.1, 311.7))) * 43758.5453); }
float libNoise(vec2 q) { vec2 i = floor(q), f = fract(q); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(libHash(i), libHash(i + vec2(1.0, 0.0)), f.x), mix(libHash(i + vec2(0.0, 1.0)), libHash(i + vec2(1.0)), f.x), f.y); }
// the plan face, with the tile grid broken up: a second sample turned by 2.1 rad and shifted, blended in where the noise is high
void libPlan(vec2 uv, vec3 T, vec3 B) {
  float k = libDetile * smoothstep(0.3, 0.7, libNoise(uv * 0.37 + 17.3));
  if (k < 0.01) { libFace(uv, T, B, 1.0); return; }
  const float c = -0.5048, s = 0.8632;   // cos, sin of 2.1 rad
  if (k < 0.99) libFace(uv, T, B, 1.0 - k);
  libFace(mat2(c, s, -s, c) * uv + vec2(0.37, 0.61), c * T - s * B, s * T + c * B, k); }
void libSample() {
  libC = vec4(0.0); libO = vec3(0.0); libPert = vec3(0.0);
  libN = normalize(vLibN) * (gl_FrontFacing ? 1.0 : -1.0);
  vec3 p = vLibP * libTile;
  if (libBox < 0.5) { libPlan(vec2(p.x, p.z), vec3(1.0, 0.0, 0.0), vec3(0.0, 0.0, -1.0)); return; }   // plan: the ground seen from above
  vec3 w = pow(abs(libN), vec3(4.0)); w /= (w.x + w.y + w.z);
  float sx = libN.x >= 0.0 ? 1.0 : -1.0, sy = libN.y >= 0.0 ? 1.0 : -1.0, sz = libN.z >= 0.0 ? 1.0 : -1.0;
  if (w.x > 0.01) libFace(vec2(-sx * p.z, -p.y), vec3(0.0, 0.0, -sx), vec3(0.0, 1.0, 0.0), w.x);
  if (w.y > 0.01) libFace(vec2(p.x, sy * p.z), vec3(1.0, 0.0, 0.0), vec3(0.0, 0.0, -sy), w.y);
  if (w.z > 0.01) libFace(vec2(sz * p.x, -p.y), vec3(sz, 0.0, 0.0), vec3(0.0, 1.0, 0.0), w.z);
}`;

/** Attach library material `id` to `m` (after the material's own onBeforeCompile patches). Resolves once the maps are in. */
export function attachLibrary(renderer: THREE.WebGLRenderer, m: THREE.MeshStandardMaterial, id: string, entry: LibraryEntry, o: LibraryOptions = {}): LibraryHandle {
  const existing = [...handles].find(h => h.material === m);
  if (existing) { existing.set(o); return existing; }
  const options: Required<LibraryOptions> = { projection: 'plan', mode: 'detail', scale: 1, normal: 1, ao: 1, mix: 1, contrast: 1, shine: 1, metal: -1, reflect: 0, detile: 0, ...o };
  const b = blanks();
  const U = { libColour: { value: b.colour }, libNormal: { value: b.normal }, libORM: { value: b.orm }, libMean: { value: new THREE.Vector3(...entry.mean.colour) },
    libMeanRA: { value: new THREE.Vector2(entry.mean.roughness, entry.mean.ao) }, libTile: { value: 1 }, libMix: { value: 0 }, libReplace: { value: 0 }, libBox: { value: 0 },
    libNormalK: { value: 1 }, libAOK: { value: 1 }, libContrast: { value: 1 }, libShine: { value: 1 }, libMetal: { value: -1 }, libDetile: { value: 0 } };
  const before = m.onBeforeCompile, k0 = m.customProgramCacheKey(), envBefore = m.envMap, intensityBefore = m.envMapIntensity;
  m.onBeforeCompile = (sh, r) => {
    before.call(m, sh, r); Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${VERT_PARS}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${VERT}`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${FRAG_PARS}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        libSample();
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(diffuseColor.rgb * pow(max(libC.rgb / max(libMean, vec3(0.002)), vec3(0.001)), vec3(libContrast)), libC.rgb, libReplace), libMix);`)
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
        roughnessFactor = clamp(mix(roughnessFactor, mix(roughnessFactor * libO.g / max(libMeanRA.x, 0.02), libO.g, libReplace), libMix), 0.04, 1.0);
        roughnessFactor = clamp(roughnessFactor * mix(1.0, libShine, libMix), 0.04, 1.0);
        if (libMetal >= 0.0) metalnessFactor = mix(metalnessFactor, libMetal, libMix);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec3 nw = normalize(libN + libPert * libNormalK); normal = normalize(normal + libMix * (mat3(viewMatrix) * (nw - libN))); }`)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
        reflectedLight.indirectDiffuse *= mix(1.0, clamp(mix(libO.r / max(libMeanRA.y, 0.05), libO.r, libReplace), 0.0, 1.25), libMix * libAOK);`);
  };
  m.customProgramCacheKey = () => k0 + '|lib';
  m.needsUpdate = true;
  const maps = (['colour', 'normal', 'orm'] as MapKind[]).map(k => texture(renderer, entry, k, libraryRes()));
  const apply = () => { U.libTile.value = 1 / (entry.tile[0] * h.options.scale); U.libReplace.value = h.options.mode === 'replace' ? 1 : 0; U.libBox.value = h.options.projection === 'box' ? 1 : 0;
    U.libNormalK.value = h.options.normal; U.libAOK.value = h.options.ao; U.libContrast.value = h.options.contrast; U.libShine.value = h.options.shine; U.libMetal.value = h.options.metal; U.libDetile.value = h.options.detile; U.libMix.value = h.ready ? h.options.mix : 0;
    const env = h.options.reflect > 0 ? roomFor(renderer) : envBefore;
    if (m.envMap !== env) { m.envMap = env; m.needsUpdate = true; }
    m.envMapIntensity = h.options.reflect > 0 ? h.options.reflect * U.libMix.value : intensityBefore; };
  let gone = false;
  const h: LibraryHandle = {
    material: m, id, options, ready: false,
    // a change asks for a redraw (a scene drawn on demand, such as a still car view, would keep showing the old look)
    setMix(k) { h.options.mix = k; apply(); onReady.forEach(f => f()); },
    set(next) { Object.assign(h.options, next); apply(); onReady.forEach(f => f()); },
    detach() { if (gone) return; gone = true; handles.delete(h); maps.forEach(x => x.release()); m.onBeforeCompile = before; m.customProgramCacheKey = () => k0; m.envMap = envBefore; m.envMapIntensity = intensityBefore; m.needsUpdate = true; },
  };
  handles.add(h); apply();
  void Promise.all(maps.map(x => x.p)).then(([c, n, orm]) => { if (gone || !c || !n || !orm) return; U.libColour.value = c; U.libNormal.value = n; U.libORM.value = orm; h.ready = true; apply(); onReady.forEach(f => f()); });
  return h;
}
const onReady = new Set<() => void>();
/** called when a library material's maps are in (a scene that draws on demand redraws) */
export function onLibraryReady(f: () => void) { onReady.add(f); return () => { onReady.delete(f); }; }
