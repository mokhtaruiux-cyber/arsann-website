import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { batchKey, folded, type BakeJob, type BakedBatch } from './bakeCore';
import { pvsVersion, uniqueIds, type PvsTable } from './pvs';

/** Master plan §50.6 (owner, 2026-12-21: "apply the method gta do that it load the city parts on zoom not at once"; "build without mess
 *  used buildings in our scenes like valet and parking"). ?p12=-townstream: off.
 *
 *  The stand-in town (the `T …` materials: houses, their windows, roofs and tanks, town trees) is loaded by area. Nothing else changes:
 *  the scenes' own buildings, roads, cars and every other piece are built exactly as before.
 *  - Its merged batches (one per material and cell, the same keys and ids as before: bakeCore batchKey) are not made while the stages
 *    build. Each batch keeps an empty stand-in object with its id, so the visibility table still matches the scene.
 *  - The visibility table (public/data/pvs-car.json) says from which film samples each batch can be seen. A batch is built when the film
 *    comes within AHEAD frames of a sample that sees it (or BACK frames, scrolling back), and freed once it is further than KEEP frames
 *    from all of them. A batch the table never sees is never built (about half of them).
 *  - What the current frame sees is built before that frame is drawn (a jump by the menu or the line never shows a hole); what lies ahead
 *    is built a few per frame, within BUDGET ms. A new batch appears only once its shader program is ready (compileAsync).
 *  - The same batch is made with the same code as the main-thread build (copy, transform, tint, merge), so it is byte-identical to before.
 *  - Without a table, or when the table does not match the scene (a re-export not followed by a new table), every batch is built at once,
 *    as before. With the visibility table switched off (?p1=-pvs, the film recorder) the town is built whole, as before. */

const AHEAD = 360, BACK = 120, KEEP = 720, BUDGET = 4;   // film frames; ms of building per drawn frame (main thread only)
const ASK = 24;   // batches asked of the worker per message
export const isTownMaterial = (name: string) => /^T (wall|roof|window|water|leaf|trunk)/.test(name);

type Item = { job: BakeJob; rows: Float32Array; k: number };
type Batch = { id: string; stage: number; key: string; m: number; group: string; items: Item[]; source: Map<number, THREE.BufferGeometry>; nv: Map<number, number>;
  runs: number[] | null; narrow: number[] | null; stand: THREE.Object3D; mesh: THREE.Mesh | null; ready: boolean; building: boolean; asked: boolean };
export type TownHost = {
  materials: THREE.Material[];
  parent: THREE.Object3D;
  /** a built batch joins the scene: distance limits, clearing box (carScene register / clearBatches) */
  added(mesh: THREE.Mesh, key: string): void;
  /** a freed batch leaves them */
  removed(mesh: THREE.Mesh): void;
  compile(mesh: THREE.Mesh): Promise<unknown>;
  /** the town's batches of a stage made in the decode worker (unpack.ts bakeTownAsync); null = not there: merged here */
  bake?(stage: number, keys: string[]): Promise<BakedBatch[] | null>;
};

export async function fetchTable(url: string): Promise<PvsTable | null> {
  try { const r = await fetch(url); return r.ok ? await r.json() as PvsTable : null; } catch { return null; }
}

