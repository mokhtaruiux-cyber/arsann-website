import * as THREE from 'three';
import { CITIES, R, lonLatToVec3 } from '@/lib/recon/config';
import { TILE_GLSL } from '@/lib/scene01/cloudDeck';
import type { EarthV4 } from '@/lib/scene01/earthV4';

/** Scene 01 v3 live effects, matched to the approved Blender preview (scene01_origin_v3.blend):
 *  1. animated gold technology arcs between every city pair (soft opacity, travelling pulse, glow copy)
 *  2. the v4 fly-through: real cumulus sprites the camera passes through after the cities were shown */
const ARC_VERT = 'attribute float aPhase; attribute float aStart; varying vec2 vUv; varying float vPhase; varying float vStart; void main(){ vUv = uv; vPhase = aPhase; vStart = aStart; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const ARC_FRAG = `uniform float uTime; uniform float uProg; uniform float uGlow; uniform float uFade; varying vec2 vUv; varying float vPhase; varying float vStart;
void main(){
  float grow = clamp((uProg - vStart) / 0.12, 0.0, 1.0);
  if (vUv.x > grow || grow <= 0.0) discard;
  float f = fract(vUv.x - uTime * 0.288 - vPhase);
  float h = smoothstep(0.88, 1.0, f); h *= h;
  float ends = sin(3.14159265 * vUv.x);
  float a = (uGlow > 0.5 ? (0.07 + 0.25 * h) : (0.30 + 0.60 * h)) * ends * uFade;
  vec3 col = vec3(1.0, 0.62, 0.10) * (1.6 + 10.0 * h);
  gl_FragColor = vec4(col, a);
}`;
/** v4 fly-through: camera-facing cumulus sprites at their positions in the approved Blender edit. */
const PUFF_VERT = `${TILE_GLSL}
attribute vec3 iPos; attribute vec3 iData; varying vec2 vUv; varying float vA;
void main(){ vec2 q = uv; if (iData.x < 0.0) q.x = 1.0 - q.x; vUv = tileUv(q, iData.y);
  vec4 mv = modelViewMatrix * vec4(iPos, 1.0); mv.xy += position.xy * abs(iData.x); vA = iData.z * smoothstep(0.02, 0.09, -mv.z); gl_Position = projectionMatrix * mv; }`;
const PUFF_FRAG = `uniform sampler2D uMap; varying vec2 vUv; varying float vA;
void main(){ vec4 t = texture2D(uMap, vUv); float a = t.a * vA; if (a < 0.004) discard; gl_FragColor = vec4(t.rgb * 1.12, a);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;
const ss = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export type V3Fx = { update: (prog: number, time: number, cam: THREE.PerspectiveCamera | undefined, arcsOn: boolean) => void; addPuffs: (v4: EarthV4, atlas: THREE.Texture) => THREE.Mesh; dispose: () => void; /** for ARSANN Studio toggles */ group: THREE.Group; cloudLayers: THREE.Mesh[] };

export function createV3Effects(root: THREE.Object3D): V3Fx {
  // ---- arcs between every pair of cities (28), shared materials, per-vertex phase/start ----
  const group = new THREE.Group(); group.name = 'V3_ARCS';
  const mk = (glow: number) => new THREE.ShaderMaterial({ vertexShader: ARC_VERT, fragmentShader: ARC_FRAG, transparent: true, depthWrite: false, uniforms: { uTime: { value: 0 }, uProg: { value: 0 }, uGlow: { value: glow }, uFade: { value: 1 } } });
  const core = mk(0), glow = mk(1); const geos: THREE.BufferGeometry[] = [];
  let k = 0;
  for (let i = 0; i < CITIES.length; i++) for (let j = i + 1; j < CITIES.length; j++, k++) {
    const va = lonLatToVec3(CITIES[i].lon, CITIES[i].lat, 1), vb = lonLatToVec3(CITIES[j].lon, CITIES[j].lat, 1); const ang = va.angleTo(vb); const pts: THREE.Vector3[] = [];
    for (let s = 0; s < 48; s++) { const t = s / 47; pts.push(va.clone().multiplyScalar(1 - t).add(vb.clone().multiplyScalar(t)).normalize().multiplyScalar(R * (1.002 + 0.16 * ang * Math.sin(Math.PI * t)))); }
    const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal'); const phase = (k * 0.173) % 1, start = (62 + (k % 14) * 2) / 100;
    for (const [mat, r, order] of [[glow, 0.018, 8], [core, 0.0042, 9]] as const) {
      const g = new THREE.TubeGeometry(curve, 47, r, 6, false); const n = g.attributes.position.count;
      g.setAttribute('aPhase', new THREE.BufferAttribute(new Float32Array(n).fill(phase), 1)); g.setAttribute('aStart', new THREE.BufferAttribute(new Float32Array(n).fill(start), 1));
      const m = new THREE.Mesh(g, mat); m.renderOrder = order; m.frustumCulled = false; group.add(m); geos.push(g);
    }
  }
  group.visible = false; root.add(group);
  // ---- fly-through clouds (added once the v4 data and sprite atlas have arrived) ----
  const cloudLayers: THREE.Mesh[] = [];
  let puffs: { mesh: THREE.Mesh; geo: THREE.InstancedBufferGeometry; mat: THREE.ShaderMaterial; map: THREE.Texture; list: number[][]; pos: THREE.InstancedBufferAttribute; data: THREE.InstancedBufferAttribute } | null = null;
  const dropPuffs = () => { if (!puffs) return; puffs.mesh.removeFromParent(); puffs.geo.dispose(); puffs.mat.dispose(); puffs.map.dispose(); puffs = null; cloudLayers.length = 0; };
  const addPuffs = (v4: EarthV4, atlas: THREE.Texture) => {
    dropPuffs(); const n = v4.puffs.length; const quad = new THREE.PlaneGeometry(1, 1); const geo = new THREE.InstancedBufferGeometry();
    geo.index = quad.index; geo.setAttribute('position', quad.attributes.position); geo.setAttribute('uv', quad.attributes.uv); geo.instanceCount = 0;
    const pos = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage), data = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('iPos', pos); geo.setAttribute('iData', data);
    const map = atlas.clone(); map.colorSpace = THREE.SRGBColorSpace; map.needsUpdate = true;   // lit in linear light like the Blender render
    const mat = new THREE.ShaderMaterial({ vertexShader: PUFF_VERT, fragmentShader: PUFF_FRAG, transparent: true, depthWrite: false, uniforms: { uMap: { value: map } } });
    const mesh = new THREE.Mesh(geo, mat); mesh.name = 'V4_CLOUD_PUFFS'; mesh.renderOrder = 10; mesh.frustumCulled = false; mesh.visible = false; root.add(mesh);
    puffs = { mesh, geo, mat, map, list: v4.puffs, pos, data }; cloudLayers.push(mesh);
    return mesh;
  };
  const eye = new THREE.Vector3();
  const updatePuffs = (prog: number, c: THREE.PerspectiveCamera) => {
    if (!puffs) return; const k = prog * 100;
    const live = puffs.list.map(p => { const a = k <= p[5] ? 0 : p[7] * ss(p[5], p[6], k); return { p, a, d: 0 }; }).filter(x => x.a > 0.003);
    puffs.mesh.visible = live.length > 0; if (!live.length) return;
    c.getWorldPosition(eye); root.worldToLocal(eye);
    for (const x of live) x.d = (x.p[0] - eye.x) ** 2 + (x.p[1] - eye.y) ** 2 + (x.p[2] - eye.z) ** 2;
    live.sort((a, b) => b.d - a.d);
    live.forEach((x, i) => { puffs!.pos.setXYZ(i, x.p[0], x.p[1], x.p[2]); puffs!.data.setXYZ(i, x.p[3], x.p[4], x.a); });
    puffs.geo.instanceCount = live.length; puffs.pos.needsUpdate = puffs.data.needsUpdate = true;
  };
  return {
    update(prog, time, c, arcsOn) {
      group.visible = arcsOn && prog > 0.6;
      if (group.visible) for (const m of [core, glow]) { m.uniforms.uTime.value = time; m.uniforms.uProg.value = prog; m.uniforms.uFade.value = 1 - ss(0.86, 0.95, prog); }
      if (c) updatePuffs(prog, c);
    },
    addPuffs, group, cloudLayers,
    dispose() { core.dispose(); glow.dispose(); geos.forEach(g => g.dispose()); root.remove(group); dropPuffs(); },
  };
}
