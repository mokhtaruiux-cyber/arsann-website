'use client';
import { useFrame, useThree } from '@react-three/fiber';
import { useAnimations, useGLTF } from '@react-three/drei';
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import type { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';
import { acquireKTX2 } from '@/lib/engine/ktx2';
import { perf } from '@/lib/perf/flags';
import { feature } from '@/lib/engine/features';
import { COL, CITIES, CAMERA_JSON, GLB_SECONDS, NOTEX_GLB, NOTEX_GLB_V3, R, REGION, REGION_V4, TEX_BASE, TIER_SETS_KTX2, TIER_SETS_V4, TIER_SETS_WEBP, lonLatToVec3, type Tier } from '@/lib/recon/config';
import { ATMO_FRAG, BORDER_FRAG, BORDER_VERT, CLOUD_BAKE_FRAG, CLOUD_BAKE_VERT, CLOUD_FRAG, CLOUD_REAL_FRAG, EARTH_FRAG, EARTH_NIGHT_FRAG, NIGHT_FRAG, OCEAN_FRAG, SHELL_FRAG, VERT } from '@/lib/recon/shaders';
import { drive, fitCamera, playAll } from '@/lib/glbOps';
import { createV3Effects, type V3Fx } from './v3Effects';
import { scheduler } from '@/lib/engine/scheduler';
import { overrides, registry } from '@/lib/engine/registry';
import type { Variant } from '@/lib/recon/variant';
import { createCloudDeck, loadPuffAtlas, type CloudDeck } from '@/lib/scene01/cloudDeck';
import { applyV4Camera, at100, loadEarthV4, type EarthV4 } from '@/lib/scene01/earthV4';

/** The white-out the Earth ends on; the Composer draws it over the tone-mapped frame (same deck as the desert dive). */
const earthDeck: { cover: number; travel: number; deck: CloudDeck | null; warm: boolean } = { cover: 0, travel: 0, deck: null, warm: false };
/** After the screen pass. The first frame draws it once, invisibly, so the GPU builds its pipelines before the fly-through. */
function drawDeck(gl: THREE.WebGLRenderer, aspect: number) { if (perf.off('clouds')) return; earthDeck.deck?.draw(gl, earthDeck.warm ? Math.max(earthDeck.cover, 0.003) : earthDeck.cover, earthDeck.travel, aspect); if (earthDeck.deck) earthDeck.warm = false; }

export type ReconStats = { fps: number; avgMs: number; p95Ms: number; maxMs: number; spikes33: number; frames: number; calls: number; triangles: number; geometries: number; textures: number; programs: number; maxTex: number; gpu: string; camera: string; tier: string; quality: string };
declare global { interface Window { __recon?: { stats: () => ReconStats | null; ready: boolean; timings: Record<string, number>; resetFrames: () => void; log: unknown[]; renderer?: THREE.WebGLRenderer } } }
/** One projected city marker in canvas CSS pixels (written every frame by the Earth; consumed by the HTML label layer). */
export type ProjectedCity = { id: string; x: number; y: number; facing: number; inFront: boolean };
export type ReconProps = {
  stage?: number; tier?: string | null; format?: string | null; progress?: number | null; progressRef?: React.RefObject<number>; still?: boolean; progressive?: boolean; exposure?: number; /** the planet shell is on screen (before any texture is ready) */ onShell?: () => void; /** stop rendering (Scene 02 fully covers the Earth canvas) */ paused?: boolean;
  registry?: React.RefObject<Map<string, HTMLElement>>; /** ARS-145: 0 day … 1 night (Scene 14 turns the Kingdom to the night side; only the sun's direction changes) */ nightRef?: React.RefObject<number>; /** New: raw projection output for the HTML label layer. */ projection?: React.RefObject<ProjectedCity[]>; onContextLost?: () => void; onAssetError?: () => void; onReady?: () => void; onStatus?: (s: string) => void; onStats?: (s: ReconStats) => void; sunI?: number; /** Look variant: v3 (default) or legacy fallback. */ variant?: Variant; /** the opening's warm sun glow, drawn in the final pass */ sunGlow?: boolean;
};
const ss = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Mutation helper (kept outside components so refs passed down as props can be updated). */
function setRef<T>(r: { current: T }, v: T) { r.current = v; }
function setUniform(m: THREE.ShaderMaterial, k: string, v: unknown) { m.uniforms[k].value = v; }
export const sceneInfo = { calls: 0, triangles: 0 };
const nightTmp = { a: new THREE.Vector3(), c: new THREE.Vector3(), t: new THREE.Vector3(), n: new THREE.Vector3() };
function renderHdr(gl: THREE.WebGLRenderer, rt: THREE.WebGLRenderTarget, scene: THREE.Scene, camera: THREE.Camera, pass: { mat: THREE.ShaderMaterial; sc: THREE.Scene; cam: THREE.Camera }) {
  gl.info.autoReset = false; gl.info.reset(); gl.setRenderTarget(rt); gl.render(scene, camera); sceneInfo.calls = gl.info.render.calls; sceneInfo.triangles = gl.info.render.triangles; gl.setRenderTarget(null); setUniform(pass.mat, 'tDiffuse', rt.texture); gl.render(pass.sc, pass.cam);
}
/** ARSANN Studio overrides on the Earth's final pass (production: exposure × 1, AgX on). Outside the component: it mutates three.js objects. */
function applyComposerOverrides(gl: THREE.WebGLRenderer, mat: THREE.ShaderMaterial, exposure: number, tm: { current: boolean }) {
  mat.uniforms.uExp.value = exposure * overrides.earthExposure;
  if (tm.current !== overrides.earthToneMapping) { tm.current = overrides.earthToneMapping; gl.toneMapping = tm.current ? THREE.AgXToneMapping : THREE.NoToneMapping; mat.needsUpdate = true; }
}
const nextFrame = () => new Promise<void>(r => requestAnimationFrame(() => r()));

/** WebP/PNG via ImageBitmap (decoded off the main thread, cheap upload). Textures are NOT Y-flipped (glTF convention: v=0 is the top/north). */
async function loadBitmapTex(url: string, gl: THREE.WebGLRenderer, srgb: boolean): Promise<THREE.Texture> {
  let src: ImageBitmap | HTMLImageElement;
  try { src = await createImageBitmap(await (await fetch(url)).blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); } catch { const img = new Image(); img.decoding = 'async'; img.src = url; await img.decode(); src = img; }
  const t = new THREE.Texture(src as unknown as HTMLImageElement); t.flipY = false; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy()); t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping; t.needsUpdate = true; return t;
}
async function loadTex(url: string, gl: THREE.WebGLRenderer, srgb: boolean, ktx2: KTX2Loader): Promise<THREE.Texture> {
  if (url.endsWith('.ktx2')) { const t = await ktx2.loadAsync(url); t.anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy()); t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping; return t; }
  return loadBitmapTex(url, gl, srgb);
}
type Assets = { day: THREE.Texture; night: THREE.Texture; mask: THREE.Texture; region: THREE.Texture | null; cloud: THREE.Texture; cloudRT: THREE.WebGLRenderTarget | null; quality: Tier };

