/** ARS-120 diagnostics (diagnostics builds only; loaded with the panel): what the car world draws at the current view, and how much of it
 *  can actually be seen. Visibility = a depth pass of the solid occluders, then one occlusion query per drawn object (depth test LEQUAL,
 *  no writes) at the canvas's own drawing-buffer size. Conservative: objects with holes (alpha test, ARS-076 junction cut-outs), transparent
 *  ones, overlays, traffic and pieces switched per film frame never hide anything. Nothing here changes what the page draws afterwards. */
import * as THREE from 'three';
import { adoptedRenderers } from './flags';
import { pvsVersion, uniqueIds } from '@/lib/scene04/pvs';

type Car = { renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.PerspectiveCamera; render: (f: number, t?: number) => void; lastFrame: () => number };
const getCar = () => (window as unknown as { __car?: Car }).__car;
type Drawable = THREE.Mesh | THREE.InstancedMesh | THREE.Points | THREE.Line;

function categoryOf(o: THREE.Object3D): string {
  for (let p: THREE.Object3D | null = o; p; p = p.parent) if (p.userData.perf === 'trails' || p.userData.perf === 'steam') return p.userData.perf;
  const u = o.userData, vid: string = u.vid ?? '', g: string = u.group ?? '';
  if (vid === 'fleet') return 'traffic fleet';
  if (vid.startsWith('f')) return 'horizon boxes';
  if (vid.startsWith('p')) return 'palms';
  if (vid.startsWith('j')) return 'junction patches';
  if (u.tog) return 'pieces switched per frame';
  if (/^(car|bar|w\d+)$/.test(g)) return 'our car, wheels, barrier';
  if (/^traffic/.test(g)) return 'traffic templates';
  if (vid.startsWith('b')) return g === 'static' ? 'city: merged batches' : 'moving: merged batches';
  if (vid.startsWith('i')) return 'city: instanced and large pieces';
  return 'other (glow, blob shadow)';
}
const trianglesOf = (o: Drawable) => {
  if ((o as THREE.Points).isPoints || (o as THREE.Line).isLine) return 0;
  const g = o.geometry, n = g.index ? g.index.count : g.attributes.position?.count ?? 0;
  return Math.floor(n / 3) * ((o as THREE.InstancedMesh).isInstancedMesh ? (o as THREE.InstancedMesh).count : 1);
};
const occludes = (o: Drawable) => {
  const m = o.material as THREE.Material & { alphaTest: number; name: string; isMeshBasicMaterial?: boolean };
  if (!m || Array.isArray(o.material) || (o as THREE.Points).isPoints || (o as THREE.Line).isLine) return false;
  if (m.transparent || m.alphaTest > 0 || m.userData.cut || /cement pavers|kerb stone|^ARSANN/i.test(m.name)) return false;
  if (m.isMeshBasicMaterial && !/^mirror/.test(m.name)) return false;
  return !o.userData.tog && o.userData.vid !== 'fleet' && !/^traffic/.test(o.userData.group ?? '');
};

/** Objects three.js would draw for this camera: visible all the way up, layer match, inside the frustum (same tests as WebGLRenderer). */
export function drawnSet(scene: THREE.Scene, camera: THREE.Camera, renderer: THREE.WebGLRenderer) {
  scene.updateMatrixWorld(); camera.updateMatrixWorld();
  const frustum = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), renderer.coordinateSystem);
  const out: Drawable[] = [];
  const visit = (o: THREE.Object3D) => {
    if (!o.visible) return;
    const d = o as Drawable & { isMesh?: boolean };
    if ((d.isMesh || (d as THREE.Points).isPoints || (d as THREE.Line).isLine) && o.layers.test(camera.layers) && (!o.frustumCulled || frustum.intersectsObject(o))) out.push(d);
    for (const c of o.children) visit(c);
  };
  visit(scene);
  return out;
}

