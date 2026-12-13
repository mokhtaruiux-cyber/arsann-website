/** Scene 12 data layer (ARS-143, owner 2026-12-13: "night city + blue data layer"): our car's route as thin glowing blue lines that draw
 *  themselves along the streets it drove, in the order it drove them, with light pulses travelling the way it went, and a pulsing ring over
 *  each service site. The points come from Blender (a12_scene12_digital.py: "data path |" and "data ring |" empties, exported by
 *  export_car_web.py). Lines keep a constant on-screen width (as the gold light trails do), so they stay thin from any height. All lines are one
 *  draw, all rings another. Coordinates are Blender's (Z up); add the group under the Z-up world group. */
import * as THREE from 'three';

export type DataPath = { name: string; pts: number[]; f: [number, number] };
export type DataRing = { name: string; p: number[]; r: number };

const LINE_VERT = `
attribute vec3 aNext; attribute float aSide; attribute float aU; attribute vec2 aInfo;   // aInfo: x = half width (CSS px), y = alpha
uniform vec2 uRes; uniform float uScale;
varying float vU; varying float vSide; varying float vAlpha;
void main(){
  vec4 a = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  vec4 b = projectionMatrix * modelViewMatrix * vec4(aNext, 1.0);
  vec2 d = (b.xy / b.w - a.xy / a.w) * uRes; float l = length(d); d = l > 1e-5 ? d / l : vec2(1.0, 0.0);
  a.xy += vec2(-d.y, d.x) * aSide * aInfo.x * uScale / uRes * a.w;
  vU = aU; vSide = aSide; vAlpha = aInfo.y; gl_Position = a;
}`;
// vU is metres along the whole journey; uDraw the metres drawn so far; pulses every 60 m run forward at 18 m/s
const LINE_FRAG = `
uniform float uDraw; uniform float uTotal; uniform float uTime; uniform float uFade;
varying float vU; varying float vSide; varying float vAlpha;
void main(){
  float soft = 1.0 - vSide * vSide;
  float drawn = 1.0 - smoothstep(uDraw - 6.0, uDraw, vU);
  float tip = uDraw < uTotal ? exp(-pow((vU - uDraw) / 5.0, 2.0)) : 0.0;   // the bright head while the route is still drawing
  float pulse = exp(-pow((fract((vU - uTime * 18.0) / 60.0) - 0.5) * 9.0, 2.0));
  float a = vAlpha * soft * (drawn * (0.55 + 0.9 * pulse) + 1.4 * tip) * uFade;
  vec3 col = mix(vec3(0.16, 0.42, 1.0), vec3(0.72, 0.88, 1.0), clamp(pulse * drawn + tip, 0.0, 1.0)) * 1.6;
  gl_FragColor = vec4(col, min(a, 1.0));
}`;
const RING_VERT = `
attribute vec3 aCentre; attribute vec2 aRing;   // aRing: x = radius (m), y = site index
varying vec2 vXY; varying float vR; varying float vSite;
void main(){
  vXY = position.xy - aCentre.xy; vR = aRing.x; vSite = aRing.y;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
// a steady thin ring at the site's radius, a soft disc inside it, and a wave that leaves the ring every 2.4 s and fades as it grows
const RING_FRAG = `
uniform float uTime; uniform float uOn[8];
varying vec2 vXY; varying float vR; varying float vSite;
void main(){
  float on = uOn[int(vSite + 0.5)]; if (on <= 0.0) discard;
  float d = length(vXY) / vR;
  float ring = exp(-pow((d - 1.0) / 0.045, 2.0));
  float disc = 0.16 * (1.0 - smoothstep(0.2, 1.0, d));
  float t = fract(uTime / 2.4 + vSite * 0.23);
  float wave = exp(-pow((d - (1.0 + 0.9 * t)) / 0.06, 2.0)) * (1.0 - t);
  float a = (ring + disc + 0.8 * wave) * on;
  if (a < 0.003) discard;
  gl_FragColor = vec4(vec3(0.2, 0.5, 1.0) * 1.8 + vec3(0.5) * ring, min(a, 1.0));
}`;

/** One ribbon per path segment, flat buffers appended to `acc`; `u0` = metres along the journey at the segment's first point. */
function ribbon(acc: { pos: number[]; next: number[]; side: number[]; u: number[]; info: number[]; idx: number[] }, pts: THREE.Vector3[], u0: number, halfWidth: number, alpha: number) {
  const n = pts.length, base = acc.pos.length / 3;
  let u = u0;
  for (let i = 0; i < n; i++) {
    const p = pts[i], q = i < n - 1 ? pts[i + 1] : p.clone().multiplyScalar(2).sub(pts[i - 1]);
    if (i > 0) u += p.distanceTo(pts[i - 1]);
    for (let k = 0; k < 2; k++) {
      acc.pos.push(p.x, p.y, p.z); acc.next.push(q.x, q.y, q.z); acc.side.push(k ? 1 : -1); acc.u.push(u); acc.info.push(halfWidth, alpha);
    }
    if (i < n - 1) { const a = base + i * 2; acc.idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  return u;
}

export function createDataLayer(paths: DataPath[], rings: DataRing[]) {
  const group = new THREE.Group(); group.name = 'scene 12 data layer';
  const res = new THREE.Vector2(1, 1);
  // ---- lines: the journey in film order, each path's metres continuing the previous one's
  const ordered = [...paths].sort((a, b) => a.f[0] - b.f[0]);
  const acc = { pos: [] as number[], next: [] as number[], side: [] as number[], u: [] as number[], info: [] as number[], idx: [] as number[] };
  let total = 0;
  for (const path of ordered) {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i + 2 < path.pts.length; i += 3) pts.push(new THREE.Vector3(path.pts[i], path.pts[i + 1], path.pts[i + 2]));
    if (pts.length < 2) continue;
    ribbon(acc, pts, total, 6.5, 0.2);          // soft wide glow
    total = ribbon(acc, pts, total, 1.5, 1.0);  // core
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(acc.pos, 3)); g.setAttribute('aNext', new THREE.Float32BufferAttribute(acc.next, 3));
  g.setAttribute('aSide', new THREE.Float32BufferAttribute(acc.side, 1)); g.setAttribute('aU', new THREE.Float32BufferAttribute(acc.u, 1));
  g.setAttribute('aInfo', new THREE.Float32BufferAttribute(acc.info, 2)); g.setIndex(acc.idx);
  const lineMat = new THREE.ShaderMaterial({
    vertexShader: LINE_VERT, fragmentShader: LINE_FRAG, transparent: true, depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uRes: { value: res }, uScale: { value: 1 }, uDraw: { value: 0 }, uTotal: { value: total }, uTime: { value: 0 }, uFade: { value: 0 } },
  });
  const lines = new THREE.Mesh(g, lineMat); lines.frustumCulled = false; lines.renderOrder = 3; group.add(lines);
  // ---- rings: one flat square per site, the ring drawn in the fragment shader
  const rp: number[] = [], rc: number[] = [], rr: number[] = [], ri: number[] = [];
  rings.slice(0, 8).forEach((ring, s) => {
    const [x, y, z] = ring.p, h = ring.r * 2.05, b = rp.length / 3;
    for (const [dx, dy] of [[-h, -h], [h, -h], [h, h], [-h, h]]) { rp.push(x + dx, y + dy, z); rc.push(x, y, z); rr.push(ring.r, s); }
    ri.push(b, b + 1, b + 2, b, b + 2, b + 3);
  });
  const rg = new THREE.BufferGeometry();
  rg.setAttribute('position', new THREE.Float32BufferAttribute(rp, 3)); rg.setAttribute('aCentre', new THREE.Float32BufferAttribute(rc, 3));
  rg.setAttribute('aRing', new THREE.Float32BufferAttribute(rr, 2)); rg.setIndex(ri);
  const ringMat = new THREE.ShaderMaterial({
    vertexShader: RING_VERT, fragmentShader: RING_FRAG, transparent: true, depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uTime: { value: 0 }, uOn: { value: new Array(8).fill(0) } },
  });
  const ringMesh = new THREE.Mesh(rg, ringMat); ringMesh.frustumCulled = false; ringMesh.renderOrder = 3; group.add(ringMesh);
  group.visible = false;
  return {
    group,
    /** draw: 0 … 1 of the journey drawn; ringsOn: 0 … 1, the rings come in one after another; fade: 0 … 1 for the whole layer;
     *  time: seconds; width/height: drawing buffer pixels; scale: device pixel ratio; focus: 0 … 1, every ring but ring `chosen` dims to a
     *  quarter (Scene 13: the site the app picked). Returns true while the layer is on screen (it moves by itself). */
    update(draw: number, ringsOn: number, fade: number, time: number, width: number, height: number, scale: number, focus = 0, chosen = 0) {
      group.visible = fade > 0.001;
      if (!group.visible) return false;
      res.set(width, height);
      lineMat.uniforms.uDraw.value = draw * (total + 8); lineMat.uniforms.uTime.value = time; lineMat.uniforms.uFade.value = fade; lineMat.uniforms.uScale.value = scale;
      const on = ringMat.uniforms.uOn.value as number[], n = Math.max(1, Math.min(8, rings.length));
      for (let s = 0; s < n; s++) { const t = Math.min(1, Math.max(0, ringsOn * (n + 1.5) - s)); on[s] = t * t * (3 - 2 * t) * fade * (s === chosen ? 1 : 1 - 0.75 * focus); }
      ringMat.uniforms.uTime.value = time;
      return true;
    },
    dispose() { g.dispose(); rg.dispose(); lineMat.dispose(); ringMat.dispose(); },
  };
}
