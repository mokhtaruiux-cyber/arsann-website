/** Gold digital link: the lead turns to neon gold from the man's hand to the horse, breaks into gold pixels behind the
 *  front, and the halter lights up. Everything is a function of scroll progress, so scrolling back rewinds it. */
import * as THREE from 'three';
import { GOLD, goldAnchor } from '@/lib/scene01/goldLink';

const ss = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const PIXELS = 900;
const CELL = 'float gcell(vec3 p) { return fract(sin(dot(floor(p), vec3(12.99, 78.23, 37.72))) * 43758.5453); }';

export function createGoldLink(root: THREE.Object3D, scene: THREE.Scene) {
  let rein: THREE.SkinnedMesh | null = null, hand: THREE.Object3D | null = null;
  const brass = new Set<THREE.MeshStandardMaterial>(), straps = new Set<THREE.MeshStandardMaterial>();
  root.traverse(o => {
    const m = o as THREE.Mesh;
    if (/RightHandMiddle1$/.test(o.name)) hand = o;
    if (!m.isMesh) return;
    if (/Rein.braid/i.test(o.name)) rein = o as THREE.SkinnedMesh;
    const mat = m.material as THREE.MeshStandardMaterial; if (/brass/i.test(mat.name)) brass.add(mat); else if (/Saddle leather/i.test(mat.name)) straps.add(mat);
  });
  if (!rein || !hand) return null;
  const lead = rein as THREE.SkinnedMesh;

  // Path coordinate from the rig: bone 0 sits at the halter, the bone nearest the hand is 0 on the path, the loose end is negative.
  root.updateMatrixWorld(true);
  const bones = lead.skeleton.bones.map(b => ({ bone: b, n: Number(/(\d+)$/.exec(b.name)?.[1] ?? 0) })).sort((a, b) => a.n - b.n).map(b => b.bone);
  const at = new THREE.Vector3(), grip = (hand as THREE.Object3D).getWorldPosition(new THREE.Vector3());
  let handBone = 1, best = Infinity;
  bones.forEach((b, i) => { const d = b.getWorldPosition(at).distanceTo(grip); if (d < best) { best = d; handBone = i; } });
  const indexOf = lead.skeleton.bones.map(b => bones.indexOf(b));
  const geo = lead.geometry, si = geo.getAttribute('skinIndex'), sw = geo.getAttribute('skinWeight'), path = new Float32Array(si.count);
  for (let v = 0; v < si.count; v++) {
    let idx = 0, total = 0;
    for (let k = 0; k < 4; k++) { const w = sw.getComponent(v, k); idx += w * indexOf[si.getComponent(v, k)]; total += w; }
    path[v] = (handBone - idx / (total || 1)) / handBone;   // 0 at the hand, 1 at the halter
  }
  geo.setAttribute('aPath', new THREE.BufferAttribute(path, 1));
  const tailEnd = (handBone - (bones.length - 1)) / handBone;

  const u = { uFront: { value: -1 }, uBreak: { value: -1 }, uTime: { value: 0 } };
  const leather = lead.material as THREE.MeshStandardMaterial;
  leather.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aPath;\nvarying float vPath;\nvarying vec3 vCell;')
      .replace('#include <skinning_vertex>', '#include <skinning_vertex>\nvPath = aPath;\nvCell = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nuniform float uFront; uniform float uBreak; uniform float uTime; varying float vPath; varying vec3 vCell;\n${CELL}`)
      .replace('#include <opaque_fragment>', `
        float lit = smoothstep(0.0, 0.05, uFront - vPath);
        float gone = uBreak - vPath;
        float cell = gcell(vCell * 70.0);
        if (gone > cell * 0.22) discard;
        float pulse = step(0.72, fract(vPath * 11.0 - uTime * 1.6)) * (0.55 + 0.45 * gcell(vCell * 110.0));
        float head = exp(-pow((uFront - vPath) * 16.0, 2.0)) * step(-0.5, uFront);
        float edge = step(0.0, gone + 0.05) * step(-0.5, uBreak);
        outgoingLight = mix(outgoingLight, vec3(1.35, 0.62, 0.04) + vec3(1.4, 0.95, 0.35) * pulse, lit);
        outgoingLight += vec3(3.0, 2.1, 0.9) * (head + edge * lit * 0.5);
        #include <opaque_fragment>`);
  };
  leather.customProgramCacheKey = () => 'arsann-gold-lead-v1'; leather.needsUpdate = true;

  // Neon halo: the same skinned lead, pushed out a little, drawn as a soft amber glow.
  const haloMat = new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false,
    vertexShader: `#include <common>
      #include <skinning_pars_vertex>
      attribute float aPath; varying float vPath; varying float vRim;
      void main() {
        #include <beginnormal_vertex>
        #include <skinbase_vertex>
        #include <skinnormal_vertex>
        #include <begin_vertex>
        #include <skinning_vertex>
        vec4 mv = modelViewMatrix * vec4(transformed, 1.0); vec3 n = normalize(normalMatrix * objectNormal);
        mv.xyz += n * 0.017; vPath = aPath; vRim = abs(dot(n, normalize(-mv.xyz)));
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `uniform float uFront; uniform float uBreak; uniform float uTime; varying float vPath; varying float vRim;
      void main() {
        float a = smoothstep(0.0, 0.06, uFront - vPath) * (1.0 - smoothstep(-0.02, 0.1, uBreak - vPath));
        a *= pow(vRim, 2.0) * (0.55 + 0.25 * sin(vPath * 40.0 - uTime * 9.0));
        if (a < 0.01) discard;
        gl_FragColor = vec4(1.0, 0.70, 0.14, a);
      }` });
  const halo = new THREE.SkinnedMesh(geo, haloMat);
  halo.name = 'ARSANN - gold halo'; halo.frustumCulled = false; halo.renderOrder = 3; halo.position.copy(lead.position); halo.quaternion.copy(lead.quaternion); halo.scale.copy(lead.scale);
  lead.parent!.add(halo); halo.bind(lead.skeleton, lead.bindMatrix);

  // Gold pixels that leave the lead as it breaks up and drift on towards the horse.
  const rnd = (i: number) => { const s = Math.sin(i * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };
  const seeds = Array.from({ length: PIXELS }, (_, i) => ({ s: tailEnd + (1 - tailEnd) * rnd(i * 5), a: rnd(i * 5 + 1) - .5, b: rnd(i * 5 + 2), c: rnd(i * 5 + 3) - .5, size: rnd(i * 5 + 4) }));
  const pos = new Float32Array(PIXELS * 3), alpha = new Float32Array(PIXELS), size = new Float32Array(seeds.map(p => .35 + .65 * p.size * p.size));
  const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); pg.setAttribute('aAlpha', new THREE.BufferAttribute(alpha, 1)); pg.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  const pixelMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uPx: { value: 800 } },
    vertexShader: 'attribute float aAlpha; attribute float aSize; uniform float uPx; varying float vA; varying float vS; void main(){ vA = aAlpha; vS = aSize; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = clamp(uPx * 0.017 * aSize / -mv.z, 1.0, 22.0); }',
    fragmentShader: 'varying float vA; varying float vS; void main(){ vec2 d = abs(gl_PointCoord - 0.5); if (vA <= 0.01) discard; float core = step(max(d.x, d.y), 0.3); gl_FragColor = vec4(mix(vec3(1.0, 0.66, 0.08), vec3(1.0, 0.93, 0.62), core * step(0.6, vS)), vA * mix(0.45, 1.0, core)); }' });
  const pixels = new THREE.Points(pg, pixelMat); pixels.frustumCulled = false; pixels.renderOrder = 4; scene.add(pixels);

  const nodes = bones.map(() => new THREE.Vector3()), p = new THREE.Vector3(), glow = new THREE.Color(1, .55, .06), clip = new THREE.Vector3();
  const update = (progress: number, time: number, camera: THREE.PerspectiveCamera, heightPx: number) => {
    const ig = ss(GOLD.ignite[0], GOLD.ignite[1], progress), br = ss(GOLD.breakUp[0], GOLD.breakUp[1], progress);
    u.uFront.value = ig <= 0 ? -1 : tailEnd - .05 + (1.1 - tailEnd) * ig;
    u.uBreak.value = br <= 0 ? -1 : tailEnd - .05 + (1.3 - tailEnd) * br;
    u.uTime.value = time;
    halo.visible = ig > 0 && br < 1; lead.castShadow = br < .5; pixels.visible = ig > 0;
    const flare = ss(GOLD.halter[0], GOLD.halter[1], progress);
    brass.forEach(m => { m.emissive.copy(glow); m.emissiveIntensity = flare * (3.2 + .6 * Math.sin(time * 6)); });
    straps.forEach(m => { m.emissive.copy(glow); m.emissiveIntensity = flare * (.75 + .15 * Math.sin(time * 6 - 1)); });
    bones.forEach((b, i) => b.getWorldPosition(nodes[i]));
    clip.copy(nodes[0]).project(camera);   // keep the corridor's opening on the halter clip
    if (clip.z < 1) { goldAnchor.x = Math.min(.85, Math.max(.15, clip.x * .5 + .5)); goldAnchor.y = Math.min(.8, Math.max(.2, .5 - clip.y * .5)); }
    if (!pixels.visible) return;
    pixelMat.uniforms.uPx.value = heightPx;
    seeds.forEach((seed, i) => {
      const age = br <= 0 ? -1 : (u.uBreak.value - seed.s) / .55;
      const x = Math.min(nodes.length - 1.001, Math.max(0, handBone * (1 - seed.s))), k = Math.floor(x);
      p.lerpVectors(nodes[k], nodes[k + 1], x - k);
      // before the break-up a few pixels already shimmer along the lit part
      const shimmer = age < 0 && i % 9 === 0 && u.uFront.value > seed.s;
      const t = Math.max(0, age);
      pos[i * 3] = p.x + seed.a * (.03 + .34 * t) + .22 * t * t * seed.b;
      pos[i * 3 + 1] = p.y + (shimmer ? .03 + .03 * Math.sin(time * 3 + i) : (seed.b - .25) * .42 * t);
      pos[i * 3 + 2] = p.z + seed.c * (.03 + .34 * t) + .3 * t * t * seed.b;
      alpha[i] = shimmer ? .8 : age >= 0 && age < 1 ? 1 - age * age : 0;
    });
    pg.attributes.position.needsUpdate = true; pg.attributes.aAlpha.needsUpdate = true;
  };
  return { update };
}
