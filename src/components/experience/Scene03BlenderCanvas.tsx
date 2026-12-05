'use client';
import { readiness } from '@/lib/engine/readiness';
/** Scene 03 from the Blender v10 work copy (one GLB: horse, man, braided leather lead with snap clip, thobe, shemagh, dunes, strand tail/mane hair; live sand tracks from Scene03SandTracks).
 *  Default heritage scene (owner approved). ?scene03=old falls back to the previous Scene03HorseCanvas.
 *  Camera path = the preview-approved rail (descend from above, orbit horse + man, rein, ring at 100%). The walk loop plays in place. */
import { useEffect, useRef, type RefObject } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { asset } from '@/lib/asset';
import { scene02Progress, scene03Progress } from '@/lib/scene01/progress';
import { scheduler } from '@/lib/engine/scheduler';
import { applyBraid, fixLooks, fixSkin } from './Scene03BlenderFinish';
import { createSandTracks } from './Scene03SandTracks';
import { desertWalk } from '@/lib/scene01/desertWalk';

type Key = { p: number; T: THREE.Vector3; az: number; el: number; R: number; fov: number };
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const C = V(0.45, 0.9, -1.2), HEAD = V(0.87, 1.45, -1.3);
const K: Key[] = [
  { p: 0.00, T: C, az: 0, el: 84, R: 75, fov: 35 },
  { p: 0.15, T: C, az: 8, el: 48, R: 26, fov: 35 },
  { p: 0.30, T: C, az: 14, el: 15, R: 9.5, fov: 35 },
  { p: 0.40, T: V(0.45, 1.0, -2.2), az: 4, el: 6, R: 5.0, fov: 38 },
  { p: 0.50, T: C, az: -55, el: 8, R: 4.2, fov: 35 },
  { p: 0.58, T: HEAD, az: -85, el: 6, R: 2.6, fov: 32 },
  { p: 0.65, T: HEAD, az: -72, el: 5, R: 1.5, fov: 28 },
  { p: 0.75, T: V(0.7, 1.4, -1.5), az: -175, el: 5, R: 1.5, fov: 28 },
  { p: 0.85, T: V(0.5, 1.42, -2.3), az: -262, el: 8, R: 1.1, fov: 28 },
  { p: 1.00, T: V(0.55, 1.35, -1.45), az: -100, el: 3, R: 1.7, fov: 30 },
];
const cr = (a: number, b: number, c: number, d: number, t: number) => { const t2 = t * t, t3 = t2 * t; return .5 * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3); };
const ease = (x: number) => x * x * (3 - 2 * x);
export function sample(p: number) {
  p = Math.min(1, Math.max(0, p)); let i = 0; while (i < K.length - 2 && p > K[i + 1].p) i++;
  const k = (j: number) => K[Math.min(K.length - 1, Math.max(0, j))], t = ease((p - K[i].p) / (K[i + 1].p - K[i].p)), a = k(i - 1), b = k(i), c = k(i + 1), d = k(i + 2);
  const f = (n: 'az' | 'el' | 'R' | 'fov') => cr(a[n], b[n], c[n], d[n], t);
  return { az: f('az'), el: f('el'), R: f('R'), fov: f('fov'), T: V(cr(a.T.x, b.T.x, c.T.x, d.T.x, t), cr(a.T.y, b.T.y, c.T.y, d.T.y, t), cr(a.T.z, b.T.z, c.T.z, d.T.z, t)) };
}

