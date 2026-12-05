/** One cloud look for the whole descent: the cumulus sprites of the approved Scene 01 v4 Earth edit.
 *  The "deck" is drawn straight to the screen after tone mapping, so the Earth canvas (AgX) and the desert canvas (ACES)
 *  show identical pixels at the hand-off. It is a pure function of `cover` (0 clear .. 1 white) and `travel`. */
import * as THREE from 'three';
import { asset } from '@/lib/asset';

let atlas: Promise<THREE.Texture> | null = null;
/** Six cumulus sprites, 3 x 2. Values are display (sRGB) values; clone and set a colour space to light them. */
export function loadPuffAtlas() {
  atlas ??= new THREE.TextureLoader().loadAsync(asset('/textures/scene01/v4/puffs.webp')).then(t => { t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4; return t; });
  atlas.catch(() => { atlas = null; });
  return atlas;
}
/** UV of tile k in the atlas (TextureLoader flips Y, so row 0 is the top half). */
export const TILE_GLSL = 'vec2 tileUv(vec2 uv, float k){ float row = floor(k / 3.0 + 0.001), col = k - row * 3.0; return vec2((col + uv.x) / 3.0, (1.0 - row + uv.y) / 2.0); }';

const N = 30;
const rnd = (i: number) => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

export function createCloudDeck(texture: THREE.Texture) {
  const u = { uMap: { value: texture }, uCover: { value: 0 }, uTravel: { value: 0 }, uAspect: { value: 1.78 } };
  const veil = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthTest: false, depthWrite: false,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `uniform float uCover; uniform float uTravel; uniform float uAspect; varying vec2 vUv;
      float h(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      float nz(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      float fbm(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++){ s += a * nz(p); p = p * 2.07 + 11.3; a *= 0.5; } return s; }
      void main(){
        vec2 p = (vUv - 0.5) * vec2(uAspect, 1.0) / (1.0 + 0.16 * uTravel * step(0.0, uTravel) + 0.05 * uTravel);
        float n = fbm(p * 4.2 + 7.0);
        vec3 col = mix(vec3(0.735, 0.762, 0.815), vec3(0.872, 0.884, 0.902), smoothstep(0.30, 0.68, n));
        float a = smoothstep(0.18, 0.95, uCover + (n - 0.5) * 0.7 * (1.0 - uCover));
        gl_FragColor = vec4(col, a);
      }` }));
  const geo = new THREE.InstancedBufferGeometry(); const quad = new THREE.PlaneGeometry(1, 1);
  geo.index = quad.index; geo.setAttribute('position', quad.attributes.position); geo.setAttribute('uv', quad.attributes.uv); geo.instanceCount = N;
  const pos = new THREE.InstancedBufferAttribute(new Float32Array(N * 2), 2).setUsage(THREE.DynamicDrawUsage), data = new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('iPos', pos); geo.setAttribute('iData', data);
  const puffs = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthTest: false, depthWrite: false,
    vertexShader: `${TILE_GLSL}
      attribute vec2 iPos; attribute vec3 iData; uniform float uAspect; varying vec2 vUv; varying float vA;
      void main(){ float size = abs(iData.x); vec2 q = uv; if (iData.x < 0.0) q.x = 1.0 - q.x; vUv = tileUv(q, iData.y); vA = iData.z;
        vec2 p = iPos + position.xy * size; gl_Position = vec4(p.x / uAspect, p.y, 0.0, 1.0); }`,
    fragmentShader: 'uniform sampler2D uMap; varying vec2 vUv; varying float vA; void main(){ vec4 t = texture2D(uMap, vUv); float a = t.a * vA; if (a < 0.004) discard; gl_FragColor = vec4(mix(t.rgb, vec3(0.83, 0.85, 0.88), 0.42), a); }' }));   // low contrast: soft vapour, not separate balls
  veil.frustumCulled = puffs.frustumCulled = false; puffs.renderOrder = 1;
  const scene = new THREE.Scene(); scene.add(veil, puffs); const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const seeds = Array.from({ length: N }, (_, i) => {
    const ang = i * 2.399963, rad = Math.sqrt((i + 0.5) / N);   // even spread over the frame
    return { x: Math.cos(ang) * rad, y: Math.sin(ang) * rad, phase: rnd(i), size: 1.0 + 1.5 * rnd(i + 90), kind: i % 6, flip: rnd(i + 180) < 0.5 ? -1 : 1, at: 0.02 + 0.5 * rnd(i + 270) };
  });
  const order = seeds.map((s, i) => ({ i, z: 0 }));
  return {
    /** Draws over whatever is on screen. */
    draw(renderer: THREE.WebGLRenderer, cover: number, travel: number, aspect: number) {
      if (cover <= 0.002) return;
      u.uCover.value = cover; u.uTravel.value = travel; u.uAspect.value = aspect;
      for (const o of order) { const z = seeds[o.i].phase + travel * 0.45; o.z = z - Math.floor(z); }
      order.sort((a, b) => a.z - b.z);   // far puffs first
      const wide = Math.max(0.75, aspect);
      order.forEach(({ i, z }, k) => {
        const s = seeds[i], reach = 0.62 + 0.95 * z;   // descending: puffs grow and leave through the edges
        pos.setXY(k, s.x * wide * 1.15 * reach, s.y * 1.05 * reach);
        const on = Math.min(1, Math.max(0, (cover - s.at) / 0.3));
        data.setXYZ(k, s.flip * s.size * (0.55 + 1.05 * z * z), s.kind, 0.78 * on * Math.min(1, z / 0.25) * Math.min(1, (1 - z) / 0.3) * Math.min(1, 0.35 + cover));
      });
      pos.needsUpdate = data.needsUpdate = true;
      const auto = renderer.autoClear; renderer.autoClear = false; renderer.setRenderTarget(null); renderer.render(scene, camera); renderer.autoClear = auto;
    },
    scene, camera,
    dispose() { veil.geometry.dispose(); (veil.material as THREE.Material).dispose(); geo.dispose(); quad.dispose(); (puffs.material as THREE.Material).dispose(); },
  };
}
export type CloudDeck = ReturnType<typeof createCloudDeck>;