function bakeClouds(gl: THREE.WebGLRenderer, size: number) {
  const rt = new THREE.WebGLRenderTarget(size, size / 2, { format: THREE.RGBAFormat, type: THREE.UnsignedByteType, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, depthBuffer: false });
  const mat = new THREE.ShaderMaterial({ vertexShader: CLOUD_BAKE_VERT, fragmentShader: CLOUD_BAKE_FRAG, uniforms: { uCover: { value: 0.60 } }, depthTest: false });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); const sc = new THREE.Scene(); sc.add(quad); const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const prev = gl.getRenderTarget(); const prevTM = gl.toneMapping; gl.toneMapping = THREE.NoToneMapping; gl.setRenderTarget(rt); gl.render(sc, cam); gl.setRenderTarget(prev); gl.toneMapping = prevTM;
  quad.geometry.dispose(); mat.dispose(); const t = rt.texture; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4; return rt;
}

export function Probe({ onStats, tier, qualityRef }: { onStats?: (s: ReconStats) => void; tier: string; qualityRef: React.RefObject<string> }) {
  const gl = useThree(s => s.gl); const getState = useThree(s => s.get); const dts = useRef<number[]>([]); const maxTex = useRef(0); const gpu = useRef('');
  useEffect(() => {
    const c = gl.getContext(); const ext = c.getExtension('WEBGL_debug_renderer_info'); maxTex.current = c.getParameter(c.MAX_TEXTURE_SIZE) as number; gpu.current = ext ? (c.getParameter(ext.UNMASKED_RENDERER_WEBGL) as string) : 'n/a';
    const mk = (): ReconStats | null => { const a = dts.current.slice(); if (a.length < 5) return null; const s = [...a].sort((x, y) => x - y); const avg = a.reduce((p, q) => p + q, 0) / a.length; const cam = getState().camera as THREE.PerspectiveCamera;
      return { fps: +(1000 / avg).toFixed(1), avgMs: +avg.toFixed(2), p95Ms: +s[Math.floor(s.length * 0.95)].toFixed(1), maxMs: +s[s.length - 1].toFixed(1), spikes33: a.filter(v => v > 33.4).length, frames: a.length, calls: sceneInfo.calls, triangles: sceneInfo.triangles,
        geometries: gl.info.memory.geometries, textures: gl.info.memory.textures, programs: gl.info.programs?.length ?? 0, maxTex: maxTex.current, gpu: gpu.current, tier, quality: qualityRef.current ?? '',
        camera: `${cam.name || cam.type} fov=${cam.fov?.toFixed(1)} pos=${cam.getWorldPosition(new THREE.Vector3()).toArray().map(v => v.toFixed(2)).join(',')}` }; };
    const prev = window.__recon?.renderer === gl ? window.__recon : undefined; window.__recon = { stats: mk, ready: prev?.ready ?? false, timings: prev?.timings ?? {}, resetFrames: () => { dts.current = []; }, log: prev?.log ?? [], renderer: gl };
    const id = setInterval(() => { const s = mk(); if (s) onStats?.(s); }, 500); return () => clearInterval(id);
  }, [gl, getState, onStats, tier, qualityRef]);
  useFrame((_, d) => { dts.current.push(d * 1000); if (dts.current.length > 900) dts.current.shift(); });
  return null;
}