/** Occlusion-query visibility of `list` for `camera`, rendered into a `w`×`h` target. Returns the set of objects with at least one visible sample. */
export async function visibleSet(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, list: Drawable[], w: number, h: number) {
  const gl = renderer.getContext() as WebGL2RenderingContext;
  const rt = new THREE.WebGLRenderTarget(w, h, { depthBuffer: true });
  const occMats = [THREE.FrontSide, THREE.BackSide, THREE.DoubleSide].map(side => new THREE.MeshBasicMaterial({ colorWrite: false, side }));   // occluders keep their own face side
  // queries: both faces, and pulled slightly towards the camera (a piece lying on an occluder, such as a decal, counts as seen)
  const qMat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, depthFunc: THREE.LessEqualDepth, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 });
  const L_OCC = 30, L_Q = 29, camMask = camera.layers.mask, bg = scene.background, ov = scene.overrideMaterial, ac = renderer.autoClear, su = renderer.shadowMap.autoUpdate, prev = renderer.getRenderTarget();
  const swapped = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>();
  const queries = new Map<THREE.Object3D, WebGLQuery[]>(), hooks = new Map<THREE.Object3D, [THREE.Object3D['onBeforeRender'], THREE.Object3D['onAfterRender']]>();
  const always = new Set<THREE.Object3D>();
  try {
    scene.background = null; renderer.shadowMap.autoUpdate = false; renderer.setRenderTarget(rt);
    for (const o of list) {
      if ((o as THREE.Points).isPoints || (o as THREE.Line).isLine) { always.add(o); continue; }
      o.layers.enable(L_Q); if (occludes(o)) { o.layers.enable(L_OCC); const m = o as THREE.Mesh; swapped.set(m, m.material); m.material = occMats[(m.material as THREE.Material).side]; }
      hooks.set(o, [o.onBeforeRender, o.onAfterRender]);
      o.onBeforeRender = () => { const q = gl.createQuery()!; (queries.get(o) ?? queries.set(o, []).get(o)!).push(q); gl.beginQuery(gl.ANY_SAMPLES_PASSED_CONSERVATIVE, q); };
      o.onAfterRender = () => { gl.endQuery(gl.ANY_SAMPLES_PASSED_CONSERVATIVE); };
    }
    // pass 1: occluder depth (hooks are off for this pass)
    const saved = [...hooks.keys()].map(o => [o, o.onBeforeRender, o.onAfterRender] as const);
    for (const [o] of saved) { o.onBeforeRender = () => {}; o.onAfterRender = () => {}; }
    renderer.autoClear = true; camera.layers.set(L_OCC); renderer.render(scene, camera);
    for (const [m, mat] of swapped) m.material = mat; swapped.clear();
    for (const [o, b, a] of saved) { o.onBeforeRender = b; o.onAfterRender = a; }
    // pass 2: one query per object against that depth
    renderer.autoClear = false; camera.layers.set(L_Q); scene.overrideMaterial = qMat; renderer.render(scene, camera);
  } finally {
    for (const [m, mat] of swapped) m.material = mat;
    for (const [o, [b, a]] of hooks) { o.onBeforeRender = b; o.onAfterRender = a; o.layers.disable(L_Q); o.layers.disable(L_OCC); }
    camera.layers.mask = camMask; scene.background = bg; scene.overrideMaterial = ov; renderer.autoClear = ac; renderer.shadowMap.autoUpdate = su; renderer.setRenderTarget(prev);
  }
  const all = [...queries.values()].flat();
  await new Promise<void>(res => { const check = () => { if (all.every(q => gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE))) res(); else requestAnimationFrame(check); }; requestAnimationFrame(check); });
  const seen = new Set<THREE.Object3D>(always);
  for (const [o, qs] of queries) { if (qs.some(q => gl.getQueryParameter(q, gl.QUERY_RESULT) > 0)) seen.add(o); qs.forEach(q => gl.deleteQuery(q)); }
  rt.dispose(); occMats.forEach(m => m.dispose()); qMat.dispose();
  return seen;
}

/** Audit of the car world at the view currently on screen. */
export async function carAudit() {
  const car = getCar(); if (!car) return { error: 'no car scene (diagnostics build, car not loaded yet)' };
  const { renderer, scene, camera } = car;
  car.render(car.lastFrame());
  const drawn = drawnSet(scene, camera, renderer);
  const size = renderer.getDrawingBufferSize(new THREE.Vector2());
  const t0 = performance.now();
  const seen = await visibleSet(renderer, scene, camera, drawn, size.x, size.y);
  const queryMs = Math.round(performance.now() - t0);
  car.render(car.lastFrame());
  const cats: Record<string, { drawn: number; drawnTris: number; visible: number; visibleTris: number }> = {};
  let drawnTris = 0, visibleTris = 0, casters = 0;
  const waste: { vid: string; material: string; tris: number; category: string }[] = [];
  for (const o of drawn) {
    const c = categoryOf(o), t = trianglesOf(o), v = seen.has(o);
    const e = cats[c] ??= { drawn: 0, drawnTris: 0, visible: 0, visibleTris: 0 };
    e.drawn++; e.drawnTris += t; drawnTris += t; if (o.castShadow) casters++;
    if (v) { e.visible++; e.visibleTris += t; visibleTris += t; } else waste.push({ vid: o.userData.vid ?? '', material: (o.material as THREE.Material).name, tris: t, category: c });
  }
  waste.sort((a, b) => b.tris - a.tris);
  const info = renderer.info;
  return {
    frame: +car.lastFrame().toFixed(2), buffer: `${size.x}x${size.y}`, queryMs,
    objects: { inScene: (() => { let n = 0; scene.traverse(o => { if ((o as THREE.Mesh).isMesh || (o as THREE.Points).isPoints) n++; }); return n; })(), drawn: drawn.length, visible: seen.size, shadowCasters: casters },
    triangles: { drawn: drawnTris, visible: visibleTris, hiddenShare: drawnTris ? +(1 - visibleTris / drawnTris).toFixed(3) : 0 },
    byCategory: cats, topHidden: waste.slice(0, 15),
    renderer: { programs: info.programs?.length ?? null, geometries: info.memory.geometries, textures: info.memory.textures, lastCalls: info.render.calls, lastTriangles: info.render.triangles },
  };
}