export function Scene03BlenderCanvas({ diveProgressRef = scene02Progress.ref, heritageProgressRef, standalone }: { diveProgressRef?: RefObject<number>; heritageProgressRef?: RefObject<number>; standalone?: boolean }) {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = host.current; if (!el) return;
    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5)); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0; renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.domElement.style.cssText = 'width:100%;height:100%;display:block'; el.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    const sky = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, vertexShader: 'varying vec3 v;void main(){v=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec3 v;void main(){float h=clamp(v.y,0.,1.);vec3 top=vec3(.12,.30,.62),hz=vec3(.80,.86,.92);vec3 c=mix(hz,top,pow(h,.5));if(v.y<0.)c=hz*.95;gl_FragColor=vec4(c,1.);}' }));
    scene.add(sky); scene.background = new THREE.Color(0xc9d6e0); scene.fog = new THREE.Fog(0xd8d4c4, 60, 320);
    const far = new THREE.Mesh(new THREE.PlaneGeometry(40000, 40000), new THREE.MeshStandardMaterial({ color: 0xc4a06c, roughness: 1, metalness: 0 })); far.rotation.x = -Math.PI / 2; far.position.y = -.35; far.receiveShadow = false; scene.add(far);   // horizon sand under the 140 m dune patch
    scene.add(new THREE.HemisphereLight(0xcfe3ff, 0xb98f55, 1.1));
    const sun = new THREE.DirectionalLight(0xfff1d6, 3.2); sun.position.set(-8, 9, 6); sun.castShadow = true; const shadowSize = Math.min(window.matchMedia('(pointer: coarse)').matches ? 2048 : 3072, renderer.capabilities.maxTextureSize); sun.shadow.mapSize.set(shadowSize, shadowSize);
    Object.assign(sun.shadow.camera, { left: -4.2, right: 4.2, top: 4.2, bottom: -4.2, near: 1, far: 40 }); sun.shadow.bias = -0.00025; sun.shadow.normalBias = 0.007; sun.target.position.copy(C); scene.add(sun, sun.target);
    const camera = new THREE.PerspectiveCamera(35, 1, .03, 1000);
    let mixer: THREE.AnimationMixer | null = null, ground: THREE.Object3D | null = null, tracks: ReturnType<typeof createSandTracks> | null = null, ready = false, dead = false; const clock = new THREE.Clock();
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    const fetchModel = async () => { for (let attempt = 0; ; attempt++) { try { return await loader.loadAsync(asset('/models/scene03/heritage-blender.glb') + '?v=20261205a'); } catch (e) { if (dead || attempt >= 2) throw e; await new Promise(r => setTimeout(r, 800 * (attempt + 1))); } } };
    fetchModel().then(g => {
      if (dead) return;
      g.scene.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) { m.castShadow = !/dunes/i.test(m.name); m.receiveShadow = !/beard/i.test(m.name); if ((m as THREE.SkinnedMesh).isSkinnedMesh) m.frustumCulled = false; } });
      applyBraid(g.scene); fixSkin(g.scene); fixLooks(g.scene); scene.add(g.scene);
      g.scene.traverse(o => { if (!ground && /dunes/i.test(o.name)) { ground = o; } }); const loopLen = Math.max(...g.animations.map(a => a.duration), 1 / 24);
      mixer = new THREE.AnimationMixer(g.scene); g.animations.forEach(a => mixer!.clipAction(a).play());
      if (ground) { tracks = createSandTracks(g.scene, mixer, loopLen, ground as THREE.Mesh); scene.add(tracks.points); desertWalk.loop = loopLen; desertWalk.hooves = tracks.feet.filter(f => f.hoof).map(f => f.start); }
      ready = true; el.dataset.glbReady = 'true'; if (!standalone) readiness.mark('desert');
    }).catch(() => { /* the default canvas remains available without the flag */ });
    const resize = () => { const w = Math.max(2, el.clientWidth), h = Math.max(2, el.clientHeight); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); };
    const ro = new ResizeObserver(resize); ro.observe(el); resize();
    const back = V(0, 0, 1), right = V(1, 0, 0), up = V(0, 1, 0);
    const sm = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
    const draw = (p: number, dive: number) => {
      const o = sample(p);
      const az = o.az * Math.PI / 180, el_ = o.el * Math.PI / 180;
      const dir = back.clone().multiplyScalar(Math.cos(az)).addScaledVector(right, Math.sin(az)).multiplyScalar(Math.cos(el_)).addScaledVector(up, Math.sin(el_));
      camera.position.copy(o.T).addScaledVector(dir, o.R);
      // The dive lands on this scene: same descent law as the previous canvas (12 km above the first frame, ^2.7 ease), ending at the rail's first view.
      if (!standalone && dive < 1 && p === 0) camera.position.y += (Math.min(110, 55 / Math.tan(o.fov * Math.max(1, 1.3 / camera.aspect) * Math.PI / 360)) - camera.position.y) * Math.pow(1 - sm((dive - .5) / .5), 1.6);   // clouds hide the altitude: start 110 m up, not 12 km, so the desert is never a flat beige frame
      const fogK = Math.max(1, camera.position.y / 75); (scene.fog as THREE.Fog).near = 60 * fogK; (scene.fog as THREE.Fog).far = 320 * fogK;
      camera.near = Math.max(.03, camera.position.y * .001); camera.far = Math.max(1000, camera.position.y * 5); camera.fov = o.fov * Math.max(1, 1.3 / camera.aspect); camera.updateProjectionMatrix(); camera.lookAt(o.T);
      if (camera.position.y < .25) camera.position.y = .25;
      sky.position.copy(camera.position); sky.scale.setScalar(camera.far / 400 * .8);
      renderer.render(scene, camera);
    };
    const read = () => Math.min(1, Math.max(0, heritageProgressRef?.current ?? (standalone ? 0 : scene03Progress.ref.current)));
    const off = scheduler.add('render', () => { const dt = Math.min(clock.getDelta(), .1); if (!ready || el.parentElement?.style.visibility === 'hidden') return; mixer?.update(dt);
      // The walk cycle plays in place; each footfall presses a print that then travels back with the ground in the sand shader. The dunes themselves never move.
      if (tracks && mixer) { tracks.update(mixer.time); desertWalk.time = mixer.time; } draw(read(), standalone ? 1 : Math.min(1, Math.max(0, diveProgressRef.current ?? 0))); }, 21, 'desert-blender');
    return () => { dead = true; off(); ro.disconnect(); delete el.dataset.glbReady; if (!standalone) readiness.unmark('desert'); renderer.dispose(); scene.traverse(o => { const m = o as THREE.Mesh; m.geometry?.dispose(); (Array.isArray(m.material) ? m.material : [m.material]).forEach(x => x?.dispose()); }); renderer.domElement.remove(); };
  }, [diveProgressRef, heritageProgressRef, standalone]);
  return <div ref={host} className="s03-horse-canvas" style={{ position: 'absolute', inset: 0 }} aria-hidden="true" />;
}