export function EarthScene(p: ReconProps & { tier: Tier; qualityRef: React.RefObject<string> }) {
  const variant: Variant = p.variant ?? 'v3'; const glbUrl = variant === 'legacy' ? NOTEX_GLB : NOTEX_GLB_V3; const gltf = useGLTF(glbUrl); const { actions, mixer, names } = useAnimations(gltf.animations, gltf.scene);
  const gl = useThree(s => s.gl); const scene = useThree(s => s.scene); const set = useThree(s => s.set); const size = useThree(s => s.size); const camState = useThree(s => s.camera);
  const [assets, setAssets] = useState<Assets | null>(null); const mats = useRef<Record<string, THREE.ShaderMaterial>>({}); const shift = useRef<number[] | null>(null);
  const objs = useRef<{ sunDay?: THREE.Vector3; nightOn?: boolean; surface?: THREE.Mesh; clouds?: THREE.Mesh; border?: THREE.Mesh; outline?: THREE.Mesh; markers?: THREE.Points; sunDir: THREE.Vector3; cam?: THREE.PerspectiveCamera; markerPos: THREE.Vector3[]; fx?: V3Fx; shell?: THREE.ShaderMaterial; fadeT0?: number }>({ sunDir: new THREE.Vector3(0, 0, 1), markerPos: [] });
  const v4Ref = useRef<EarthV4 | null>(null); const [sprites, setSprites] = useState<{ data: EarthV4; atlas: THREE.Texture } | null>(null); const stageRef = useRef(6); const stageProp = p.stage ?? 6; useEffect(() => { setRef(stageRef, stageProp); }, [stageProp]); const timings = useRef<Record<string, number>>({});
  const origCam = useRef<THREE.Camera | null>(null); const [legacyLoop] = useState(() => scheduler.legacy);
  const { onAssetError, onReady, format, progressive, qualityRef, tier } = p;

  useEffect(() => {
    let active = true;
    const set = variant === 'v3' ? TIER_SETS_V4[format === 'webp' ? 'webp' : 'ktx2'] : format === 'webp' ? TIER_SETS_WEBP : TIER_SETS_KTX2;
    const t0 = performance.now();
    const { loader: ktx2, release: releaseKTX2 } = acquireKTX2(gl);   // shared with the desert (one transcoder, one worker pool)
    const textures = new Map<string, Promise<THREE.Texture>>();
    const loadSharedTexture = (name: string, srgb: boolean) => {
      const existing = textures.get(name);
      if (existing) return existing;
      const texture = loadTex(TEX_BASE + name, gl, srgb, ktx2).then(async tex => {
        if (active) { gl.initTexture(tex); await nextFrame(); }
        return tex;
      });
      textures.set(name, texture);
      return texture;
    };
    const load = async (quality: Tier) => {
      const spec = set[quality];
      const clouds = 'clouds' in spec ? (spec.clouds as string) : null;
      const [day, night, mask, region, real] = await Promise.all([
        loadSharedTexture(spec.day, true), loadSharedTexture(spec.night, true),
        loadSharedTexture(spec.mask, false), spec.region ? loadSharedTexture(spec.region, true) : null,
        clouds ? loadSharedTexture(clouds, false) : null,
      ]);
      if (!active) return;
      if (region) { region.wrapS = THREE.ClampToEdgeWrapping; region.needsUpdate = true; }
      timings.current[`tex_${quality}_ms`] = Math.round(performance.now() - t0);
      const cloudStart = performance.now();
      const cloudRT = real ? null : bakeClouds(gl, spec.cloud);
      timings.current[`bake_${quality}_ms`] = Math.round(performance.now() - cloudStart);
      setAssets({ day, night, mask, region, cloud: real ?? cloudRT!.texture, cloudRT, quality });
    };
    const first = progressive === false ? tier : 'low';
    void (async () => {
      try { await load(first); } catch { if (active) onAssetError?.(); return; }
      if (!active) return;
      timings.current.firstAssetsMs = Math.round(performance.now() - t0);
      if (first !== tier) {
        try {
          await load(tier);
          timings.current.upgradeMs = Math.round(performance.now() - t0);
        } catch { /* Keep the usable low tier when the optional upgrade fails. */ }
      }
    })();
    return () => {
      active = false;
      void Promise.allSettled(textures.values()).then(results => {
        for (const result of results) if (result.status === 'fulfilled') {
          result.value.dispose();
          if (typeof ImageBitmap !== 'undefined' && result.value.image instanceof ImageBitmap) result.value.image.close();
        }
        releaseKTX2();
      });
    };
  }, [gl, tier, progressive, onAssetError, format, variant]);

  // ---------- build materials / hide the incorrectly-opaque layers ----------
  useEffect(() => {
    if (!assets) return; const g = gltf.scene; const o = objs.current; const find = (n: string) => g.getObjectByName(n) as THREE.Mesh | undefined;
    const sun = g.getObjectByName('SUN'); if (sun) { sun.updateWorldMatrix(true, false); o.sunDir.set(0, 0, 1).applyQuaternion(sun.getWorldQuaternion(new THREE.Quaternion())).normalize(); sun.traverse(x => { const l = x as THREE.DirectionalLight; if (l.isLight) l.intensity = 0; }); }
    o.sunDay = o.sunDir.clone(); o.nightOn = false;
    const common = { uSunDir: { value: o.sunDir }, uSunI: { value: p.sunI ?? 1.0 } };
    const atmoI = variant === 'v3' ? 1.4 : 2.3;   // the v4 render keeps a thinner limb
    if (!mats.current.earth) {
      const box = variant === 'v3' ? REGION_V4 : REGION; const rb = [box.lon0, box.lon1, box.lat0, box.lat1].map(THREE.MathUtils.degToRad);
      mats.current.earth = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: EARTH_FRAG, uniforms: { ...common, uFade: { value: 0 }, uDay: { value: assets.day }, uRegion: { value: assets.region ?? assets.day }, uStage: { value: 6 }, uRegionMix: { value: 0 }, uRegionBox: { value: new THREE.Vector4(...rb) }, uV4: { value: variant === 'v3' ? 1 : 0 } } });
      // ARS-145: Scene 14's night variant shares every uniform object with the day material (textures, sun, region), plus its own fill strength
      mats.current.earthNight = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: EARTH_NIGHT_FRAG, uniforms: { ...mats.current.earth.uniforms, uNightFill: { value: 1 } } });
      mats.current.night = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: NIGHT_FRAG, transparent: true, depthWrite: false, uniforms: { ...common, uNight: { value: assets.night }, uTint: { value: COL.gold.clone() }, uStrength: { value: 2.2 } } });
      mats.current.ocean = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: OCEAN_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...common, uMask: { value: assets.mask }, uRough: { value: 0.12 }, uStrength: { value: 0.6 } } });
      mats.current.cloud = variant === 'v3'
        ? new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: CLOUD_REAL_FRAG, transparent: true, depthWrite: false, uniforms: { ...common, uCloud: { value: assets.cloud }, uClear: { value: 0.45 }, uCentre: { value: lonLatToVec3(43, 24, 1) }, uFade: { value: 1 } } })
        : new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: CLOUD_FRAG, transparent: true, depthWrite: false, uniforms: { ...common, uCloud: { value: assets.cloud }, uColor: { value: COL.pearl.clone() }, uOpacity: { value: 0.92 } } });
      mats.current.atmo = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: ATMO_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...common, uStrength: { value: atmoI }, uBlue: { value: COL.atmoBlue.clone() }, uWarm: { value: COL.sunset.clone() }, uPow: { value: 5.0 } } });
      const bu = (px: number, color: THREE.Color, alpha: number) => new THREE.ShaderMaterial({ vertexShader: BORDER_VERT, fragmentShader: BORDER_FRAG, transparent: true, depthWrite: false, uniforms: { uPx: { value: px }, uViewH: { value: 1080 }, uFov: { value: 0.5 }, uBase: { value: 0.0045 }, uCenter: { value: lonLatToVec3(45, 24, 1) }, uColor: { value: color }, uReveal: { value: 0 }, uAlpha: { value: alpha } } });
      mats.current.border = bu(2.4, COL.gold.clone(), 1.0); mats.current.outline = bu(5.5, COL.charcoal.clone(), 0.7);
    } else { mats.current.earth.uniforms.uDay.value = assets.day; mats.current.earth.uniforms.uRegion.value = assets.region ?? assets.day; mats.current.night.uniforms.uNight.value = assets.night; mats.current.ocean.uniforms.uMask.value = assets.mask; mats.current.cloud.uniforms.uCloud.value = assets.cloud; }
    const m = mats.current; const setMat = (n: string, mat: THREE.Material, order: number) => { const x = find(n); if (x) { x.material = mat; x.renderOrder = order; x.frustumCulled = false; } return x; };
    setMat('EARTH_SURFACE', m.earth, 0); setMat('OCEANS', m.ocean, 1); setMat('NIGHT_LIGHTS', m.night, 2); o.clouds = setMat('CLOUDS', m.cloud, 3); setMat('ATMOSPHERE', m.atmo, 6);
    o.border = setMat('SAUDI_BORDER', m.border, 5); if (o.border && !o.outline) { o.outline = new THREE.Mesh(o.border.geometry, m.outline); o.outline.renderOrder = 4; o.outline.frustumCulled = false; o.border.parent?.add(o.outline); }
    g.traverse(x => { if (/^(NODE_|LINK_)/.test(x.name)) x.visible = false; }); // old dots-and-links are not part of the new design
    const root = g.getObjectByName('EARTH_GLOBE_ROOT');
    if (root && !o.markers) { // city markers: world-space points on the globe (labels are separate HTML)
      const pts = CITIES.map(c => lonLatToVec3(c.lon, c.lat, R * 1.003)); o.markerPos = pts; const geo = new THREE.BufferGeometry().setFromPoints(pts);
      const mk = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uPx: { value: 7 }, uA: { value: 0 } }, vertexShader: 'uniform float uPx; void main(){ gl_PointSize = uPx; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: 'uniform float uA; void main(){ vec2 d = gl_PointCoord - 0.5; float r = length(d); if (r > 0.5) discard; vec3 c = r > 0.34 ? vec3(0.30, 0.17, 0.01) : vec3(1.0, 0.78, 0.25); /* gold marker (daylight edit) */ gl_FragColor = vec4(c, uA);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' });
      o.markers = new THREE.Points(geo, mk); o.markers.renderOrder = 7; o.markers.frustumCulled = false; root.add(o.markers);
    }
    if (variant === 'v3' && root && !o.fx) o.fx = createV3Effects(root);
    let active = true;
    void (async () => {
      const t0 = performance.now();
      // Every Earth layer renders into the half-float HDR target (Composer), so compile with a render target bound: otherwise the programs are built
      // for the screen variant (tone mapping + sRGB output) and the real ones link later, while visible (the cloud cover linked at P≈0.28, ARS-035).
      try { const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType }); const prev = gl.getRenderTarget(); gl.setRenderTarget(rt); const pc = gl.compileAsync(scene, camState); gl.setRenderTarget(prev); await pc; rt.dispose(); } catch { /* The first frame compiles the shaders. */ }
      if (!active) return;
      timings.current.compileMs = Math.round(performance.now() - t0);
      setRef(qualityRef, assets.quality);
      if (window.__recon?.renderer === gl) {
        window.__recon.timings = { ...timings.current };
        if (!window.__recon.ready) window.__recon.resetFrames();
        window.__recon.ready = true;
      }
      onReady?.();
      // ARS-145: build Scene 14's night program now, off the critical path, so the first night frame does not stall on a shader link
      const surf = find('EARTH_SURFACE'), nm = mats.current.earthNight;
      if (surf && nm && surf.material === mats.current.earth) { try { const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType }); const prev = gl.getRenderTarget(); gl.setRenderTarget(rt); surf.material = nm; const pn = gl.compileAsync(surf, camState, scene); surf.material = mats.current.earth; gl.setRenderTarget(prev); await pn; rt.dispose(); } catch { /* compiled on first use */ } }
    })();
    return () => { active = false; };
  }, [assets, gltf, gl, scene, camState]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { playAll(actions as never, names); }, [actions, names]);
  useEffect(() => {
    const controller = new AbortController();
    fetch(CAMERA_JSON[variant], { signal: controller.signal }).then(r => r.json()).then((j: { keys: { shift_x: number }[] }) => { shift.current = j.keys.map(k => k.shift_x); }).catch(() => { if (!controller.signal.aborted) onAssetError?.(); });
    return () => controller.abort();
  }, [onAssetError, variant]);
  useEffect(() => registry.register({ id: 'earth', label: 'Earth (R3F canvas)', renderer: gl, camera: () => objs.current.cam ?? null,
    info: () => ({ tier, quality: qualityRef.current, drawCalls: sceneInfo.calls, triangles: sceneInfo.triangles, programs: gl.info.programs?.length ?? 0, textures: gl.info.memory.textures, geometries: gl.info.memory.geometries, pixelRatio: gl.getPixelRatio(), canvas: `${gl.domElement.width}x${gl.domElement.height}` }) }), [gl, tier, qualityRef]);
  useEffect(() => { // GLB camera becomes the active camera
    const cam = gltf.cameras[0] as THREE.PerspectiveCamera | undefined; if (!cam) return; origCam.current ??= camState; objs.current.cam = cam; fitCamera(cam, size.width, size.height, 0); set({ camera: cam });
    return () => { if (origCam.current) set({ camera: origCam.current as THREE.PerspectiveCamera }); };
  }, [gltf, set]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { // release only resources owned by this component
    // useGLTF.scene and its geometry come from drei's shared cache. Disposing or
    // clearing them here breaks React Strict Mode's development effect replay:
    // the component stays mounted, but its cached mesh geometry is already dead.
    Object.values(mats.current).forEach(m => m.dispose()); mats.current = {};
    objs.current.fx?.dispose(); objs.current.fx = undefined;
    if (objs.current.markers) {
      objs.current.markers.parent?.remove(objs.current.markers);
      objs.current.markers.geometry.dispose();
      (objs.current.markers.material as THREE.Material).dispose();
      objs.current.markers = undefined;
    }
    objs.current.outline?.parent?.remove(objs.current.outline);
    objs.current.outline = undefined; objs.current.border = undefined; objs.current.clouds = undefined;
  }, [gltf, glbUrl]);
  useEffect(() => () => { assets?.cloudRT?.dispose(); }, [assets]);
  useEffect(() => { // v4 camera path + fly-through clouds + the white-out deck
    if (variant !== 'v3') return; const controller = new AbortController(); let alive = true; let deck: CloudDeck | null = null;
    void (async () => {
      try {
        const data = await loadEarthV4(controller.signal); if (!alive) return; v4Ref.current = data;
        const atlas = await loadPuffAtlas(); if (!alive) return;
        gl.initTexture(atlas); deck = createCloudDeck(atlas); earthDeck.deck = deck; earthDeck.warm = true;
        await gl.compileAsync(deck.scene, deck.camera); if (alive) setSprites({ data, atlas });
      } catch { if (alive && !controller.signal.aborted) onAssetError?.(); }
    })();
    return () => { alive = false; controller.abort(); if (earthDeck.deck === deck) earthDeck.deck = null; deck?.dispose(); earthDeck.cover = 0; };
  }, [gl, gltf, variant, onAssetError]);

  useEffect(() => { // fly-through sprites: needs both the effects group (built with the Earth materials) and the downloaded sprites
    const fx = objs.current.fx; if (!sprites || !assets || !fx || fx.cloudLayers.length) return;
    const mesh = fx.addPuffs(sprites.data, sprites.atlas), geo = mesh.geometry as THREE.InstancedBufferGeometry;
    // link the program and upload now (HDR target, like the Composer): one invisible draw, not a stall on the first frame of the fly-through
    gl.initTexture((mesh.material as THREE.ShaderMaterial).uniforms.uMap.value as THREE.Texture);
    const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType }), prev = gl.getRenderTarget(); mesh.visible = true; geo.instanceCount = 1;
    gl.setRenderTarget(rt); gl.render(mesh, camState); gl.setRenderTarget(prev); geo.instanceCount = 0; mesh.visible = false; rt.dispose();
  }, [sprites, assets, gl, camState]);

  useFrame((state, dt) => {
    const o = objs.current; const m = mats.current;
    if (!m.earth) { // SHELL: GLB camera + a dark sun-lit sphere at exactly the final size, so the first live frame already shows the planet while the textures are still downloading
      const g = gltf.scene; const earth = g.getObjectByName('EARTH_SURFACE') as THREE.Mesh | undefined; if (!earth) return; if (!shift.current) return;   // wait for the camera-path lens shift (6 KB): the shell must sit exactly where the finished globe will
      if (!o.shell) {
        const sun = g.getObjectByName('SUN'); if (sun) { sun.updateWorldMatrix(true, false); o.sunDir.set(0, 0, 1).applyQuaternion(sun.getWorldQuaternion(new THREE.Quaternion())).normalize(); sun.traverse(x => { const l = x as THREE.DirectionalLight; if (l.isLight) l.intensity = 0; }); }
        o.shell = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: SHELL_FRAG, uniforms: { uSunDir: { value: o.sunDir } } });
        earth.material = o.shell; earth.renderOrder = 0; earth.frustumCulled = false; earth.visible = true;
        for (const n of ['OCEANS', 'NIGHT_LIGHTS', 'CLOUDS', 'ATMOSPHERE', 'SAUDI_BORDER']) { const x = g.getObjectByName(n); if (x) x.visible = false; }
        p.onShell?.();
      }
      const prog0 = Math.min(1, Math.max(0, (p.progressRef ? p.progressRef.current : p.progress) ?? 0)); drive(mixer, actions as never, prog0, false, GLB_SECONDS);
      if (o.cam && v4Ref.current) applyV4Camera(o.cam, v4Ref.current, prog0);
      const cam0 = o.cam; if (cam0) { const z0 = size.width / size.height < 0.8 ? 1 + 1.1 * Math.min(1, Math.max(0.3, (size.height - 520) / 300)) * (1 - ss(0.1, 0.42, prog0)) : 1; const f0 = prog0 * 100, i0 = Math.min(99, Math.floor(f0)), t0 = f0 - i0; const s0 = shift.current[i0] * (1 - t0) + shift.current[i0 + 1] * t0; fitCamera(cam0, size.width, size.height, s0, z0); }
      return;
    }
    if (!o.fadeT0) o.fadeT0 = performance.now(); m.earth.uniforms.uFade.value = ss(0, 900, performance.now() - o.fadeT0); const st = stageRef.current; const prog = Math.min(1, Math.max(0, (p.progressRef ? p.progressRef.current : p.progress) ?? 0));
    drive(mixer, actions as never, prog, false, GLB_SECONDS);
    const v4 = v4Ref.current; if (o.cam && v4) applyV4Camera(o.cam, v4, prog);
    // ARS-145 Scene 14: night over the Kingdom. The sun moves to the far side of the globe from Arabia (41° short of straight behind, towards
    // where the day sun stood), so the Kingdom is dark, its real city lights glow gold and a thin lit crescent stays at the limb. Night 0: the
    // approved sun, untouched.
    const night = p.nightRef?.current ?? 0;
    if ((night > 0 || o.nightOn) && o.sunDay) {
      o.nightOn = night > 0;
      if (night > 0) {
        const root = gltf.scene.getObjectByName('EARTH_GLOBE_ROOT');
        if (root) {
          const c = root.getWorldPosition(nightTmp.c), nA = root.localToWorld(lonLatToVec3(44, 23.5, 1, nightTmp.a)).sub(c).normalize();
          const t = nightTmp.t.copy(o.sunDay).addScaledVector(nA, -o.sunDay.dot(nA)); if (t.lengthSq() < 1e-6) t.set(0, 1, 0); t.normalize();
          nightTmp.n.copy(nA).multiplyScalar(-0.75).addScaledVector(t, 0.66).normalize();
          o.sunDir.copy(o.sunDay).lerp(nightTmp.n, night).normalize();
          m.earthNight.uniforms.uNightFill.value = 1 - 0.7 * night;   // the shadow side keeps 0.3 of its daylight fill: the night side reads dark
          const surf = o.surface ??= gltf.scene.getObjectByName('EARTH_SURFACE') as THREE.Mesh | undefined; if (surf && surf.material === m.earth) surf.material = m.earthNight;
        }
      } else { o.sunDir.copy(o.sunDay); const surf = o.surface; if (surf && surf.material === m.earthNight) surf.material = m.earth; }
    }
    if (v4 && variant === 'v3') { m.cloud.uniforms.uClear.value = at100(v4.clear, prog); const tall = size.width / size.height < 0.8 ? ss(0.945, 0.99, prog) : 0;   // portrait sees past the globe's edge: close the clouds earlier
      earthDeck.cover = st >= 6 && overrides.earthCloudCover ? Math.max(at100(v4.white, prog), tall) : 0; earthDeck.travel = (prog - 1) * 6; }
    const cam = o.cam; if (cam) { const f = prog * 100, i = Math.min(99, Math.floor(f)), t = f - i; const s2 = st >= 5 && shift.current ? shift.current[i] * (1 - t) + shift.current[i + 1] * t : 0; const portraitZoom = size.width / size.height < 0.8 && st >= 6 ? 1 + 1.1 * Math.min(1, Math.max(0.3, (size.height - 520) / 300)) * (1 - ss(0.1, 0.42, prog)) : 1; fitCamera(cam, size.width, size.height, s2, portraitZoom); }
    const hh = state.gl.getDrawingBufferSize(new THREE.Vector2()).y; const fov = THREE.MathUtils.degToRad(cam?.fov ?? 28.4);
    const camDist = state.camera.position.length(); // distance of the GLB camera from the Earth centre (world)
    m.earth.uniforms.uStage.value = st >= 2 ? 2 : 1; m.earth.uniforms.uRegionMix.value = assets?.region ? ss(16.0, 11.0, camDist) : 0;
    const earthMesh = gltf.scene.getObjectByName('EARTH_SURFACE'); if (earthMesh) earthMesh.visible = st >= 1;
    const vis = (n: string, on: boolean) => { const x = gltf.scene.getObjectByName(n); if (x) x.visible = on; };
    vis('NIGHT_LIGHTS', st >= 2); vis('CLOUDS', st >= 3); vis('ATMOSPHERE', st >= 3); vis('OCEANS', st >= 4); if (o.border) o.border.visible = st >= 6; if (o.outline) o.outline.visible = st >= 6; if (o.markers) o.markers.visible = st >= 6;
    // Cloud drift is ambient animation: a function of the scheduler's ambient clock (freezable, no accumulation). Legacy loop: per-frame increments as before.
    if (o.clouds && !p.still) { if (legacyLoop) o.clouds.rotation.y += dt * 0.004; else o.clouds.rotation.y = scheduler.ambient() * 0.004; }
    const reveal = ss(0.40, 0.65, prog); for (const k of ['border', 'outline']) { const u = m[k].uniforms; u.uReveal.value = reveal; u.uViewH.value = hh; u.uFov.value = fov; }
    if (o.markers) (o.markers.material as THREE.ShaderMaterial).uniforms.uA.value = ss(0.62, 0.80, prog) * (o.fx ? 1 - ss(0.86, 0.95, prog) : 1);
    o.fx?.update(prog, legacyLoop ? state.clock.elapsedTime : scheduler.ambient(), cam, st >= 6);
    if (o.fx && !overrides.earthArcs) o.fx.group.visible = false; if (o.fx && !overrides.earthCloudCover) o.fx.cloudLayers.forEach(m => { m.visible = false; });   // ARSANN Studio toggles (no effect by default)
    // HTML label projection (synchronised with the live camera incl. lens shift)
    if (p.projection && cam) { const v2 = new THREE.Vector3(), c2 = cam.getWorldPosition(new THREE.Vector3()); const out: ProjectedCity[] = CITIES.map((city, i) => { v2.copy(o.markerPos[i]); const facing = v2.clone().normalize().dot(c2.clone().sub(v2).normalize()); v2.project(cam); return { id: city.id, x: (v2.x * 0.5 + 0.5) * size.width, y: (-v2.y * 0.5 + 0.5) * size.height, facing, inFront: v2.z < 1 }; }); setRef(p.projection, out); }
    const reg = p.registry?.current; if (reg && cam) { const v = new THREE.Vector3(), c = cam.getWorldPosition(new THREE.Vector3()); const a = ss(0.62, 0.80, prog) * (st >= 6 ? 1 : 0);
      CITIES.forEach((city, i) => { const el = reg.get(city.id); if (!el) return; v.copy(o.markerPos[i]); const facing = v.clone().normalize().dot(c.clone().sub(v).normalize()); v.project(cam);
        const x = (v.x * 0.5 + 0.5) * size.width, y = (-v.y * 0.5 + 0.5) * size.height; const on = facing > 0.18 && v.z < 1 && x > 8 && x < size.width - 8 && y > 8 && y < size.height - 8;
        el.style.opacity = on ? String(a * ss(0.18, 0.4, facing)) : '0'; el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`; }); }
  });
  void scene; return <primitive object={gltf.scene} />;
}


/** Scene-referred pipeline like Blender: render every layer in linear HDR (additive glows sum correctly), then ONE AgX tone-map + sRGB pass to the screen. */
/** The warm sun glow of the opening (was the full-screen CSS layer .s01-sun with mix-blend-mode:screen, which made the browser blend the whole
 *  canvas once more every frame). Same gradient (ellipse 30% x 34% at 62% / 24%) and the same screen formula, in display (sRGB) values. */
const SUN_GLOW_GLSL = `if (uGlow > 0.0) { vec2 q = vec2((vUv.x - 0.62) / 0.30, (1.0 - vUv.y - 0.24) / 0.34); float d = length(q);
  vec3 c0 = vec3(1.0, 0.839, 0.549) * 0.20, c1 = vec3(1.0, 0.804, 0.471) * 0.09;
  vec3 g = d < 0.45 ? mix(c0, c1, d / 0.45) : mix(c1, vec3(0.0), clamp((d - 0.45) / 0.33, 0.0, 1.0));
  gl_FragColor.rgb += g * uGlow * (1.0 - gl_FragColor.rgb); }`;
/** Owner, 2026-12-21 ("for first scene we want realistic sun instead of current dummy yellow neon light"; ?p12=-realsun: the glow above).
 *  The globe's true sun (the GLB's SUN) is behind the camera, to the right, about 100 degrees from the view, so a real camera would not show it.
 *  Owner's choice: the sun stands at the frame's left edge (uSun) when the scene loads, and the globe hides it as the Earth grows over that
 *  edge during the fly-in (earthAt(): read from the scene picture; a 3D test against the globe's sphere missed the visible edge by 1-2 degrees). Drawn in linear light before the tone map (AgX makes the core white, as a camera does), in
 *  space (no air):
 *  - the disc: 0.53 degrees of sky is about 0.026 of the half height at this lens; drawn at 0.03, with limb darkening, 40x the white point;
 *  - glare: three falloffs (lens and eye scatter), white with the faint warmth of a 5800 K sun;
 *  - six hair-thin diffraction spikes (a camera's aperture blades) and three faint lens ghosts on the line through the frame's centre. */
const REAL_SUN_GLSL = `if (uGlow > 0.0) { vec2 asp = vec2(uAspect, 1.0); vec2 p = (vUv * 2.0 - 1.0) * asp;
  vec2 s = uSun / max(1.0, max(abs(uSun.x), abs(uSun.y)) / 0.955); vec2 S = s * asp; vec2 q = p - S; float d = length(q); float rd = 0.03;
  // the Earth hides it: how much of the sun's spot the rendered globe covers (the scene picture, before the sun is added; space is near black)
  vec2 su = s * 0.5 + 0.5, px = vec2(rd / uAspect, rd) * 0.5; float cov = 0.0;
  for (int k = 0; k < 16; k++) { float an = float(k) * 0.3927, rr = k < 8 ? 1.3 : 2.6; cov += earthAt(su + vec2(cos(an), sin(an)) * px * rr); }
  float vis = 1.0 - smoothstep(0.0, 0.12, (cov + 2.0 * earthAt(su)) / 18.0); vis *= vis * vis;   // sets as the Earth's edge nears; gone before the edge reaches the disc, since its glare spreading over the Earth reads as the sun lying on it;
  // cubed: the disc is 40x the white point, so anything less than a steep fade still shows it white
  float hide = 1.0 - earthAt(vUv);   // the sun goes down behind the globe's edge (and its glare with it)
  vec3 warm = vec3(1.0, 0.93, 0.84);
  float disc = d < rd ? 40.0 * (0.4 + 0.6 * sqrt(max(0.0, 1.0 - (d * d) / (rd * rd)))) : 0.0;
  float glare = 1.6 * exp(-d / 0.022) + 0.22 * exp(-d / 0.08) + 0.025 * exp(-d / 0.4);
  float a = atan(q.y, q.x), spikes = 0.0; for (int k = 0; k < 3; k++) { float th = 0.35 + float(k) * 1.0472; spikes += exp(-d * abs(sin(a - th)) / 0.0022); }
  spikes *= 0.5 * exp(-d / 0.09) * smoothstep(rd * 0.8, rd * 2.0, d);
  vec3 ghosts = vec3(0.0); for (int k = 0; k < 3; k++) { float t = k == 0 ? -0.35 : k == 1 ? -0.8 : -1.25; float r = k == 0 ? 0.05 : k == 1 ? 0.11 : 0.07;
    float g = smoothstep(r, r * 0.6, length(p - S * t)) * 0.012; ghosts += g * (k == 0 ? vec3(0.6, 1.0, 0.8) : k == 1 ? vec3(0.75, 0.7, 1.0) : vec3(1.0, 0.85, 0.6)); }
  c += (warm * (disc * hide + glare + spikes) + ghosts) * uGlow * vis; }`;
/** 1 where the scene picture shows the Earth (its lit ground, clouds or blue haze), 0 on black space (a star is too small to count) */
const EARTH_AT_GLSL = `float earthAt(vec2 uv) { vec3 c = texture2D(tDiffuse, clamp(uv, 0.0, 1.0)).rgb * uExp; return smoothstep(0.012, 0.04, dot(c, vec3(0.2126, 0.7152, 0.0722))); }`;
const SPACE_DAY = new THREE.Color('#1E1E14'), SPACE_NIGHT = new THREE.Color('#000000');   // SPACE_DAY: ExperienceCanvas.tsx's background
export function Composer({ exposure, samples, glow = false, nightRef }: { exposure: number; samples: number; /** draw the opening's sun glow in this pass */ glow?: boolean; /** ARS-145: the glow goes as night falls (Scene 14) */ nightRef?: React.RefObject<number> }) {
  const gl = useThree(s => s.gl); const size = useThree(s => s.size); const dpr = useThree(s => s.viewport.dpr);
  const rt = useMemo(() => new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, samples, depthBuffer: true, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }), [samples]);
  const realSun = feature('realsun');
  const pass = useMemo(() => { const mat = new THREE.ShaderMaterial({ uniforms: { tDiffuse: { value: null as THREE.Texture | null }, uExp: { value: 1 }, uGlow: { value: 0 }, uSun: { value: new THREE.Vector2(-9, 0) }, uAspect: { value: 1 } }, depthTest: false, depthWrite: false,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: 'uniform sampler2D tDiffuse; uniform float uExp; uniform float uGlow; uniform vec2 uSun; uniform float uAspect; varying vec2 vUv;\n' + (realSun ? EARTH_AT_GLSL : '') + '\nvoid main(){ vec3 c = texture2D(tDiffuse, vUv).rgb * uExp;\n' + (realSun ? REAL_SUN_GLSL : '') + '\ngl_FragColor = vec4(c, 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n' + (realSun ? '' : SUN_GLOW_GLSL) + '}' });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); quad.frustumCulled = false; const sc = new THREE.Scene(); sc.add(quad); return { mat, sc, cam: new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1) }; }, [realSun]);
  useEffect(() => { rt.setSize(Math.max(2, Math.floor(size.width * dpr)), Math.max(2, Math.floor(size.height * dpr))); }, [rt, size, dpr]);
  useEffect(() => { setUniform(pass.mat, 'uExp', exposure); }, [pass, exposure]);
  useEffect(() => { setUniform(pass.mat, 'uGlow', glow ? 1 : 0); }, [pass, glow]);
  useEffect(() => () => { rt.dispose(); pass.mat.dispose(); pass.sc.children.forEach(c => (c as THREE.Mesh).geometry.dispose()); }, [rt, pass]);
  const tm = useRef(true); 
  useFrame(({ scene, camera }) => { if (glow && nightRef) setUniform(pass.mat, 'uGlow', 1 - (nightRef.current ?? 0));
    // ARS-226 (owner 2026-12-22: "make space black for real look"): in Scene 14 space is black; by day (Scene 01) it keeps the site's dark ground
    if (nightRef && scene.background instanceof THREE.Color) { const want = (nightRef.current ?? 0) > 0.5 ? SPACE_NIGHT : SPACE_DAY; if (!scene.background.equals(want)) scene.background.copy(want); }
    if (realSun && glow) {
      // owner, 2026-12-21: "sun appear when scene load then hidden when earth come on top of it". It stands at the left edge, where the opening
      // shows it, and the globe hides it as the camera flies in and the Earth grows over that edge (earthAt() in the shader)
      (pass.mat.uniforms.uSun.value as THREE.Vector2).set(-1, 0);
      setUniform(pass.mat, 'uAspect', size.width / Math.max(1, size.height)); }
    if (perf.off('post')) { gl.setRenderTarget(null); gl.render(scene, camera); drawDeck(gl, size.width / size.height); return; }   // Phase 0 switch: no HDR target, no final pass
    applyComposerOverrides(gl, pass.mat, exposure, tm); renderHdr(gl, rt, scene, camera, pass); drawDeck(gl, size.width / size.height); }, 1);
  return null;
}