/** ARS-120 item 5 (proof of concept): visible set of every film sample, computed here offline (Mac, diagnostics build) for lib/scene04/pvs.ts.
 *  16:9 camera (the film keeps its width on wider screens and its height on narrower ones, so 16:9 contains every screen's view), one sample
 *  per `step` frames, `w`×`h` query target (default 3840×2160: the car's pixel ratio is at most 1.5, so this is at least the drawing buffer of a
 *  2560-wide window; a finer target sees thinner gaps between occluders, which keeps the table on the safe side). Returns, for every object with a stable id, the sample ranges in which it can be seen. */
export async function computePvs({ step = 0.5, w = 3840, h = 2160, from = 0, to = -1, aspect: at = 16 / 9 }: { step?: number; w?: number; h?: number; from?: number; to?: number; aspect?: number } = {}) {
  const car = getCar() as (Car & { total: number; complete: Promise<unknown> }) | undefined; if (!car) return { error: 'no car scene' };
  await car.complete;
  const { renderer, scene, camera } = car, aspect = camera.aspect, back = car.lastFrame();
  const last = to < 0 ? car.total - 1 : to, n = Math.floor((last - from) / step) + 1;
  const byId = uniqueIds(scene), ids = [...byId.keys()].filter(v => byId.get(v)).sort();   // ids that are not unique are never controlled
  // ARS-124: a piece the film camera does not draw itself (the W2 instmerge stand-ins: layer 0 off, their instances drawn by a merged copy)
  // would never be queried and so be marked never visible, and the table would then hide what the merged copy shows. Generate the table
  // with ?p3=-instmerge: the stand-ins are then drawn and queried themselves (same pieces, same ids, same version key).
  const standIns = ids.filter(v => { const o = byId.get(v)!; return ((o as THREE.Mesh).isMesh || (o as THREE.Points).isPoints) && !o.layers.test(camera.layers); }).length;
  if (standIns) return { error: `${standIns} pieces are stand-ins the camera does not draw (instmerge): generate the table with ?p3=-instmerge` };
  const index = new Map(ids.map((v, i) => [v, i]));
  const bits = ids.map(() => new Uint8Array(n));
  const t0 = performance.now();
  try {
    for (let i = 0; i < n; i++) {
      camera.aspect = at; car.render(from + i * step);   // ARS-154: at 16:9 or narrower the film keeps its height (portrait table: aspect 0.75)
      const drawn = drawnSet(scene, camera, renderer);
      const seen = await visibleSet(renderer, scene, camera, drawn, w, h);
      for (const o of seen) { const k = index.get(o.userData.vid); if (k !== undefined) bits[k][i] = 1; }
    }
  } finally { camera.aspect = aspect; camera.updateProjectionMatrix(); car.render(back); }
  const runs = bits.map(b => { const r: number[] = []; for (let i = 0; i < n; i++) if (b[i] && (i === 0 || !b[i - 1])) { let j = i; while (j + 1 < n && b[j + 1]) j++; r.push(i, j); } return r; });
  return { version: pvsVersion(ids, car.total), step, from, samples: n, size: `${w}x${h}`, ...(at !== 16 / 9 ? { aspect: at } : {}), ids, runs, ms: Math.round(performance.now() - t0) };
}

/** Programs, geometries and textures held by each adopted renderer. */
export const rendererInventory = () => adoptedRenderers().map(a => ({ id: a.id, programs: a.renderer.info.programs?.length ?? null, geometries: a.renderer.info.memory.geometries, textures: a.renderer.info.memory.textures }));

if (typeof window !== 'undefined') (window as unknown as { __perfVis?: unknown }).__perfVis = { carAudit, rendererInventory, drawnSet, visibleSet, computePvs };
