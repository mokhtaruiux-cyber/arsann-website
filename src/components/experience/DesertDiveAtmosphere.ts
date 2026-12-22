import * as THREE from 'three';
import { feature } from '@/lib/engine/features';

const arcVert = 'attribute float aPhase; attribute float aStart; varying vec2 vUv; varying float vPhase; varying float vStart; void main(){ vUv = uv; vPhase = aPhase; vStart = aStart; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const arcFrag = `uniform float uTime; uniform float uProg; uniform float uGlow; uniform float uFade; varying vec2 vUv; varying float vPhase; varying float vStart;
void main(){ float grow = clamp((uProg - vStart) / 0.117, 0.0, 1.0); if (vUv.x > grow || grow <= 0.0 || uFade <= 0.0) discard;
  float f = fract(vUv.x - uTime * 0.288 - vPhase); float h = smoothstep(0.88, 1.0, f); h *= h; float ends = sin(3.14159265 * vUv.x);
  float a = (uGlow > 0.5 ? (0.07 + 0.25 * h) : (0.30 + 0.60 * h)) * ends * uFade; gl_FragColor = vec4(vec3(1.0, 0.62, 0.10) * (1.6 + 10.0 * h), a);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;
// owner 2026-12-13: the landing is over Riyadh; the gold arcs start there and Madinah joins the cities they reach
const cities = [[36.57,28.38],[37.92,26.62],[38.06,24.09],[39.17,21.54],[39.83,21.42],[39.61,24.47],[42.5,18.22]];
const ss = (a: number, b: number, p: number) => THREE.MathUtils.smoothstep(p, a, b);
/** the RIYADH marker's point in the desert's world (the landing site, 12 m up) */
export const RIYADH = [0, 12, 0] as const;

/** The aerial overlays live in the same world as the actors; they never switch the sand or camera. */
/** Cloud cover during the dive: opens white (exactly as the Earth ends), breaks into scattered cumulus, then clears. */
export function diveCloudCover(p: number) {
  const f = p * 240;
  return f < 6 ? 1 : f < 56 ? 1 - .66 * ss(6, 56, p * 240) : f < 110 ? .34 - .12 * (f - 56) / 54 : f < 150 ? .22 * (1 - (f - 110) / 40) : 0;
}

/** ARS-211, the short landing: white as the Earth ends, fading into the desert over the first tenth (no cloud field over the sand) */
export function landingCloudCover(p: number) { return feature('shortdive') ? 1 - ss(0.0, 0.1, p) : diveCloudCover(p); }

export function makeDesertDiveAtmosphere(scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
  const arcs = new THREE.Group(); scene.add(arcs);
  const core = new THREE.ShaderMaterial({ vertexShader: arcVert, fragmentShader: arcFrag, transparent: true, depthWrite: false, uniforms: { uTime: { value: 0 }, uProg: { value: 0 }, uGlow: { value: 0 }, uFade: { value: 1 } } });
  const glow = core.clone(); glow.uniforms = { ...core.uniforms, uGlow: { value: 1 } };
  cities.forEach(([lo, la], k) => {
    const dx = (lo - 46.68) * Math.cos(24.5 * Math.PI / 180), dy = la - 24.71, n = Math.hypot(dx, dy);
    const points = Array.from({ length: 48 }, (_, i) => { const t = i / 47; return new THREE.Vector3(dx / n * 7600 * t, 12 + 380 * Math.sin(Math.PI * t * .9), -dy / n * 7600 * t); });
    const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal');
    for (const [mat, radius] of [[glow, 36], [core, 9]] as const) {
      const geo = new THREE.TubeGeometry(curve, 47, radius, 6, false), count = geo.attributes.position.count;
      geo.setAttribute('aPhase', new THREE.BufferAttribute(new Float32Array(count).fill(k * .173 % 1), 1));
      geo.setAttribute('aStart', new THREE.BufferAttribute(new Float32Array(count).fill((40 + k * 4) / 240), 1));
      const mesh = new THREE.Mesh(geo, mat); mesh.renderOrder = 5; arcs.add(mesh);
    }
  });
  const labelPoint = new THREE.Vector3();
  return {
    /** landing: the short landing's own progress (ARS-211): RIYADH marked on its first view while the heading shows, no arcs */
    update(p: number, time: number, label: HTMLDivElement | null, width: number, height: number, landing?: number) {
      core.uniforms.uTime.value = time; core.uniforms.uProg.value = p; core.uniforms.uFade.value = 1 - ss(.50, .69, p); arcs.visible = landing === undefined && p < .69;
      if (label) {
        camera.updateMatrixWorld(true); labelPoint.set(...RIYADH).project(camera);
        const on = landing === undefined ? ss(.16, .22, p) * (1 - ss(.50, .69, p)) : ss(.03, .1, landing) * (1 - ss(.45, .58, landing));
        label.style.opacity = String(on * (labelPoint.z < 1 ? 1 : 0));
        label.style.transform = `translate3d(${(labelPoint.x * .5 + .5) * width}px, ${(-labelPoint.y * .5 + .5) * height}px, 0)`;
      }
    },
  };
}
