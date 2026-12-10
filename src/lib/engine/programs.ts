import * as THREE from 'three';
import { feature } from './features';

/** ARS-120 (Phase 1, item 1). Without KHR_parallel_shader_compile (the vivo V23e in Chrome and Brave), a program links synchronously the first
 *  time it is used, and the first blocking query also waits for every program queued before it, because the GPU process runs commands in order.
 *  compileAsync() of 32 meshes therefore became one 1–3 s frame (Phase 0: compile 1.05 s, first mirror face 2.9 s, single wait 2.7 s).
 *  On such devices compile one material at a time and use it at once (three links it on first use), each in its own task: a frame then waits
 *  for at most one program. Devices with background compiling keep the existing batched path unchanged. */
export const compilesSerially = (renderer: THREE.WebGLRenderer) =>
  feature('serialcompile') && !renderer.extensions.has('KHR_parallel_shader_compile');

type ProgramLike = { getUniforms(): unknown };
type MaterialProps = { programs?: Map<string, ProgramLike>; programVariants?: Map<string, ProgramLike> };
const nextTask = () => new Promise<void>(r => setTimeout(r, 0));

/** Leaves of `roots` that draw, one per distinct program input (material, instancing, colours, skinning, morphs, shadows received). */
function distinctDrawables(roots: THREE.Object3D[]) {
  const seen = new Set<string>(), out: THREE.Object3D[] = [];
  for (const root of roots) root.traverse(o => {
    const m = o as THREE.Mesh & { isInstancedMesh?: boolean; instanceColor?: unknown; isSkinnedMesh?: boolean; isPoints?: boolean; isLine?: boolean };
    if (!(m.isMesh || m.isPoints || m.isLine) || !m.material) return;
    const mats = Array.isArray(m.material) ? m.material : [m.material];
    const key = `${mats.map(x => x.id).join('+')}|${m.isInstancedMesh ? 1 : 0}|${m.instanceColor ? 1 : 0}|${m.geometry?.attributes.color ? 1 : 0}|${m.isSkinnedMesh ? 1 : 0}|${Object.keys(m.geometry?.morphAttributes ?? {}).length}|${m.isPoints ? 1 : 0}|${m.isLine ? 1 : 0}|${m.receiveShadow ? 1 : 0}`;
    if (seen.has(key)) return; seen.add(key); out.push(m);
  });
  return out;
}

/** Link every program `material` has (three keeps them per material); a no-op for programs already used. */
function link(renderer: THREE.WebGLRenderer, material: THREE.Material) {
  const p = (renderer as unknown as { properties: { get(m: THREE.Material): MaterialProps } }).properties.get(material);
  for (const prog of [...(p.programs?.values() ?? []), ...(p.programVariants?.values() ?? [])]) prog.getUniforms();
}

/** One program at a time, each in its own task (see above). `target`: the render target the objects will be drawn into (programs differ for a
 *  render target: no tone mapping, linear output). `noFog`: compile as the shadow pass does. `onStep(ms)`: time each step blocked.
 *  `wait`: awaited before each step (a pause, e.g. while the Earth is on screen). */
export async function compileSerially(renderer: THREE.WebGLRenderer, roots: THREE.Object3D | THREE.Object3D[], camera: THREE.Camera, scene: THREE.Scene,
  { target = null, noFog = false, onStep, alive = () => true, wait }: { target?: THREE.WebGLRenderTarget | null; noFog?: boolean; onStep?: (ms: number, start: number) => void; alive?: () => boolean; wait?: () => Promise<void> } = {}) {
  const list = distinctDrawables(Array.isArray(roots) ? roots : [roots]);
  // Pipelined by one step: each task first links the program queued in the previous task (the GPU process compiled it during the yield, so the
  // wait is short), then queues the next one. At most one program is ever pending, so a frame never waits for more than one.
  let queued: Iterable<THREE.Material> = [];
  const flush = () => { for (const m of queued) link(renderer, m); queued = []; };
  for (const o of list) {
    await nextTask();   // never inside the caller's frame
    await wait?.();
    if (!alive()) return;
    const t = performance.now(), before = renderer.getRenderTarget(), fog = scene.fog;
    flush();
    if (noFog) scene.fog = null;
    renderer.setRenderTarget(target);
    try { queued = renderer.compile(o, camera, scene); }
    finally { renderer.setRenderTarget(before); scene.fog = fog; }
    renderer.getContext().flush();   // send the compile to the GPU process now: Chrome otherwise holds it until the next blocking query
    onStep?.(performance.now() - t, t);
  }
  await nextTask();
  if (alive()) flush();
}
