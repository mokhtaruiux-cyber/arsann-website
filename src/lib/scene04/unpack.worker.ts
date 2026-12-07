/** ARS-103: decodes car-film geometry stages off the main thread (35 MB for stage 1 was a 0.7 s freeze on phones). */
import { decodeStage } from './unpackCore';

self.onmessage = (e: MessageEvent<{ id: number; meta: unknown; stage: number; buffer: ArrayBuffer }>) => {
  const { id, meta, stage, buffer } = e.data;
  try {
    const d = decodeStage(meta, stage, buffer);
    const transfer: ArrayBuffer[] = [];
    for (const g of d.geoms.values()) { transfer.push(g.position.buffer, g.normal.buffer, g.index.buffer as ArrayBuffer); if (g.uv) transfer.push(g.uv.buffer); }
    for (const r of d.rows.values()) transfer.push(r.buffer as ArrayBuffer);
    (self as unknown as Worker).postMessage({ id, d }, transfer);
  } catch (err) {
    (self as unknown as Worker).postMessage({ id, err: String(err) });
  }
};
