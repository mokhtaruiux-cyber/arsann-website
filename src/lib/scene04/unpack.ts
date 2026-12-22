/** Turns packed car-film stages back into geometry; decodeStageAsync runs the decoder in a Worker (ARS-103). */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { decodeStage, type Decoded } from './unpackCore';
import type { BakeJob, BakedBatch } from './bakeCore';
export { decodeStage, type Decoded };

type Packed = { gt: Int32Array; rt: Int32Array; pos: Float32Array<ArrayBuffer>; nor: Int8Array<ArrayBuffer>; i16: Uint16Array<ArrayBuffer>; i32: Uint32Array<ArrayBuffer>; uv: Float32Array<ArrayBuffer>; rows: Float32Array };
/** ARS-112: the worker sends a stage as a few large arrays plus an offset table (see unpack.worker.ts); make the per-geometry views again. */
function unpackMessage({ gt, rt, pos, nor, i16, i32, uv, rows }: Packed): Decoded {
  const geoms: Decoded['geoms'] = new Map(), out: Decoded['rows'] = new Map();
  for (let k = 0; k < gt.length; k += 8) {
    const [id, a, b, c, u, wide, ni, nv] = gt.subarray(k, k + 8);
    geoms.set(id, { position: pos.subarray(a, a + nv), normal: nor.subarray(b, b + nv), index: wide ? i32.subarray(c, c + ni) : i16.subarray(c, c + ni), uv: u < 0 ? null : uv.subarray(u, u + (nv / 3) * 2) });
  }
  for (let k = 0; k < rt.length; k += 3) out.set(rt[k], rows.subarray(rt[k + 1], rt[k + 1] + rt[k + 2]));
  return { geoms, rows: out };
}
/** ARS-103: decodeStage in a Worker (the main thread stays free for the scene on screen). Falls back to the main thread if a Worker cannot start. */
let worker: Worker | null | undefined; let seq = 0;
const pending = new Map<number, { ok: (d: Decoded) => void; no: (e: Error) => void; baked?: (b: BakedBatch[] | null) => void }>();
function getWorker(): Worker | null {
  if (worker !== undefined) return worker;
  try {
    worker = new Worker(new URL('./unpack.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e: MessageEvent<{ id: number; packed?: Packed; baked?: BakedBatch[]; err?: string }>) => { const p = pending.get(e.data.id); if (!p) return; pending.delete(e.data.id);
      if (p.baked) p.baked(e.data.baked ?? null); else if (e.data.packed) p.ok(unpackMessage(e.data.packed)); else p.no(new Error(e.data.err)); };
    worker.onerror = ev => { ev.preventDefault?.(); for (const p of pending.values()) if (p.baked) p.baked(null); else p.no(new Error('unpack worker failed')); pending.clear(); keptStages.clear(); worker?.terminate(); worker = null; };
  } catch { worker = null; }
  return worker;
}
/** `keep`: the worker keeps the decoded stage for bakeStageAsync (ARS-120 item 4); `kept(stage)` tells whether it did */
const keptStages = new Set<number>();
export const kept = (stage: number) => keptStages.has(stage);
export function decodeStageAsync(data: any, stage: number, buffer: ArrayBuffer, keep = false): Promise<Decoded> {
  const w = getWorker();
  if (!w) return Promise.resolve(decodeStage(data, stage, buffer));
  const meta = { geoms: data.geoms.map((g: any) => ({ s: g.s, nv: g.nv, ni: g.ni, c: g.c, h: g.h, t: g.t })), instances: data.instances.map((it: any) => ({ g: it.g, n: it.n })), hide: data.hide };
  const id = ++seq;
  return new Promise<Decoded>((ok, no) => {
    pending.set(id, { ok, no });
    try { w.postMessage({ id, meta, stage, buffer, keep }, [buffer]); if (keep) keptStages.add(stage); }
    catch { pending.delete(id); ok(decodeStage(data, stage, buffer)); }   // nothing was transferred: decode here
  });
}
/** ARS-120 item 4: the merged batches of a stage the worker kept (decodeStageAsync keep=true), made in the worker (bakeCore.ts).
 *  null = not possible (no worker, stage not kept, or a batch the worker does not handle): the caller then merges on the main thread. */
/** `town` (§50.6): the stand-in town's jobs, which the worker keeps for bakeTownAsync (only when this returns batches) */
export function bakeStageAsync(stage: number, jobs: BakeJob[], town: BakeJob[] = []): Promise<BakedBatch[] | null> {
  const w = worker; if (!w || !keptStages.delete(stage)) return Promise.resolve(null);
  const id = ++seq;
  return new Promise(res => { pending.set(id, { ok: () => {}, no: () => {}, baked: res }); try { w.postMessage({ id, stage, bake: jobs, town }); } catch { pending.delete(id); res(null); } });
}
/** free a kept stage that will not be baked there */
export function dropStage(stage: number) { if (keptStages.delete(stage)) worker?.postMessage({ stage, drop: true }); }
/** §50.6: the town's batches with these keys, made in the worker from what bakeStageAsync kept; null = not possible (the caller merges
 *  them on the main thread) */
export function bakeTownAsync(stage: number, keys: string[]): Promise<BakedBatch[] | null> {
  const w = worker; if (!w) return Promise.resolve(null);
  const id = ++seq;
  return new Promise(res => { pending.set(id, { ok: () => {}, no: () => {}, baked: res }); try { w.postMessage({ id, stage, townKeys: keys }); } catch { pending.delete(id); res(null); } });
}
