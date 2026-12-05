/** Live sand tracks for scene 03. The walk plays in place, so the ground is treated as a belt moving back under the walkers.
 *  Footfalls are measured from the animation itself: each hoof and shoe presses its print at the moment it lands, the print then
 *  travels back with the ground, and a puff of grains is kicked up when the foot is released. */
import * as THREE from 'three';

type Foot = { start: number; end: number; x: number; z: number; ex: number; ey: number; ez: number; hoof: boolean };
const SAMPLES = 120, GRAINS = 40;

export function createSandTracks(root: THREE.Object3D, mixer: THREE.AnimationMixer, loop: number, ground: THREE.Mesh) {
  const find = (n: string) => root.getObjectByName(n);
  const specs = [
    ...['f_hoofL', 'f_hoofR', 'r_hoofL', 'r_hoofR'].map(n => ({ a: find('DEF-' + n), b: undefined as THREE.Object3D | undefined, hoof: true })),
    ...['Left', 'Right'].map(s => ({ a: find(`mixamorig${s}Foot`), b: find(`mixamorig${s}ToeBase`), hoof: false })),
  ].filter(s => s.a);
  // sample one loop: heel/ankle point and toe point of every foot in world space
  const tracks = specs.map(() => [] as { a: THREE.Vector3; b: THREE.Vector3 }[]);
  const dir = new THREE.Vector3(), q = new THREE.Quaternion();
  for (let i = 0; i < SAMPLES; i++) {
    mixer.setTime((i / SAMPLES) * loop); root.updateMatrixWorld(true);
    specs.forEach((s, f) => {
      const a = s.a!.getWorldPosition(new THREE.Vector3());
      const b = s.b ? s.b.getWorldPosition(new THREE.Vector3()) : a.clone().add(dir.set(0, 1, 0).applyQuaternion(s.a!.getWorldQuaternion(q)).multiplyScalar(.09));
      tracks[f].push({ a, b });
    });
  }
  mixer.setTime(0);
  const speeds: number[] = [];
  const raw = tracks.map((tr, f) => {
    const minA = Math.min(...tr.map(p => p.a.y)), minB = Math.min(...tr.map(p => p.b.y));
    const down = tr.map(p => Math.min(p.a.y - minA, p.b.y - minB) < (specs[f].hoof ? .022 : .014));
    let best = 0, len = 0;                                   // longest circular run of contact
    for (let i = 0; i < SAMPLES; i++) { if (!down[i] || down[(i + SAMPLES - 1) % SAMPLES]) continue; let n = 0; while (n < SAMPLES && down[(i + n) % SAMPLES]) n++; if (n > len) { len = n; best = i; } }
    for (let n = Math.floor(len * .25); n < Math.floor(len * .65); n++) speeds.push((tr[(best + n + 1) % SAMPLES].b.z - tr[(best + n) % SAMPLES].b.z) / (loop / SAMPLES));
    return { best, len };
  });
  speeds.sort((x, y) => x - y);
  const speed = Math.max(.3, speeds[Math.floor(speeds.length / 2)] ?? .76);
  const feet: Foot[] = tracks.map((tr, f) => {
    const { best, len } = raw[f], hoof = specs[f].hoof, mid = Math.floor(len / 2), m = tr[(best + mid) % SAMPLES], e = tr[(best + len) % SAMPLES];
    const c = m.a.clone().lerp(m.b, hoof ? .55 : .42), end = e.a.clone().lerp(e.b, .8);
    return { start: (best / SAMPLES) * loop, end: (((best + len) % SAMPLES) / SAMPLES) * loop, x: c.x, z: c.z - speed * (mid / SAMPLES) * loop, ex: end.x, ey: Math.max(.02, Math.min(e.a.y, e.b.y) - (hoof ? .02 : .1)), ez: end.z, hoof };
  });

  const u = { uT: { value: 0 }, uA: { value: Array.from({ length: 6 }, (_, i) => new THREE.Vector4(feet[i]?.x ?? 1e4, feet[i]?.z ?? 0, feet[i]?.start ?? 0, feet[i]?.hoof ? 1 : 0)) } };
  const stride = speed * loop;
  const m = ground.material as THREE.MeshStandardMaterial;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPw;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPw = (modelMatrix * vec4(position, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vPw; uniform float uT; uniform vec4 uA[6];
      float oval(vec2 p, vec2 r) { return (length(p / r) - 1.) * min(r.x, r.y); }
      // height of one print in metres (negative = pressed in); p is relative to the print centre, -y points the walking way
      float printShape(vec2 p, float hoof) {
        p += .0022 * vec2(sin(p.y * 95. + p.x * 40.), sin(p.x * 85. - p.y * 30.));     // slightly crumbled edges
        float d, h;
        if (hoof > .5) {
          d = oval(p, vec2(.062, .070));
          float frog = max(oval(p - vec2(0., .034), vec2(.026, .048)), -p.y + .002);   // raised V at the back of the hoof
          h = -.022 * smoothstep(.012, -.014, d) + .014 * smoothstep(.010, -.008, frog);
        } else {
          d = min(oval(p - vec2(0., -.050), vec2(.056, .092)), oval(p - vec2(0., .082), vec2(.043, .055)));
          d = min(d, oval(p - vec2(0., .025), vec2(.036, .060)));
          h = -.019 * smoothstep(.012, -.012, d) - .005 * smoothstep(.0, -.025, oval(p - vec2(0., .085), vec2(.04, .05)));
        }
        return h + .007 * exp(-pow((d - .020) / .013, 2.));                  // sand pushed up around the edge
      }
      float sandHeight(vec2 w) {
        float h = 0.;
        for (int i = 0; i < 6; i++) {
          vec4 a = uA[i];
          if (abs(w.x - a.x) > .16) continue;
          float since = uT - a.z;
          float zNow = a.y + ${speed.toFixed(4)} * since;                      // the print pressed at cycle 0, carried back by the ground
          float k = floor((zNow - w.y) / ${stride.toFixed(4)} + .5);
          float age = since - k * ${loop.toFixed(4)};                          // seconds since this footfall landed
          if (age < 0.) continue;
          float press = smoothstep(0., .16, age) * (1. - smoothstep(9., 13., age));
          h += press * printShape(vec2(w.x - a.x, w.y - (zNow - k * ${stride.toFixed(4)})), a.w);
        }
        return h;
      }`)
      .replace('#include <map_fragment>', '#include <map_fragment>\nfloat sh0 = sandHeight(vPw.xz); diffuseColor.rgb *= 1. + clamp(sh0 * 11., -.24, .09);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        vec2 sg = vec2(sandHeight(vPw.xz + vec2(.004, 0.)) - sh0, sandHeight(vPw.xz + vec2(0., .004)) - sh0) / .004;
        normal = normalize(normal + (viewMatrix * vec4(-sg.x, 0., -sg.y, 0.)).xyz * .9);`);
  };
  m.customProgramCacheKey = () => `sand-tracks-v2-${speed.toFixed(3)}-${loop.toFixed(3)}`; m.needsUpdate = true;

  // grains kicked up as each foot leaves the sand
  const pos = new Float32Array(feet.length * GRAINS * 3), alpha = new Float32Array(feet.length * GRAINS);
  const rnd = Array.from({ length: GRAINS * 4 }, (_, i) => { const s = Math.sin(i * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); });
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('aAlpha', new THREE.BufferAttribute(alpha, 1));
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uScale: { value: 900 } },
    vertexShader: 'attribute float aAlpha;uniform float uScale;varying float vA;void main(){vA=aAlpha;vec4 mv=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*mv;gl_PointSize=min(9.,uScale*.011/-mv.z);}',
    fragmentShader: 'varying float vA;void main(){float d=length(gl_PointCoord-.5);if(d>.5||vA<=0.)discard;gl_FragColor=vec4(.66,.50,.30,vA);\n#include <colorspace_fragment>\n}' });
  const points = new THREE.Points(geo, mat); points.frustumCulled = false;

  const update = (time: number) => {
    u.uT.value = time;
    feet.forEach((f, i) => {
      const age = (((time - f.end) % loop) + loop) % loop, life = f.hoof ? .6 : .45;
      for (let g = 0; g < GRAINS; g++) {
        const j = i * GRAINS + g, r1 = rnd[g * 4], r2 = rnd[g * 4 + 1], r3 = rnd[g * 4 + 2], r4 = rnd[g * 4 + 3];
        const t = age - r4 * .07, on = t > 0 && t < life && time >= f.end;
        const kick = f.hoof ? 1 : .7;
        pos[j * 3] = f.ex + (r1 - .5) * (.08 + .35 * Math.max(0, t));
        pos[j * 3 + 1] = Math.max(.005, f.ey + (.25 + .75 * r2) * kick * Math.max(0, t) - 2.6 * t * t);
        pos[j * 3 + 2] = f.ez + (r3 - .5) * .09 + speed * Math.max(0, t) + (r3 * .35) * kick * Math.max(0, t);
        alpha[j] = on ? .85 * (1 - t / life) : 0;
      }
    });
    geo.attributes.position.needsUpdate = true; geo.attributes.aAlpha.needsUpdate = true;
  };
  update(0);
  return { points, update, speed, feet };
}
