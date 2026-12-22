'use client';
import { adaptiveDpr, isPhone } from '@/lib/engine/adaptiveDpr';
import { createFxaa } from '@/lib/engine/fxaa';
import { readiness } from '@/lib/engine/readiness';
import { adopt, perf, PERF_BUILD } from '@/lib/perf/flags';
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
import { applyBraid, fixLooks, fixSkin, holdStillChannels } from './Scene03BlenderFinish';
import { createSandTracks } from './Scene03SandTracks';
import { createGoldLink } from './Scene03GoldLink';
import { desertWalk } from '@/lib/scene01/desertWalk';
import { landingCloudCover, makeDesertDiveAtmosphere, RIYADH } from './DesertDiveAtmosphere';
import { diveCamera } from '@/lib/scene01/warp';
import { createCloudDeck, loadPuffAtlas, type CloudDeck } from '@/lib/scene01/cloudDeck';
import { altitude, farDunes, horizonSand } from './Scene03FarDunes';
import { createDesertPlants } from './Scene03DesertPlants';
import { handoff } from '@/lib/engine/handoff';
import { feature } from '@/lib/engine/features';
import { gfx } from '@/lib/engine/stability';
import { quality } from '@/lib/perf/quality';
import { desertModelUrl } from '@/lib/engine/lookahead';
import { sceneFile } from '@/lib/engine/sceneStore';
import { overrides, registry } from '@/lib/engine/registry';
const STUDIO = process.env.NEXT_PUBLIC_STUDIO === '1';   // ARS-199: development builds with ARSANN Studio (never set for the published site)