export function makeTownStream(table: PvsTable, host: TownHost) {
  const runsOf = new Map(table.ids.map((id, i) => [id, table.runs[i]]));
  // ARS-154: on a screen at the portrait table's aspect or narrower, what is drawn follows the portrait table (it sees less), as pvs.ts does;
  // what is built always follows the 16:9 table, which sees at least as much
  let portrait: { aspect: number; runs: Map<string, number[]> } | null = null;
  const batches = new Map<string, Batch>(), place = new THREE.Matrix4();
  let all = false, verified = false, built = 0, peak = 0, madeHere = 0, madeThere = 0, lo = NaN, hi = NaN;
  const hidden: THREE.Object3D[] = [];
  const seen = (runs: number[], a: number, b: number) => { for (let k = 0; k < runs.length; k += 2) if (runs[k] <= b && runs[k + 1] >= a) return true; return false; };
  const sample = (frame: number) => (frame - table.from) / table.step;

  /** the parts of one batch merged, as carScene's main-thread build does (copy, tint and roughness slot of a palette piece, transform) */
  const make = (b: Batch) => {
    const parts: THREE.BufferGeometry[] = [];
    for (const { job, rows, k } of b.items) {
      const r = rows.subarray(k * 12, k * 12 + 12), part = b.source.get(job.g)!.clone(), nv = b.nv.get(job.g)!;
      if (job.tint) {
        const tint = job.tint;
        part.deleteAttribute('uv');
        part.setAttribute('color', new THREE.BufferAttribute(Uint16Array.from({ length: nv * 3 }, (_, i) => tint[i % 3]), 3, true));
        if (job.rm != null) part.setAttribute('rm', new THREE.BufferAttribute(new Uint8Array(nv).fill(job.rm), 1));
      }
      parts.push(part.applyMatrix4(place.set(r[0], r[1], r[2], r[3], r[4], r[5], r[6], r[7], r[8], r[9], r[10], r[11], 0, 0, 0, 1)));
    }
    const merged = mergeGeometries(parts, false);
    parts.forEach(p => p.dispose());
    return merged;
  };
  const build = (b: Batch, wait: boolean) => {
    if (b.mesh || b.building || !b.items.length) return;   // nothing left in it (§50: every copy replaced by a kit building)
    const geo = make(b); madeHere++;
    if (!geo) { console.warn('[town] could not merge', b.id); return; }
    show(b, geo, wait);
  };
  /** a batch made in the worker: the same arrays the main thread would make (bakeCore, byte-identical), as carScene takes a baked stage */
  const fromWorker = (b: BakedBatch) => {
    const geo = new THREE.BufferGeometry();
    b.names.forEach((n, i) => geo.setAttribute(n, new THREE.BufferAttribute(b.arrays[i], n === 'uv' ? 2 : n === 'rm' ? 1 : 3, n === 'normal' || n === 'color')));
    geo.setIndex(new THREE.BufferAttribute(b.index, 1));
    return geo;
  };
  const show = (b: Batch, geo: THREE.BufferGeometry, wait: boolean) => {
    geo.computeBoundingSphere();
    // free the copy in main memory once the graphics card has it (as carScene finish())
    for (const a of [...Object.values(geo.attributes), geo.index]) (a as THREE.BufferAttribute | null)?.onUpload(function (this: { array: unknown }) { this.array = null; });
    const mesh = new THREE.Mesh(geo, host.materials[b.m]);
    mesh.castShadow = false; mesh.receiveShadow = true; mesh.userData.group = b.group; mesh.name = `town ${b.id}`;
    mesh.matrixAutoUpdate = false; mesh.updateMatrix();
    b.mesh = mesh; b.ready = false; b.building = true; built++; peak = Math.max(peak, built);
    const join = () => { b.building = false; if (b.mesh !== mesh) return; b.ready = true; b.stand.add(mesh); host.added(mesh, b.key); };
    if (wait) join();
    else void host.compile(mesh).then(join, join);
  };
  const workerStages = new Set<number>();
  /** ask the worker for these batches (one message per stage); what comes back after it was built here or left the window is dropped */
  const ask = (list: Batch[]) => {
    const byStage = new Map<number, Batch[]>();
    for (const b of list) { b.asked = true; (byStage.get(b.stage) ?? byStage.set(b.stage, []).get(b.stage)!).push(b); }
    for (const [stage, bs] of byStage)
      void host.bake!(stage, bs.map(b => b.key)).then(out => {
        const back = new Set(bs);
        for (const r of out ?? []) {
          const b = batches.get(`b${stage}|${r.key}`); if (!b) continue; back.delete(b); b.asked = false;
          if (all || b.mesh || !seen(b.runs ?? [], cur - KEEP / table.step, cur + KEEP / table.step)) continue;
          show(b, fromWorker(r), false); madeThere++;
        }
        for (const b of back) b.asked = false;   // not made there (null, or an error): the main thread makes it when needed
        if (!out) workerStages.delete(stage);
      });
  };
  let cur = 0;
  const free = (b: Batch) => {
    const mesh = b.mesh; if (!mesh) return;
    b.mesh = null; b.ready = false; built--;
    if (mesh.parent) { b.stand.remove(mesh); host.removed(mesh); }
    mesh.geometry.dispose();
  };

  return {
    /** a stage's town jobs: grouped into the batches the build would make, each with a stand-in that carries its id */
    add(stage: number, jobs: BakeJob[], placements: Map<number, Float32Array>, source: Map<number, THREE.BufferGeometry>, nv: (g: number) => number) {
      // its own copy of each source geometry: the build frees its copies (or uploads them and drops their arrays)
      const own = new Map<number, THREE.BufferGeometry>();
      const src = (g: number) => own.get(g) ?? own.set(g, source.get(g)!.clone()).get(g)!;
      for (const job of jobs) {
        const rows = placements.get(job.index)!;
        for (let k = 0; k < rows.length / 12; k++) {
          const key = batchKey(job, rows[k * 12 + 3], rows[k * 12 + 7]), id = `b${stage}|${key}`;
          const gone = folded(rows, k);   // §50: a stand-in a kit building replaces: its batch keeps its stand-in (the table's id) but not the copy
          let b = batches.get(id);
          if (!b) {
            const stand = new THREE.Object3D(); stand.userData.vid = id; stand.userData.group = job.group; stand.name = `town stand-in ${id}`;
            stand.matrixAutoUpdate = false; stand.matrixWorldNeedsUpdate = true; host.parent.add(stand);   // the city's frozen matrices (carScene fast()) update only what is flagged
            b = { id, stage, key, m: job.m, group: job.group, items: [], source: new Map(), nv: new Map(), runs: runsOf.get(id) ?? null, narrow: null, stand, mesh: null, ready: false, building: false, asked: false };
            batches.set(id, b);
          }
          if (gone) continue;
          b.items.push({ job, rows, k }); b.source.set(job.g, src(job.g)); b.nv.set(job.g, nv(job.g));
        }
      }
    },
    /** once every stage is in: the table must match the scene (stand-ins included); otherwise the whole town is built at once, as before */
    async verify(scene: THREE.Scene, frames: number, rest: () => Promise<void>) {
      const byId = uniqueIds(scene), ids = [...byId.keys()].filter(v => byId.get(v)).sort(), v = pvsVersion(ids, frames);
      verified = v === table.version || !!table.versions?.includes(v);
      const never = [...batches.values()].filter(b => !b.runs?.length).length;
      console.info(verified ? `[town] by area: ${batches.size} batches, ${never} never seen` : '[town] the visibility table does not match this scene: the whole town is built');
      if (!verified) await this.buildAll(rest);
    },
    async buildAll(rest: () => Promise<void>) { all = true; for (const b of batches.values()) { build(b, true); await rest(); } },
    /** before a frame is drawn: what this frame sees is built now; what lies ahead a little per frame; what is far behind is freed */
    update(frame: number, scrollingBack: boolean) {
      if (all) return;
      const s = sample(frame), a0 = s - 1, b0 = s + 1;
      const ahead = (scrollingBack ? BACK : AHEAD) / table.step, behind = (scrollingBack ? AHEAD : BACK) / table.step, keep = KEEP / table.step;
      const t0 = performance.now(), toAsk: Batch[] = [];
      cur = s;
      for (const b of batches.values()) {
        const r = b.runs;
        if (!r || !r.length || !b.items.length) continue;
        if (seen(r, a0, b0)) { build(b, true); continue; }   // seen now and not there yet (a jump): made here, before this frame is drawn
        if (b.mesh) { if (!seen(r, s - keep, s + keep)) free(b); continue; }
        if (b.asked || b.building || !seen(r, s - behind, s + ahead)) continue;
        if (host.bake && workerStages.has(b.stage)) { if (toAsk.length < ASK) toAsk.push(b); }   // ahead: made in the worker
        else if (performance.now() - t0 < BUDGET) build(b, false);   // no worker: here, a few per frame
      }
      if (toAsk.length) ask(toAsk);
    },
    /** the worker kept this stage's town (carScene: bakeStageAsync returned the stage's batches) */
    inWorker(stage: number) {
      workerStages.add(stage);
      // at once, what the film around the current frame needs (else the first frames would make it here)
      const want = [...batches.values()].filter(b => b.stage === stage && !b.mesh && !b.asked && b.items.length && b.runs?.length && seen(b.runs, cur - BACK / table.step, cur + AHEAD / table.step));
      if (want.length && !all) ask(want);
    },
    /** like the visibility table: built batches that cannot be seen from this frame are left out of the draw, then put back */
    /** the portrait table (fetched by carScene once the camera is narrow); used only if it samples the film as the 16:9 one does */
    setPortrait(t: PvsTable) {
      if (t.step !== table.step || t.from !== table.from || !t.aspect) return;
      portrait = { aspect: t.aspect, runs: new Map(t.ids.map((id, i) => [id, t.runs[i]])) };
      for (const b of batches.values()) b.narrow = portrait.runs.get(b.id) ?? null;
    },
    hide(frame: number, aspect = 16 / 9) {
      if (all || !verified) return 0;
      const narrow = !!portrait && aspect <= portrait.aspect + 1e-6;
      const s = sample(frame);
      if (Math.floor(s) - 1 !== lo || Math.ceil(s) + 1 !== hi) { lo = Math.floor(s) - 1; hi = Math.ceil(s) + 1; }
      for (const b of batches.values()) if (b.mesh?.visible && b.ready && !seen((narrow ? b.narrow ?? b.runs : b.runs) ?? [], lo, hi)) { b.mesh.visible = false; hidden.push(b.mesh); }
      return hidden.length;
    },
    restore() { for (const o of hidden) o.visible = true; hidden.length = 0; },
    stats: () => ({ batches: batches.size, built, peak, all, verified, madeHere, madeInWorker: madeThere }),
    dispose() { const src = new Set<THREE.BufferGeometry>(); for (const b of batches.values()) { free(b); b.stand.removeFromParent(); b.source.forEach(g => src.add(g)); } src.forEach(g => g.dispose()); batches.clear(); },
  };
}
export type TownStream = ReturnType<typeof makeTownStream>;
