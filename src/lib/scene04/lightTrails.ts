/** Gold light trails for the car scene's overview: each connection is a braid of thin, soft, semi-transparent strands that
 *  meet at both ends, draw themselves from the building to the car park, and carry travelling light pulses (owner reference:
 *  long-exposure light trails, in gold). Strands keep a constant on-screen width, so they stay thin from any height.
 *  Coordinates are Blender's (Z up); add the returned group under the Z-up world group. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export type TrailPath = { id: string; kind: 'arc' | 'pin'; from: THREE.Vector3; to: THREE.Vector3; apex?: number; vis: number[] };

const VERT = `
attribute vec3 aNext; attribute float aSide; attribute float aU; attribute vec4 aInfo;
uniform vec2 uRes; uniform float uScale;
varying float vU; varying float vSide; varying vec4 vInfo;
void main(){
  vec4 a = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  vec4 b = projectionMatrix * modelViewMatrix * vec4(aNext, 1.0);
  vec2 d = (b.xy / b.w - a.xy / a.w) * uRes; float l = length(d); d = l > 1e-5 ? d / l : vec2(1.0, 0.0);
  vec2 n = vec2(-d.y, d.x);
  a.xy += n * aSide * aInfo.x * uScale / uRes * a.w;   // aInfo.x = half width in CSS px (NDC spans 2)
  vU = aU; vSide = aSide; vInfo = aInfo; gl_Position = a;
}`;
const FRAG = `
uniform float uProg; uniform float uTime; uniform float uFade;
varying float vU; varying float vSide; varying vec4 vInfo;
void main(){
  float soft = 1.0 - vSide * vSide;
  float head = uProg * 1.08;
  float drawn = 1.0 - smoothstep(head - 0.05, head, vU);
  float tip = uProg < 0.999 ? exp(-pow((vU - head) / 0.025, 2.0)) : 0.0;
  float pulse = exp(-pow((fract(vU * 0.9 - uTime * vInfo.w + vInfo.z) - 0.5) * 16.0, 2.0));
  float a = vInfo.y * soft * (drawn * (0.5 + 1.1 * pulse) + 1.6 * tip) * uFade;
  vec3 col = mix(vec3(1.0, 0.55, 0.1), vec3(1.0, 0.92, 0.62), clamp(pulse + tip, 0.0, 1.0)) * 1.5;
  gl_FragColor = vec4(col, min(a, 1.0));
}`;

function rand(seed: number) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

/** One strand as a screen-facing ribbon. */
function ribbon(points: THREE.Vector3[], halfWidth: number, alpha: number, seed: number, speed: number) {
  const n = points.length, pos = new Float32Array(n * 6), next = new Float32Array(n * 6), side = new Float32Array(n * 2), u = new Float32Array(n * 2), info = new Float32Array(n * 8);
  const idx: number[] = [];
  for (let i = 0; i < n; i++) {
    const p = points[i], q = i < n - 1 ? points[i + 1] : p.clone().multiplyScalar(2).sub(points[i - 1]);
    for (let k = 0; k < 2; k++) {
      const v = i * 2 + k;
      pos.set([p.x, p.y, p.z], v * 3); next.set([q.x, q.y, q.z], v * 3);
      side[v] = k ? 1 : -1; u[v] = i / (n - 1); info.set([halfWidth, alpha, seed, speed], v * 4);
    }
    if (i < n - 1) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aNext', new THREE.BufferAttribute(next, 3));
  g.setAttribute('aSide', new THREE.BufferAttribute(side, 1)); g.setAttribute('aU', new THREE.BufferAttribute(u, 1));
  g.setAttribute('aInfo', new THREE.BufferAttribute(info, 4)); g.setIndex(idx);
  return g;
}

/** merge (ARS-122 W6, ?p3=-trailmerge: off): a path's strands and glow are one geometry, in the same order, so one draw instead of 5-10.
 *  They share one material, render order, visibility and position, and blend additively without writing depth: the same pixels. */
export function createTrails(paths: TrailPath[], { merge = false }: { merge?: boolean } = {}) {
  const group = new THREE.Group(); group.name = 'gold light trails';
  const res = new THREE.Vector2(1, 1);
  const parts: { mesh: THREE.Mesh; mat: THREE.ShaderMaterial; path: TrailPath; first: number }[] = [];
  paths.forEach((path, pi) => {
    const r = rand(pi * 7919 + 17);
    const mat = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: { uRes: { value: res }, uScale: { value: 1 }, uProg: { value: 0 }, uTime: { value: 0 }, uFade: { value: 0 } },
    });
    const geos: THREE.BufferGeometry[] = [];
    const { from, to } = path, chord = to.clone().sub(from);
    const across = new THREE.Vector3(-chord.y, chord.x, 0).normalize();
    const strands = path.kind === 'arc' ? 9 : 4, N = path.kind === 'arc' ? 140 : 40;
    const span = path.kind === 'arc' ? Math.min(9, chord.length() * 0.035) : 0.35;
    for (let s = 0; s < strands; s++) {
      const lat = (r() * 2 - 1) * span, up = (r() * 2 - 1) * span * 0.6, freq = 1 + Math.floor(r() * 4), amp = span * (0.15 + 0.35 * r()), ph = r() * 6.28;
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i < N; i++) {
        const t = i / (N - 1), env = Math.sin(Math.PI * t);
        let p: THREE.Vector3;
        if (path.kind === 'arc') {
          const apex = path.apex ?? Math.max(from.z, to.z) + 20, cz = 2 * apex - 0.5 * (from.z + to.z);
          const mid = from.clone().add(to).multiplyScalar(0.5); mid.z = cz;
          p = from.clone().multiplyScalar((1 - t) ** 2).addScaledVector(mid, 2 * (1 - t) * t).addScaledVector(to, t * t);
        } else p = from.clone().lerp(to, t);
        const wob = Math.sin(t * freq * Math.PI * 2 + ph) * amp * env;
        if (path.kind === 'arc') p.addScaledVector(across, (lat + wob) * env).add(new THREE.Vector3(0, 0, (up + wob * 0.5) * env));
        else p.add(new THREE.Vector3(Math.cos(ph) * (lat + wob) * env, Math.sin(ph) * (lat + wob) * env, 0));
        pts.push(p);
      }
      const core = s === 0;
      geos.push(ribbon(pts, core ? 1.7 : 0.6 + r() * 1.0, core ? 1.0 : 0.45 + r() * 0.5, r(), 0.12 + r() * 0.22));
    }
    // one soft wide glow under the core strand
    geos.push(ribbon(geos.length ? Array.from({ length: N }, (_, i) => new THREE.Vector3().fromBufferAttribute(geos[0].getAttribute('position') as THREE.BufferAttribute, i * 2)) : [], 7, 0.22, r(), 0.15));
    const merged = merge && geos.length > 1 ? mergeGeometries(geos) : null;
    if (merged) geos.forEach(g => g.dispose());
    for (const g of merged ? [merged] : geos) {
      const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.renderOrder = 3; group.add(mesh);
      parts.push({ mesh, mat, path, first: path.vis.findIndex(v => v) });
    }
  });
  return {
    group,
    /** frame: film frame; time: seconds; width/height: drawing buffer pixels; scale: device pixel ratio */
    update(frame: number, time: number, width: number, height: number, scale: number) {
      res.set(width, height); let any = false;
      const f = Math.round(frame);
      for (const p of parts) {
        const v = p.path.vis; let on = 0;
        for (let k = -3; k <= 3; k++) on += v[Math.min(v.length - 1, Math.max(0, f + k))] ? 1 : 0;
        const fade = on / 7, prog = p.first < 0 ? 0 : Math.min(1, Math.max(0, (frame - p.first) / (p.path.kind === 'arc' ? 16 : 6)));
        p.mesh.visible = fade > 0;
        p.mat.uniforms.uFade.value = fade; p.mat.uniforms.uProg.value = prog; p.mat.uniforms.uTime.value = time; p.mat.uniforms.uScale.value = scale;
        if (fade > 0) any = true;
      }
      return any;
    },
    dispose() { group.traverse(o => { if (o instanceof THREE.Mesh) o.geometry.dispose(); }); new Set(parts.map(p => p.mat)).forEach(m => m.dispose()); },
  };
}