type Key = { p: number; T: THREE.Vector3; az: number; el: number; R: number; fov: number };
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const C = V(0.45, 0.9, -1.2), HEAD = V(0.87, 1.45, -1.3);
const K: Key[] = [
  { p: 0.00, T: C, az: 0, el: 84, R: 75, fov: 35 },
  { p: 0.15, T: C, az: 8, el: 48, R: 26, fov: 35 },
  { p: 0.30, T: C, az: 14, el: 15, R: 9.5, fov: 35 },
  // Owner 2026-12-13: only the horse's right side (positive az); the orbit round its left side is gone and the scene is shorter.
  { p: 0.40, T: V(0.45, 1.0, -2.0), az: 26, el: 7, R: 5.0, fov: 38 },
  { p: 0.52, T: C, az: 68, el: 8, R: 4.2, fov: 35 },                           // side by side with the horse, from its right
  { p: 0.64, T: HEAD, az: 82, el: 6, R: 2.0, fov: 30 },
  { p: 0.75, T: V(0.6, 1.2, -1.6), az: 108, el: 8, R: 2.5, fov: 32 },
  { p: 0.85, T: V(0.42, 0.95, -1.75), az: 123, el: 9, R: 2.4, fov: 32 },    // the whole lead, hand to halter, as the gold starts
  { p: 0.93, T: V(0.68, 1.1, -1.38), az: 117, el: 8, R: 1.8, fov: 31 },     // follow it to the horse
  { p: 1.00, T: V(0.88, 1.27, -1.09), az: 112, el: 5, R: 0.85, fov: 30 },   // into the halter ring: the corridor opens here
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
  const host = useRef<HTMLDivElement>(null); const label = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = host.current; if (!el) return;
    // ARS-170: each step of the preparation is named in the graphics record (lib/engine/stability.ts), so a GPU fault can be laid against
    // it; diagnostics builds with ?p7=+desertstep also space the steps 1.5 s apart (0.4 s between textures and between meshes)
    const STEP = PERF_BUILD && feature('desertstep'), gap = (ms: number) => STEP ? new Promise<void>(r => setTimeout(r, ms)) : Promise.resolve();
    gfx.stage('desert:context');
    const q = quality().desert;   // ARS-121: pixel ratio, MSAA and shadow size from the quality preset (?quality=legacy: as before)
    const renderer = new THREE.WebGLRenderer({ antialias: q.msaa, powerPreference: 'high-performance' });
    renderer.setPixelRatio(q.dpr); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0; renderer.outputColorSpace = THREE.SRGBColorSpace;
    // ARS-122 W7 (?p3=-desertwarm: off): PCF, not PCFSoftShadowMap: three r187 no longer has the soft type and switched to PCF at the first
    // shadow pass, after the warm-up had compiled every program for the other shadow type (the same picture: PCF is what was drawn)
    const WARM_W7 = feature('desertwarm');
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = WARM_W7 ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap; adopt(renderer, 'desert'); const fxaa = q.fxaa ? createFxaa(renderer) : null; void fxaa?.compile(); renderer.domElement.style.cssText = 'width:100%;height:100%;display:block'; el.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    const sky = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, vertexShader: 'varying vec3 v;void main(){v=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec3 v;void main(){float h=clamp(v.y,0.,1.);vec3 top=vec3(.12,.30,.62),hz=vec3(.80,.86,.92);vec3 c=mix(hz,top,pow(h,.5));if(v.y<0.)c=hz*.95;gl_FragColor=vec4(c,1.);}' }));
    scene.add(sky); scene.background = new THREE.Color(0xc9d6e0); const fogObj = new THREE.Fog(0xd8d4c4, 60, 320); scene.fog = fogObj;
    const far = new THREE.Mesh(new THREE.PlaneGeometry(40000, 40000), new THREE.MeshStandardMaterial({ color: 0xc4a06c, roughness: 1, metalness: 0 })); far.rotation.x = -Math.PI / 2; far.position.y = -.35; far.receiveShadow = false; scene.add(far);   // horizon sand under the 140 m dune patch
    scene.add(new THREE.HemisphereLight(0xcfe3ff, 0xb98f55, 1.1));
    const sun = new THREE.DirectionalLight(0xfff1d6, 3.2); sun.position.set(-8, 9, 6); sun.castShadow = true; const shadowSize = Math.min(q.shadow, renderer.capabilities.maxTextureSize); sun.shadow.mapSize.set(shadowSize, shadowSize);
    Object.assign(sun.shadow.camera, { left: -4.2, right: 4.2, top: 4.2, bottom: -4.2, near: 1, far: 40 }); sun.shadow.bias = -0.00025; sun.shadow.normalBias = 0.007; sun.target.position.copy(C); scene.add(sun, sun.target);
    const camera = new THREE.PerspectiveCamera(35, 1, .03, 1000);
    scene.add(camera); const atmosphere = makeDesertDiveAtmosphere(scene, camera);   // the dive's clouds, arcs and RIYADH marker live over this same desert
    let mixer: THREE.AnimationMixer | null = null, deck: CloudDeck | null = null, ground: THREE.Object3D | null = null, gold: ReturnType<typeof createGoldLink> = null, tracks: ReturnType<typeof createSandTracks> | null = null, plants: ReturnType<typeof createDesertPlants> | null = null, ready = false, dead = false; const clock = new THREE.Clock();
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    // ARS-125 (?p4=-lookahead: the loader downloads it, as before): the model comes through the scene store, where the look-ahead may
    // already have put it (or is still downloading it: this then shares that download); the same bytes, parsed the same way
    const fetchModel = async () => { for (let attempt = 0; ; attempt++) { try {
      if (!feature('lookahead')) return await loader.loadAsync(asset('/models/scene03/heritage-blender.glb') + '?v=20261205a');
      gfx.stage('desert:glb-fetch'); const url = desertModelUrl(), bytes = await (await sceneFile(url)).arrayBuffer(); await gap(1500);
      gfx.stage('desert:glb-decode'); return await loader.parseAsync(bytes, THREE.LoaderUtils.extractUrlBase(url));
    } catch (e) { if (dead || attempt >= 2) throw e; await new Promise(r => setTimeout(r, 800 * (attempt + 1))); } } };
    const atlas = loadPuffAtlas().catch(() => null);   // the dive's clouds: the same sprites the Earth ends on
    Promise.all([fetchModel(), atlas]).then(async v => { await gap(1500); return v; }).then(([g, puffs]) => {
      if (dead) return; gfx.stage('desert:build');
      if (puffs) deck = createCloudDeck(puffs);
      g.scene.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) { m.castShadow = !/dunes/i.test(m.name); m.receiveShadow = !/beard/i.test(m.name); if ((m as THREE.SkinnedMesh).isSkinnedMesh) m.frustumCulled = false; } });
      applyBraid(g.scene); fixSkin(g.scene); fixLooks(g.scene); scene.add(g.scene);
      g.scene.traverse(o => { if (!ground && /dunes/i.test(o.name)) { ground = o; } }); const loopLen = Math.max(...g.animations.map(a => a.duration), 1 / 24);
      gfx.stage('desert:animation');
      if (feature('deserthold')) { const n = holdStillChannels(g.scene, g.animations); if (PERF_BUILD) console.info(`[desert] ${n} still animation channels set once (ARS-167)`); }
      mixer = new THREE.AnimationMixer(g.scene); g.animations.forEach(a => mixer!.clipAction(a).play());
      gfx.stage('desert:terrain');
      if (ground) { const patch = ground as THREE.Mesh, sand = patch.material as THREE.MeshStandardMaterial; horizonSand(patch, far);
        // ARS-192 (?p11=+desertfix, candidate): from 30 m up the plane (two 40 km triangles) wins the depth test against the dunes 0.35 m
        // above it in places; a weaker offset (4, 4) only shrank the patch
        if (feature('desertfix')) Object.assign(far.material as THREE.Material, { polygonOffset: true, polygonOffsetFactor: 16, polygonOffsetUnits: 64 });
        tracks = createSandTracks(g.scene, mixer, loopLen, patch);
        const centre = new THREE.Box3().setFromObject(patch).getCenter(new THREE.Vector3()); farDunes(sand, new THREE.Vector2(centre.x, centre.z)); sand.transparent = true; sand.depthWrite = true; patch.renderOrder = -1; scene.add(tracks.points); desertWalk.loop = loopLen; desertWalk.hooves = tracks.feet.filter(f => f.hoof).map(f => f.start);
        try { plants = createDesertPlants(scene, patch, C); } catch (e) { console.warn('desert shrubs skipped', e); } }
      mixer.update(0);
      // ARS-154 (?p5=-desertcull): the figures (horse, rider, clothes, hair, halter, lead: every mesh of the model except the dunes and what
      // lies buried under them) and one sphere round all of them and the shadow they throw (their height over the tangent of the sun's
      // elevation, plus room for the walk played in place). Collected before the gold link adds its halo, whose visibility it keeps itself.
      if (feature('desertcull')) { g.scene.updateMatrixWorld(true); const box = new THREE.Box3(), b = new THREE.Box3();
        g.scene.traverse(o => { const m = o as THREE.Mesh; if (!m.isMesh || o === ground || /dunes/i.test(m.name)) return;
          const sk = m as THREE.SkinnedMesh; if (sk.isSkinnedMesh) { sk.computeBoundingBox(); b.copy(sk.boundingBox!); } else { m.geometry.computeBoundingBox(); b.copy(m.geometry.boundingBox!); }
          b.applyMatrix4(m.matrixWorld); if (b.max.y < -1) return;   // parked under the dunes (the old light-path ribbon at -499 m): never seen, left alone
          figures.push(m); box.union(b); });
        if (!box.isEmpty()) { const sp = box.getBoundingSphere(new THREE.Sphere()), up = sun.position.clone().normalize().y;
          figureSphere = new THREE.Sphere(sp.center, sp.radius + Math.max(0, box.max.y) * Math.sqrt(1 - up * up) / up + 0.5); }
        if (process.env.NODE_ENV !== 'production' || PERF_BUILD) Object.assign(window, { __desertFigures: { get sphere() { return figureSphere; }, get out() { return figuresOut; }, get camera() { return camera; }, get height() { return renderer.domElement.height; }, count: figures.length, box, figures } }); }   // dev and diagnostics builds only
      // ARS-167 (diagnostics builds only, test switches that change the picture; production never reads them): what each part of the
      // desert costs on a phone. ?perf=notransmission hides the horse's corneas, the only transmissive material (three.js then skips its
      // second, full drawing of every opaque object); nostrands hides the horse hair, beard and eyebrow strands; notwoside draws every
      // material front side only; noanim (below) holds the walk.
      if (PERF_BUILD) g.scene.traverse(o => { const m = o as THREE.Mesh; if (!m.isMesh) return;
        for (const mat of (Array.isArray(m.material) ? m.material : [m.material]) as THREE.MeshPhysicalMaterial[]) {
          if (perf.off('transmission') && mat.transmission > 0) mat.visible = false;
          if (perf.off('strands') && /hair|beard|eyebrow/i.test(m.name + ' ' + mat.name)) mat.visible = false;
          if (perf.off('twoside')) mat.side = THREE.FrontSide; } });
      gold = createGoldLink(g.scene, scene);
      gfx.stage('desert:built');
      void prewarm().then(() => { if (dead) return; ready = true; el.dataset.glbReady = 'true'; if (!standalone) readiness.mark('desert'); });
    }).catch((e: unknown) => { console.error("desert scene failed to prepare", e); });
    // ARS-154: the figures are left out of the picture and the shadow pass while their sphere is under a pixel across on this canvas
    // (projected radius x 1.5 for the stretch towards the screen's edges, under half a pixel). Phones high in the dive only: a desktop canvas
    // (1964 px tall) never gets there from 12 km; every pixel stays as it was (checked against ?p5=-desertcull)
    const figures: THREE.Object3D[] = []; let figureSphere: THREE.Sphere | null = null, figuresOut = false;
    const placeFigures = () => {
      if (!figureSphere) return;
      const d = camera.position.distanceTo(figureSphere.center), r = figureSphere.radius;
      const out = d > r && Math.tan(Math.asin(r / d)) / Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * renderer.domElement.height / 2 * 1.5 < 0.5;
      if (out !== figuresOut) { figuresOut = out; for (const m of figures) m.visible = !out; }
    };
    let firstDrawn = false, beat = 0;
    let released = false;   // ARS-095: phones give back the drawing buffers while the car covers the desert (see below)
    let shown = false, shownP = -1, shownDive = -1;   // ARS-120: the canvas holds a frame drawn at this story position and size (a resize clears it)
    const resize = () => { if (released) return; const w = Math.max(2, el.clientWidth), h = Math.max(2, el.clientHeight); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); shown = false; };
    const ro = new ResizeObserver(resize); ro.observe(el); resize();
    const target = new THREE.Vector3();
    const back = V(0, 0, 1), right = V(1, 0, 0), up = V(0, 1, 0);
    const sm = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
    // ARS-152: while ARSANN Studio holds the engine clock (scheduler.frozen: Studio and its visual pass only; never set on the site), the
    // desert's idle motion reads that clock: the horse's walk, the gold link's pulse and dust, the dive's arcs, clouds and marker. Otherwise
    // they keep their own time exactly as before.
    const idleTime = () => scheduler.frozen ? scheduler.ambient() : performance.now() / 1000;
    let rec: { from: number; to: number; view: [number, number, number] } | null = null;   // ARS-167: film recording (diagnostics builds)
    const draw = (p: number, dive: number) => {
      const cam = standalone ? dive : diveCamera(dive);   // ARS-211: the camera starts lower; the clouds and the copy keep the landing's own progress
      const o = sample(p);
      const az = o.az * Math.PI / 180, el_ = o.el * Math.PI / 180;
      const dir = back.clone().multiplyScalar(Math.cos(az)).addScaledVector(right, Math.sin(az)).multiplyScalar(Math.cos(el_)).addScaledVector(up, Math.sin(el_));
      camera.position.copy(o.T).addScaledVector(dir, o.R);
      // The whole dive happens over this desert: start 12 km above Riyadh (north up) and descend to the rail's first view.
      let fov = o.fov * Math.max(1, 1.3 / camera.aspect); target.copy(o.T);
      const diving = !standalone && cam < 1 && p === 0, wide = diving ? sm((cam - .58) / .42) : 1;
      if (diving) {
        const descent = sm((cam - .05) / .95), approach = sm((cam - .43) / .57);
        camera.position.set(camera.position.x * approach, camera.position.y + (12000 - camera.position.y) * Math.pow(1 - descent, 2.7), THREE.MathUtils.lerp(.01, camera.position.z, approach));
        target.multiplyScalar(approach); fov = THREE.MathUtils.lerp(53, fov, wide);
      }
      // ARS-167 (film recording, diagnostics builds only): the film's camera holds every live view of the screens it will be shown on (width
      // over height from rec[0] to rec[1]; the live vertical view widens on narrow screens, the dive's does not), so the page can cut each
      // screen's own view out of it exactly. Recorded per frame: the rail's view, how far the dive has widened it, the film's half-view tangent.
      if (PERF_BUILD && rec) { const tanAt = (A: number) => Math.tan(THREE.MathUtils.degToRad(diving ? THREE.MathUtils.lerp(53, o.fov * Math.max(1, 1.3 / A), wide) : o.fov * Math.max(1, 1.3 / A)) / 2);
        let tv = 0, th = 0; for (let i = 0; i <= 32; i++) { const A = rec.from + (rec.to - rec.from) * i / 32, t = tanAt(A); tv = Math.max(tv, t); th = Math.max(th, t * A); }
        const T = Math.max(tv, th / camera.aspect); fov = THREE.MathUtils.radToDeg(2 * Math.atan(T)); rec.view = [o.fov, diving ? wide : 1, T]; }
      const fogK = Math.max(1, camera.position.y / 75); fogObj.near = 60 * fogK; fogObj.far = 320 * fogK;
      // ARS-199: ARSANN Studio's desert controls (production defaults: exposure 1.0, fog and shadows on, as before)
      renderer.toneMappingExposure = overrides.desertExposure; scene.fog = overrides.desertFog ? fogObj : null; sun.castShadow = overrides.desertShadows;
      camera.near = Math.max(.03, camera.position.y * .001); camera.far = Math.max(1000, camera.position.y * 5); camera.fov = fov; camera.updateProjectionMatrix(); camera.lookAt(target);
      if (camera.position.y < .25) camera.position.y = .25;
      desertWalk.dist = camera.position.distanceTo(C);
      altitude.value = sm((camera.position.y - 85) / 140); plants?.update(camera.position.y); if (ready) placeFigures();   // (not in the warm-up, which shows the meshes one by one)
      sky.position.copy(camera.position); sky.scale.setScalar(camera.far / 400 * .8);
      camera.updateMatrixWorld(); gold?.update(p, idleTime(), camera, renderer.domElement.height);
      atmosphere.update(standalone ? 1 : cam, idleTime(), label.current, el.clientWidth, el.clientHeight, !standalone && feature('shortdive') ? dive : undefined);
      renderer.render(scene, camera);
      if (perf.on('clouds')) deck?.draw(renderer, standalone ? 0 : landingCloudCover(dive), dive * 5, camera.aspect);
      fxaa?.apply();   // ARS-121: FXAA instead of MSAA when the preset asks
    };
    const read = () => Math.min(1, Math.max(0, heritageProgressRef?.current ?? (standalone ? 0 : scene03Progress.ref.current)));
    // Pay the one-off GPU costs while the canvas is still hidden, so the first visible desert frame does not freeze the scroll:
    // compile the programs off the main thread, upload one texture per frame, then draw mesh by mesh (shadow programs and geometry).
    const nextFrame = () => new Promise<void>(r => requestAnimationFrame(() => r()));
    // compileAsync(scene) never covers the shadow pass: compile stand-ins with the properties three's shadow map will use (same method as the dive canvas, ARS-035).
    const depthProxies: THREE.Material[] = [];   // kept until unmount so the programs stay cached
    const compileShadowDepth = async () => {
      const flip: Record<number, THREE.Side> = { [THREE.FrontSide]: THREE.BackSide, [THREE.BackSide]: THREE.FrontSide, [THREE.DoubleSide]: THREE.DoubleSide };
      const depthScene = new THREE.Scene();
      scene.traverse(o => { const m = o as THREE.Mesh; if (!m.isMesh || !m.castShadow) return; const src = (Array.isArray(m.material) ? m.material[0] : m.material) as THREE.MeshStandardMaterial;
        const d = new THREE.MeshDepthMaterial({ side: src.shadowSide ?? flip[src.side], map: src.map, alphaMap: src.alphaMap, alphaTest: src.alphaToCoverage ? .5 : src.alphaTest }); depthProxies.push(d);
        const proxy = m.clone(false); proxy.material = d; depthScene.add(proxy); });   // clone keeps skinning and morph targets, which change the program
      const rt = new THREE.WebGLRenderTarget(1, 1), prev = renderer.getRenderTarget(), fog = scene.fog;
      scene.fog = null; renderer.setRenderTarget(rt); const done = renderer.compileAsync(depthScene, sun.shadow.camera, scene); renderer.setRenderTarget(prev); scene.fog = fog;
      await done; rt.dispose();
    };
    const prewarm = async () => {
      // ARS-167: a lost context during this preparation is recorded as the desert's (lib/engine/stability.ts; the car's phases take precedence)
      if (!gfx.phase().startsWith('car:')) gfx.setPhase('desert:prepare');
      try { await prewarmSteps(); gfx.stage('desert:ready'); } finally { if (gfx.phase() === 'desert:prepare') gfx.setPhase('idle'); }
    };
    const prewarmSteps = async () => {
      let linear: THREE.WebGLRenderTarget | null = null;   // ARS-122 W7: a 1x1 target, for the transmission pass's programs
      try {
        await gap(1500); gfx.stage('desert:compile'); await renderer.compileAsync(scene, camera);
        // ARS-122 W7: while a transmissive material is on screen (the horse's corneas), three first draws every opaque object again into
        // a linear target without tone mapping: other programs, which the one-mesh-per-frame draws below never need. A phone without
        // KHR_parallel_shader_compile linked all of them in the first full frame (vivo: 1.3 s at the landing). Compile them here as well,
        // and use each once in the one-mesh-per-frame draws below (the first use of a program waits for its link: there it is long done).
        const glass: THREE.Object3D[] = []; scene.traverseVisible(o => { const m = (o as THREE.Mesh).material as THREE.MeshPhysicalMaterial | undefined; if (m && !Array.isArray(m) && m.transmission > 0) glass.push(o); });
        if (WARM_W7 && glass.length) { await gap(1500); gfx.stage('desert:compile-transmission');
          linear = new THREE.WebGLRenderTarget(1, 1); const prev = renderer.getRenderTarget(); glass.forEach(o => { o.visible = false; });
          renderer.setRenderTarget(linear); const done = renderer.compileAsync(scene, camera); renderer.setRenderTarget(prev); glass.forEach(o => { o.visible = true; });
          await done;
        }
        await gap(1500); gfx.stage('desert:compile-shadow'); await compileShadowDepth(); await gap(1500);
        const textures = new Set<THREE.Texture>();
        scene.traverse(o => { const m = o as THREE.Mesh; if (!m.material) return; for (const mat of Array.isArray(m.material) ? m.material : [m.material]) for (const v of Object.values(mat)) if (v instanceof THREE.Texture) textures.add(v); });
        let ti = 0; for (const t of textures) { await nextFrame(); if (dead) return; const im = t.image as { width?: number; height?: number } | null;
          gfx.stage(`desert:texture ${++ti}/${textures.size} ${t.name || 'texture'} ${im?.width ?? '?'}x${im?.height ?? '?'}`); renderer.initTexture(t); await gap(400); }
        if (deck) { await gap(1500); await nextFrame(); if (dead) return; gfx.stage('desert:atlas'); renderer.initTexture((await atlas)!); await renderer.compileAsync(deck.scene, deck.camera); }
        // ARS-122 W7: and draw it once, in a frame of its own, so that its programs' first use (the wait for their link) is here, not in
        // the first dive frame (the next real frame draws over it: the canvas is still hidden)
        if (deck && WARM_W7 && perf.on('clouds')) { await gap(1500); await nextFrame(); if (dead) return; gfx.stage('desert:atlas-draw'); deck.draw(renderer, 1, 0, camera.aspect); }
        await gap(1500);
        // One mesh per frame, so geometry uploads and first-use program work never add up in a single frame.
        const meshes: THREE.Object3D[] = []; scene.traverse(o => { if ((o as THREE.Mesh).isMesh && o.visible) meshes.push(o); });
        const hidden = new Set<THREE.Object3D>(); scene.traverse(o => { if (!o.visible) hidden.add(o); });   // hidden before the warm-up: left so
        meshes.forEach(m => { m.visible = false; });
        // (ARS-122 W7: with frustum culling off, as the car's warm-up does: a mesh outside the view from the start of the walk was skipped
        // here and its program then waited for its link in the landing's first frame)
        const culled = meshes.map(m => m.frustumCulled);
        let mi = 0; try { for (const m of meshes) { await nextFrame(); if (dead) return; gfx.stage(`desert:warm ${++mi}/${meshes.length} ${m.name || 'mesh'}`); await gap(400); m.visible = true; if (WARM_W7) m.frustumCulled = false; draw(0, 1);
          // ARS-122 W7: a group that draw(0, 1) hides (the dive's arcs show only early in the dive) is shown for one more draw of this
          // mesh, so that its program's first use is here too
          const up: THREE.Object3D[] = []; if (WARM_W7) for (let o = m.parent; o; o = o.parent) if (!o.visible && !hidden.has(o)) up.push(o);
          if (up.length) { const au = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false; up.forEach(o => { o.visible = true; });
            try { renderer.render(scene, camera); } finally { up.forEach(o => { o.visible = false; }); renderer.shadowMap.autoUpdate = au; } }
          if (linear && !glass.includes(m)) { const prev = renderer.getRenderTarget(), au = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false;
            try { renderer.setRenderTarget(linear); renderer.render(scene, camera); } finally { renderer.setRenderTarget(prev); renderer.shadowMap.autoUpdate = au; } }
          m.visible = false; } }
        finally { meshes.forEach((m, i) => { m.visible = true; m.frustumCulled = culled[i]; }); linear?.dispose(); linear = null; }
      } catch { /* warming is an optimisation: the scene still draws without it */ }
    };
    // ARS-071: skip the frame when nobody can see the desert. The hide flag is set on the scene wrapper (.s02-canvas), not on el's own parent,
    // so the old check never fired and the desert rendered behind the Earth and behind the car the whole time (two full 3D scenes at once on a phone).
    // ARS-095: the car sets data-car-cover on <html> only while it fully covers the screen with a drawn frame (the CSS then hides this canvas).
    const unseen = () => { for (let n: HTMLElement | null = el, k = 0; n && k < 4; n = n.parentElement, k++) if (n.style.visibility === 'hidden') return true;
      return 'carCover' in document.documentElement.dataset; };
    // Phones: after half a second under the car, free the canvas's colour/depth/MSAA buffers and the 2048² shadow map (~40 MB at phone size).
    // Geometry, textures and compiled shaders stay, so coming back needs no reload: the buffers are made again in the first frame that shows the desert.
    const phone = isPhone(); let hiddenFor = 0;
    const release = () => { gfx.stage('desert:release'); released = true; renderer.setSize(1, 1, false); sun.shadow.map?.dispose(); sun.shadow.map = null; };
    const sharp = adaptiveDpr(d => { renderer.setPixelRatio(d); resize(); }, renderer.getPixelRatio(), q.floor, 'desert');   // ARS-171: a desert that cannot hold 30 fps here is recorded
    // ARS-167 (master plan §46.18): the desert film is recorded from this renderer (scripts/film/record-desert.mjs), diagnostics builds only.
    // render(dive, p, t, [from, to]) draws one frame now, in the caller's task (the drawing buffer then still holds it): Scene 02 at dive,
    // Scene 03 at p, with every time-driven motion (the walk, the sand prints, the gold link's pulse and dust, the dive's arcs) at t seconds,
    // and the camera holding the live views of screens from..to wide. It returns what the page needs without the 3D: the RIYADH marker
    // (point in the frame and its opacity), the walk's time and the camera's distance from the horse (the sound), and the view record.
    if (PERF_BUILD) Object.assign(window, { __desert: { renderer, get ready() { return ready; },
      render(dive: number, p: number, t: number, screens: [number, number]) {
        scheduler.freeze(t); if (mixer) mixer.setTime(t);
        if (tracks && mixer) { tracks.update(mixer.time); desertWalk.time = mixer.time; }
        rec = { from: screens[0], to: screens[1], view: [0, 0, 0] }; const r = rec;
        try { draw(p, dive); } finally { rec = null; }
        const m = new THREE.Vector3(...RIYADH).project(camera), on = Number(label.current?.style.opacity || 0) * (m.z < 1 ? 1 : 0);
        const d = camera.getWorldDirection(new THREE.Vector3());
        return { marker: [+(m.x * .5 + .5).toFixed(5), +(-m.y * .5 + .5).toFixed(5), +on.toFixed(3)], audio: [+desertWalk.time.toFixed(4), +desertWalk.dist.toFixed(3)], view: r.view.map(v => +v.toFixed(6)),
          camera: [...camera.position.toArray(), ...d.toArray(), camera.fov] };   // to space the film's frames by how much the picture changes
      },
      /** the walk's loop length and footfall times (the sound's hoof steps) */
      walk: () => ({ loop: desertWalk.loop, hooves: [...desertWalk.hooves] }) } });
    // ARS-199 (Studio v1): the desert reports its renderer and camera to ARSANN Studio and the diagnostics (as the Earth and the car do)
    const offRegistry = registry.register({ id: 'desert', label: 'Desert: dive and heritage (Blender v10, three.js)', renderer, camera: () => camera,
      info: () => { const i = renderer.info; return { quality: `${q.msaa ? 'MSAA' : q.fxaa ? 'FXAA' : 'no AA'}, shadows ${shadowSize}`, pixelRatio: renderer.getPixelRatio(), canvas: `${renderer.domElement.width}×${renderer.domElement.height}`, actorsReady: ready,
        drawCalls: i.render.calls, triangles: i.render.triangles, programs: i.programs?.length ?? 0, textures: i.memory.textures, geometries: i.memory.geometries }; } });
    const off = scheduler.add('render', () => { const dt = Math.min(clock.getDelta(), .1);
      if (!ready || (!standalone && unseen())) { if (ready && phone && !released && ++hiddenFor > 30) release(); return; }
      hiddenFor = 0; if (released) { released = false; gfx.stage('desert:reallocate'); resize(); }
      // ARS-120: while the car fades in over the desert, keep the frame already on screen (the desert's progress is complete there; only idle motion would change)
      // (only once that frame was drawn at the current position: a jump or a fast flick can reach the fade before the desert has drawn its end)
      const p = read(), dive = standalone ? 1 : Math.min(1, Math.max(0, diveProgressRef.current ?? 0));
      if (handoff.carFading && shown && p === shownP && dive === shownDive && feature('handoff')) { if (PERF_BUILD) scheduler.markSkip('desert'); return; }
      if (mixer && perf.on('anim')) { if (scheduler.frozen) mixer.setTime(scheduler.ambient()); else mixer.update(dt); }   // ARS-152: a held clock sets the walk to that time
      // The walk cycle plays in place; each footfall presses a print that then travels back with the ground in the sand shader. The dunes themselves never move.
      if (tracks && mixer) { tracks.update(mixer.time); desertWalk.time = mixer.time; } draw(p, dive); shown = true; shownP = p; shownDive = dive; sharp.frame();
      // ARS-170: the first visible frame, then one note a second while the desert draws (where the reader is), for the graphics record
      if (!firstDrawn) { firstDrawn = true; beat = performance.now(); gfx.stage('desert:first-draw'); } else if (performance.now() - beat > 1000) { beat = performance.now(); gfx.stage(`desert:draw dive ${dive.toFixed(3)} walk ${p.toFixed(3)}`); } if (PERF_BUILD || STUDIO) scheduler.markRender('desert'); }, 21, 'desert-blender');
    return () => { dead = true; off(); offRegistry(); ro.disconnect(); deck?.dispose(); fxaa?.dispose(); plants?.dispose(); delete el.dataset.glbReady; if (!standalone) readiness.unmark('desert'); depthProxies.forEach(d => d.dispose()); renderer.dispose(); scene.traverse(o => { const m = o as THREE.Mesh; m.geometry?.dispose(); (Array.isArray(m.material) ? m.material : [m.material]).forEach(x => x?.dispose()); }); renderer.domElement.remove(); };
  }, [diveProgressRef, heritageProgressRef, standalone]);
  return <div style={{ position: 'absolute', inset: 0 }} aria-hidden="true">
    <div ref={host} className="s03-horse-canvas" style={{ position: 'absolute', inset: 0 }} />
    <div ref={label} className="s02-marker"><i /><span>RIYADH</span></div>
  </div>;
}
