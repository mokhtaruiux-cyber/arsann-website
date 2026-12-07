/** Turns packed car-film stages back into geometry; decodeStageAsync runs the decoder in a Worker (ARS-103). */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { decodeStage, type Decoded } from './unpackCore';
export { decodeStage, type Decoded };

/** ARS-103: decodeStage in a Worker (the main thread stays free for the scene on screen). Falls back to the main thread if a Worker cannot start. */
let worker: Worker | null | undefined; let seq = 0;
const pending = new Map<number, { ok: (d: Decoded) => void; no: (e: Error) => void }>();
function getWorker(): Worker | null {
  if (worker !== undefined) return worker;
  try {
    worker = new Worker(new URL('./unpack.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e: MessageEvent<{ id: number; d?: Decoded; err?: string }>) => { const p = pending.get(e.data.id); if (!p) return; pending.delete(e.data.id); if (e.data.d) p.ok(e.data.d); else p.no(new Error(e.data.err)); };
    worker.onerror = ev => { ev.preventDefault?.(); for (const p of pending.values()) p.no(new Error('unpack worker failed')); pending.clear(); worker?.terminate(); worker = null; };
  } catch { worker = null; }
  return worker;
}
export function decodeStageAsync(data: any, stage: number, buffer: ArrayBuffer): Promise<Decoded> {
  const w = getWorker();
  if (!w) return Promise.resolve(decodeStage(data, stage, buffer));
  const meta = { geoms: data.geoms.map((g: any) => ({ s: g.s, nv: g.nv, ni: g.ni, c: g.c, h: g.h, t: g.t })), instances: data.instances.map((it: any) => ({ g: it.g, n: it.n })) };
  const id = ++seq;
  return new Promise<Decoded>((ok, no) => {
    pending.set(id, { ok, no });
    try { w.postMessage({ id, meta, stage, buffer }, [buffer]); }
    catch { pending.delete(id); ok(decodeStage(data, stage, buffer)); }   // nothing was transferred: decode here
  });
}
