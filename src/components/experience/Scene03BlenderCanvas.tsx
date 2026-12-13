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
import { applyBraid, fixLooks, fixSkin } from './Scene03BlenderFinish';
import { createSandTracks } from './Scene03SandTracks';
import { createGoldLink } from './Scene03GoldLink';
import { desertWalk } from '@/lib/scene01/desertWalk';
import { diveCloudCover, makeDesertDiveAtmosphere } from './DesertDiveAtmosphere';
import { createCloudDeck, loadPuffAtlas, type CloudDeck } from '@/lib/scene01/cloudDeck';
import { altitude, farDunes, horizonSand } from './Scene03FarDunes';
import { createDesertPlants } from './Scene03DesertPlants';
import { handoff } from '@/lib/engine/handoff';
import { feature } from '@/lib/engine/features';
import { quality } from '@/lib/perf/quality';
import { desertModelUrl } from '@/lib/engine/lookahead';
import { sceneFile } from '@/lib/engine/sceneStore';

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
    const q = quality().desert;   // ARS-121: pixel ratio, MSAA and shadow size from the quality preset (?quality=legacy: as before)
    const renderer = new THREE.WebGLRenderer({ antialias: q.msaa, powerPreference: 'high-performance' });
    renderer.setPixelRatio(q.dpr); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0; renderer.outputColorSpace = THREE.SRGBColorSpace;
    // ARS-122 W7 (?p3=-desertwarm: off): PCF, not PCFSoftShadowMap: three r187 no longer has the soft type and switched to PCF at the first
    // shadow pass, after the warm-up had compiled every program for the other shadow type (the same picture: PCF is what was drawn)
    const WARM_W7 = feature('desertwarm');
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = WARM_W7 ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap; adopt(renderer, 'desert'); const fxaa = q.fxaa ? createFxaa(renderer) : null; void fxaa?.compile(); renderer.domElement.style.cssText = 'width:100%;height:100%;display:block'; el.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    const sky = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, vertexShader: 'varying vec3 v;void main(){v=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec3 v;void main(){float h=clamp(v.y,0.,1.);vec3 top=vec3(.12,.30,.62),hz=vec3(.80,.86,.92);vec3 c=mix(hz,top,pow(h,.5));if(v.y<0.)c=hz*.95;gl_FragColor=vec4(c,1.);}' }));
    scene.add(sky); scene.background = new THREE.Color(0xc9d6e0); scene.fog = new THREE.Fog(0xd8d4c4, 60, 320);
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
      const url = desertModelUrl(); return await loader.parseAsync(await (await sceneFile(url)).arrayBuffer(), THREE.LoaderUtils.extractUrlBase(url));
    } catch (e) { if (dead || attempt >= 2) throw e; await new Promise(r => setTimeout(r, 800 * (attempt + 1))); } } };
    const atlas = loadPuffAtlas().catch(() => null);   // the dive's clouds: the same sprites the Earth ends on
    Promise.all([fetchModel(), atlas]).then(([g, puffs]) => {
      if (dead) return;
      if (puffs) deck = createCloudDeck(puffs);
      g.scene.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) { m.castShadow = !/dunes/i.test(m.name); m.receiveShadow = !/beard/i.test(m.name); if ((m as THREE.SkinnedMesh).isSkinnedMesh) m.frustumCulled = false; } });
      applyBraid(g.scene); fixSkin(g.scene); fixLooks(g.scene); scene.add(g.scene);
      g.scene.traverse(o => { if (!ground && /dunes/i.test(o.name)) { ground = o; } }); const loopLen = Math.max(...g.animations.map(a => a.duration), 1 / 24);
      mixer = new THREE.AnimationMixer(g.scene); g.animations.forEach(a => mixer!.clipAction(a).play());
      if (ground) { const patch = ground as THREE.Mesh, sand = patch.material as THREE.MeshStandardMaterial; horizonSand(patch, far);
        tracks = createSandTracks(g.scene, mixer, loopLen, patch);
        const centre = new THREE.Box3().setFromObject(patch).getCenter(new THREE.Vector3()); farDunes(sand, new THREE.Vector2(centre.x, centre.z)); sand.transparent = true; sand.depthWrite = true; patch.renderOrder = -1; scene.add(tracks.points); desertWalk.loop = loopLen; desertWalk.hooves = tracks.feet.filter(f => f.hoof).map(f => f.start);
        try { plants = createDesertPlants(scene, patch, C); } catch (e) { console.warn('desert shrubs skipped', e); } }
      mixer.update(0); gold = createGoldLink(g.scene, scene);
      void prewarm().then(() => { if (dead) return; ready = true; el.dataset.glbReady = 'true'; if (!standalone) readiness.mark('desert'); });
    }).catch((e: unknown) => { console.error("desert scene failed to prepare", e); });
    let released = false;   // ARS-095: phones give back the drawing buffers while the car covers the desert (see below)
    let shown = false, shownP = -1, shownDive = -1;   // ARS-120: the canvas holds a frame drawn at this story position and size (a resize clears it)
    const resize = () => { if (released) return; const w = Math.max(2, el.clientWidth), h = Math.max(2, el.clientHeight); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); shown = false; };
    const ro = new ResizeObserver(resize); ro.observe(el); resize();
    const target = new THREE.Vector3();
    const back = V(0, 0, 1), right = V(1, 0, 0), up = V(0, 1, 0);
    const sm = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
    const draw = (p: number, dive: number) => {
      const o = sample(p);
      const az = o.az * Math.PI / 180, el_ = o.el * Math.PI / 180;
      const dir = back.clone().multiplyScalar(Math.cos(az)).addScaledVector(right, Math.sin(az)).multiplyScalar(Math.cos(el_)).addScaledVector(up, Math.sin(el_));
      camera.position.copy(o.T).addScaledVector(dir, o.R);
      // The whole dive happens over this desert: start 12 km above Riyadh (north up) and descend to the rail's first view.
      let fov = o.fov * Math.max(1, 1.3 / camera.aspect); target.copy(o.T);
      if (!standalone && dive < 1 && p === 0) {
        const descent = sm((dive - .05) / .95), approach = sm((dive - .43) / .57);
        camera.position.set(camera.position.x * approach, camera.position.y + (12000 - camera.position.y) * Math.pow(1 - descent, 2.7), THREE.MathUtils.lerp(.01, camera.position.z, approach));
        target.multiplyScalar(approach); fov = THREE.MathUtils.lerp(53, fov, sm((dive - .58) / .42));
      }
      const fogK = Math.max(1, camera.position.y / 75); (scene.fog as THREE.Fog).near = 60 * fogK; (scene.fog as THREE.Fog).far = 320 * fogK;
      camera.near = Math.max(.03, camera.position.y * .001); camera.far = Math.max(1000, camera.position.y * 5); camera.fov = fov; camera.updateProjectionMatrix(); camera.lookAt(target);
      if (camera.position.y < .25) camera.position.y = .25;
      desertWalk.dist = camera.position.distanceTo(C);
      altitude.value = sm((camera.position.y - 85) / 140); plants?.update(camera.position.y);
      sky.position.copy(camera.position); sky.scale.setScalar(camera.far / 400 * .8);
      camera.updateMatrixWorld(); gold?.update(p, performance.now() / 1000, camera, renderer.domElement.height);
      atmosphere.update(standalone ? 1 : dive, performance.now() / 1000, label.current, el.clientWidth, el.clientHeight);
      renderer.render(scene, camera);
      if (perf.on('clouds')) deck?.draw(renderer, standalone ? 0 : diveCloudCover(dive), dive * 5, camera.aspect);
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
      let linear: THREE.WebGLRenderTarget | null = null;   // ARS-122 W7: a 1x1 target, for the transmission pass's programs
      try {
        await renderer.compileAsync(scene, camera);
        // ARS-122 W7: while a transmissive material is on screen (the horse's corneas), three first draws every opaque object again into
        // a linear target without tone mapping: other programs, which the one-mesh-per-frame draws below never need. A phone without
        // KHR_parallel_shader_compile linked all of them in the first full frame (vivo: 1.3 s at the landing). Compile them here as well,
        // and use each once in the one-mesh-per-frame draws below (the first use of a program waits for its link: there it is long done).
        const glass: THREE.Object3D[] = []; scene.traverseVisible(o => { const m = (o as THREE.Mesh).material as THREE.MeshPhysicalMaterial | undefined; if (m && !Array.isArray(m) && m.transmission > 0) glass.push(o); });
        if (WARM_W7 && glass.length) {
          linear = new THREE.WebGLRenderTarget(1, 1); const prev = renderer.getRenderTarget(); glass.forEach(o => { o.visible = false; });
          renderer.setRenderTarget(linear); const done = renderer.compileAsync(scene, camera); renderer.setRenderTarget(prev); glass.forEach(o => { o.visible = true; });
          await done;
        }
        await compileShadowDepth();
        const textures = new Set<THREE.Texture>();
        scene.traverse(o => { const m = o as THREE.Mesh; if (!m.material) return; for (const mat of Array.isArray(m.material) ? m.material : [m.material]) for (const v of Object.values(mat)) if (v instanceof THREE.Texture) textures.add(v); });
        for (const t of textures) { await nextFrame(); if (dead) return; renderer.initTexture(t); }
        if (deck) { await nextFrame(); if (dead) return; renderer.initTexture((await atlas)!); await renderer.compileAsync(deck.scene, deck.camera); }
        // ARS-122 W7: and draw it once, in a frame of its own, so that its programs' first use (the wait for their link) is here, not in
        // the first dive frame (the next real frame draws over it: the canvas is still hidden)
        if (deck && WARM_W7 && perf.on('clouds')) { await nextFrame(); if (dead) return; deck.draw(renderer, 1, 0, camera.aspect); }
        // One mesh per frame, so geometry uploads and first-use program work never add up in a single frame.
        const meshes: THREE.Object3D[] = []; scene.traverse(o => { if ((o as THREE.Mesh).isMesh && o.visible) meshes.push(o); });
        const hidden = new Set<THREE.Object3D>(); scene.traverse(o => { if (!o.visible) hidden.add(o); });   // hidden before the warm-up: left so
        meshes.forEach(m => { m.visible = false; });
        // (ARS-122 W7: with frustum culling off, as the car's warm-up does: a mesh outside the view from the start of the walk was skipped
        // here and its program then waited for its link in the landing's first frame)
        const culled = meshes.map(m => m.frustumCulled);
        try { for (const m of meshes) { await nextFrame(); if (dead) return; m.visible = true; if (WARM_W7) m.frustumCulled = false; draw(0, 1);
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
    const release = () => { released = true; renderer.setSize(1, 1, false); sun.shadow.map?.dispose(); sun.shadow.map = null; };
    const sharp = adaptiveDpr(d => { renderer.setPixelRatio(d); resize(); }, renderer.getPixelRatio(), q.floor);
    const off = scheduler.add('render', () => { const dt = Math.min(clock.getDelta(), .1);
      if (!ready || (!standalone && unseen())) { if (ready && phone && !released && ++hiddenFor > 30) release(); return; }
      hiddenFor = 0; if (released) { released = false; resize(); }
      // ARS-120: while the car fades in over the desert, keep the frame already on screen (the desert's progress is complete there; only idle motion would change)
      // (only once that frame was drawn at the current position: a jump or a fast flick can reach the fade before the desert has drawn its end)
      const p = read(), dive = standalone ? 1 : Math.min(1, Math.max(0, diveProgressRef.current ?? 0));
      if (handoff.carFading && shown && p === shownP && dive === shownDive && feature('handoff')) { if (PERF_BUILD) scheduler.markSkip('desert'); return; }
      mixer?.update(dt);
      // The walk cycle plays in place; each footfall presses a print that then travels back with the ground in the sand shader. The dunes themselves never move.
      if (tracks && mixer) { tracks.update(mixer.time); desertWalk.time = mixer.time; } draw(p, dive); shown = true; shownP = p; shownDive = dive; sharp.frame(); if (PERF_BUILD) scheduler.markRender('desert'); }, 21, 'desert-blender');
    return () => { dead = true; off(); ro.disconnect(); deck?.dispose(); fxaa?.dispose(); plants?.dispose(); delete el.dataset.glbReady; if (!standalone) readiness.unmark('desert'); depthProxies.forEach(d => d.dispose()); renderer.dispose(); scene.traverse(o => { const m = o as THREE.Mesh; m.geometry?.dispose(); (Array.isArray(m.material) ? m.material : [m.material]).forEach(x => x?.dispose()); }); renderer.domElement.remove(); };
  }, [diveProgressRef, heritageProgressRef, standalone]);
  return <div style={{ position: 'absolute', inset: 0 }} aria-hidden="true">
    <div ref={host} className="s03-horse-canvas" style={{ position: 'absolute', inset: 0 }} />
    <div ref={label} className="s02-marker"><i /><span>RIYADH</span></div>
  </div>;
}
