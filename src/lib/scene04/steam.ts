/** Steam for the car film's wash scene (Scene 11, ARS-109). Owner 2026-12-08: steam must look real and come out of the system (the slot
 *  nozzles under the canopy, the side manifolds, the boiler's vent), not float as clouds. Each exported nozzle ("steam jet | …") emits a
 *  thin hot jet along its direction that slows within `reach` metres (where it meets the car or the floor), then spreads, billows,
 *  rises and thins out; the vent ("steam vent | …") breathes a slow plume. Particles are evaluated in the vertex shader from their
 *  seed and the clock, so a frame costs one draw call. On/off per nozzle follows its vis track (film frames), eased in over ~0.4 s and out over
 *  ~3 s, so a jet that stops lets its steam hang and drift away. Coordinates are Blender's (Z up); add the group under the Z-up world group. */
import * as THREE from 'three';

export type SteamEmitter = { name: string; kind: 'jet' | 'vent'; p: number[]; d: number[]; reach: number; vis: number[] };

const MAX = 48;
const VERT = `
attribute vec3 aOrigin; attribute vec3 aDir; attribute vec4 aSeed; attribute vec2 aInfo;   // aInfo: x = emitter index, y = reach
uniform float uTime; uniform float uOn[${MAX}]; uniform float uScale;
varying float vAlpha; varying vec4 vSeed; varying float vAge;
vec3 perp(vec3 d){ vec3 a = abs(d.z) < 0.9 ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0); return normalize(cross(d, a)); }
void main(){
  int e = int(aInfo.x + 0.5); float on = uOn[e]; float reach = aInfo.y;
  bool vent = aSeed.w > 1.5;
  float life = vent ? 5.0 : 3.0 + aSeed.z * 0.8;   // owner 2026-12-08: steam that hangs ~3 s, not ~1 s
  float age = fract(uTime / life + aSeed.x);
  float t = age * life;
  vec3 d = normalize(aDir); vec3 u = perp(d); vec3 w = cross(d, u);
  float ang = aSeed.y * 6.2832;
  vec3 side = u * cos(ang) + w * sin(ang);
  vec3 p = aOrigin;
  if (vent) {
    p += vec3(0.0, 0.0, 1.0) * (0.55 * t + 0.05 * t * t) + side * (0.03 + 0.12 * t) ;
    p += vec3(sin(t * 1.3 + aSeed.z * 9.0), cos(t * 1.1 + aSeed.y * 7.0), 0.0) * 0.08 * t;
  } else {
    float s = reach * (1.0 - exp(-t * 9.0 / max(reach, 0.2)));               // fast jet that stops at the surface
    float after = max(0.0, t - 0.12);
    p += d * s;
    p += side * (0.02 + 0.5 * sqrt(after) * (0.5 + aSeed.z));                // fans out once it hits
    p += vec3(0.0, 0.0, 1.0) * (0.09 * after * after + 0.06 * after);        // hot vapour rises (slowly, so it lingers round the car)
    p += vec3(sin(t * 2.1 + aSeed.y * 11.0), cos(t * 1.7 + aSeed.z * 13.0), sin(t * 1.3 + aSeed.x * 5.0)) * 0.09 * after;
  }
  float size = vent ? 0.10 + 0.55 * age : 0.07 + 1.05 * pow(age, 0.6) * (0.7 + 0.6 * aSeed.z);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = clamp(size * uScale / -mv.z, 1.0, 512.0);
  float fade = smoothstep(0.0, vent ? 0.06 : 0.015, age) * (1.0 - smoothstep(0.35, 1.0, age));   // jets show right at the nozzle
  vAlpha = on * fade * (vent ? 0.16 : 0.26) * (vent ? 1.0 : mix(1.9, 0.9, sqrt(age)));
  vSeed = aSeed; vAge = age;
}`;
const FRAG = `
varying float vAlpha; varying vec4 vSeed; varying float vAge;
uniform sampler2D uNoise;   // value noise, 32 cells a side, baked once (working it out per pixel took the wash from 23 to 11 fps on a vivo V23e)
float n(vec2 p){ return texture2D(uNoise, p / 32.0).r; }
void main(){
  vec2 q = gl_PointCoord - 0.5; float r = length(q) * 2.0;
  if (r > 1.0) discard;
  vec2 o = vSeed.xy * 17.0 + vAge * 0.8;
  float cloud = 0.55 * n(q * 3.2 + o) + 0.3 * n(q * 7.0 - o) + 0.15 * n(q * 14.0 + o.yx);
  float a = vAlpha * pow(1.0 - r, 1.6) * smoothstep(0.18, 0.75, cloud + 0.25 * (1.0 - r));
  if (a < 0.004) discard;
  gl_FragColor = vec4(vec3(0.9, 0.915, 0.93) * (0.92 + 0.12 * cloud), a);
}`;

/** The same value noise the shader used to work out for every pixel: hashed lattice values, smoothstep between them; 8 texels a cell, repeating every 32. */
function noiseTexture() {
  const CELLS = 32, SIZE = 256, h = (x: number, y: number) => { const v = Math.sin((x % CELLS) * 127.1 + (y % CELLS) * 311.7) * 43758.5453; return v - Math.floor(v); };
  const data = new Uint8Array(SIZE * SIZE * 4);
  for (let j = 0, k = 0; j < SIZE; j++) for (let i = 0; i < SIZE; i++, k += 4) {
    const x = (i + 0.5) * CELLS / SIZE, y = (j + 0.5) * CELLS / SIZE, x0 = Math.floor(x), y0 = Math.floor(y);
    const fx = (x - x0) * (x - x0) * (3 - 2 * (x - x0)), fy = (y - y0) * (y - y0) * (3 - 2 * (y - y0));
    data[k] = Math.round(255 * THREE.MathUtils.lerp(THREE.MathUtils.lerp(h(x0, y0), h(x0 + 1, y0), fx), THREE.MathUtils.lerp(h(x0, y0 + 1), h(x0 + 1, y0 + 1), fx), fy));
  }
  const t = new THREE.DataTexture(data, SIZE, SIZE);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
}

export function createSteam(emitters: SteamEmitter[]) {
  const list = emitters.slice(0, MAX);
  const per = (e: SteamEmitter) => e.kind === 'vent' ? 90 : 200;   // twice as dense (owner 2026-12-08)
  const total = list.reduce((s, e) => s + per(e), 0);
  const origin = new Float32Array(total * 3), dir = new Float32Array(total * 3), seed = new Float32Array(total * 4), info = new Float32Array(total * 2);
  let s = 0x2f6b1 >>> 0; const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  let k = 0;
  list.forEach((e, i) => {
    for (let j = 0; j < per(e); j++, k++) {
      origin.set(e.p, k * 3); dir.set(e.d, k * 3);
      seed.set([(j + rnd() * 0.6) / per(e), rnd(), rnd(), e.kind === 'vent' ? 2 : 1], k * 4);
      info.set([i, Math.min(e.reach, / side /.test(e.name) ? 1.4 : 3.6)], k * 2);   // a side jet past the car's ends just billows out
    }
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(origin, 3));   // bounds only; the shader moves every point
  geo.setAttribute('aOrigin', new THREE.BufferAttribute(origin, 3));
  geo.setAttribute('aDir', new THREE.BufferAttribute(dir, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));
  geo.setAttribute('aInfo', new THREE.BufferAttribute(info, 2));
  geo.computeBoundingSphere(); geo.boundingSphere!.radius += 4;
  const on = new Float32Array(MAX);
  const mat = new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, toneMapped: false, fog: false,
    uniforms: { uTime: { value: 0 }, uOn: { value: on }, uScale: { value: 800 }, uNoise: { value: noiseTexture() } },
  });
  const points = new THREE.Points(geo, mat); points.frustumCulled = true; points.renderOrder = 5;
  const group = new THREE.Group(); group.add(points); group.visible = false;
  let last = -1;
  /** Advance to film frame `frame` at clock `time` (s); `height` is the drawing buffer height, `fov` the camera's vertical fov (deg).
   *  Returns true while any steam shows (the page then keeps drawing). */
  const update = (frame: number, time: number, height: number, fov: number) => {
    const dt = last < 0 ? 1 : Math.min(0.25, Math.max(0, time - last)); last = time;
    const f = Math.round(frame); let any = false;
    list.forEach((e, i) => {
      const want = e.vis[Math.min(e.vis.length - 1, Math.max(0, f))] ? 1 : 0;
      on[i] += (want - on[i]) * Math.min(1, dt / (want ? 0.4 : 3.0));   // switches on fast; when a jet stops its steam hangs ~3 s
      if (on[i] < 0.002 && !want) on[i] = 0;
      if (on[i] > 0) any = true;
    });
    group.visible = any;
    mat.uniforms.uTime.value = time;
    mat.uniforms.uScale.value = height / (2 * Math.tan(THREE.MathUtils.degToRad(fov) / 2));
    return any;
  };
  const dispose = () => { geo.dispose(); mat.uniforms.uNoise.value.dispose(); mat.dispose(); };
  return { group, update, dispose };
}
