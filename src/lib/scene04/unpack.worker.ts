/** ARS-103: decodes car-film geometry stages off the main thread (35 MB for stage 1 was a 0.7 s freeze on phones). */
import { decodeStage, type Decoded } from './unpackCore';
import { bake, type BakeJob } from './bakeCore';

/** ARS-120 item 4: a decoded stage kept here until its merged batches are asked for (then freed) */
const kept = new Map<number, Decoded>();
/** §50.6: per stage, the stand-in town's jobs and just the geometry and rows they use, kept for the page's life (a few MB) */
const town = new Map<number, { d: Decoded; jobs: BakeJob[] }>();

/** ARS-112: send a stage as a few large arrays plus an offset table, not thousands of small ones: receiving each small array
 *  costs the main thread (stage 2 arrived as one 95 ms message on a phone). unpack.ts slices them back into views. */
self.onmessage = (e: MessageEvent<{ id: number; meta: unknown; stage: number; buffer: ArrayBuffer; keep?: boolean; bake?: BakeJob[]; town?: BakeJob[]; townKeys?: string[]; drop?: boolean }>) => {
  const { id, meta, stage, buffer } = e.data;
  if (e.data.drop) { kept.delete(stage); return; }
  if (e.data.townKeys) {   // §50.6: some of the town's batches, by key
    try {
      const t = town.get(stage); if (!t) throw new Error(`stage ${stage}: no town kept`);
      const baked = bake(t.d, t.jobs, new Set(e.data.townKeys));
      (self as unknown as Worker).postMessage({ id, baked }, baked.flatMap(b => [...b.arrays.map(a => a.buffer), b.index.buffer]));
    } catch (err) { (self as unknown as Worker).postMessage({ id, err: String(err) }); }
    return;
  }
  if (e.data.bake) {   // ARS-120 item 4: the merged batches of a stage decoded here earlier
    try {
      const d = kept.get(stage); kept.delete(stage); if (!d) throw new Error(`stage ${stage} is not kept`);
      if (e.data.town?.length) {   // §50.6: before the stage is freed, keep what the town needs (views into the stage's arrays: copied)
        const geoms: Decoded['geoms'] = new Map(), rows: Decoded['rows'] = new Map();
        for (const j of e.data.town) {
          const g = d.geoms.get(j.g)!; if (!geoms.has(j.g)) geoms.set(j.g, { position: g.position.slice(), normal: g.normal.slice(), index: g.index.slice(), uv: g.uv ? g.uv.slice() : null });
          rows.set(j.index, d.rows.get(j.index)!.slice());
        }
        town.set(stage, { d: { geoms, rows }, jobs: e.data.town });
      }
      const baked = bake(d, e.data.bake);
      (self as unknown as Worker).postMessage({ id, baked }, baked.flatMap(b => [...b.arrays.map(a => a.buffer), b.index.buffer]));
    } catch (err) { (self as unknown as Worker).postMessage({ id, err: String(err) }); }
    return;
  }
  try {
    const d = decodeStage(meta, stage, buffer);
    let nPos = 0, nNor = 0, n16 = 0, n32 = 0, nUv = 0, nRow = 0;
    for (const g of d.geoms.values()) { nPos += g.position.length; nNor += g.normal.length; if (g.index instanceof Uint32Array) n32 += g.index.length; else n16 += g.index.length; nUv += g.uv?.length ?? 0; }
    for (const r of d.rows.values()) nRow += r.length;
    const pos = new Float32Array(nPos), nor = new Int8Array(nNor), i16 = new Uint16Array(n16), i32 = new Uint32Array(n32), uv = new Float32Array(nUv), rows = new Float32Array(nRow);
    const gt = new Int32Array(d.geoms.size * 8), rt = new Int32Array(d.rows.size * 3);   // geoms: id, pos, nor, index, uv offsets (uv -1 = none), wide index, index length; rows: id, offset, length
    let k = 0, a = 0, b = 0, c16 = 0, c32 = 0, u = 0;
    for (const [gid, g] of d.geoms) {
      const wide = g.index instanceof Uint32Array;
      gt.set([gid, a, b, wide ? c32 : c16, g.uv ? u : -1, wide ? 1 : 0, g.index.length, g.position.length], k * 8); k++;
      pos.set(g.position, a); a += g.position.length; nor.set(g.normal, b); b += g.normal.length;
      if (wide) { i32.set(g.index, c32); c32 += g.index.length; } else { i16.set(g.index, c16); c16 += g.index.length; }
      if (g.uv) { uv.set(g.uv, u); u += g.uv.length; }
    }
    k = 0; let o = 0;
    for (const [rid, r] of d.rows) { rt.set([rid, o, r.length], k * 3); k++; rows.set(r, o); o += r.length; }
    const packed = { gt, rt, pos, nor, i16, i32, uv, rows };
    (self as unknown as Worker).postMessage({ id, packed }, [gt.buffer, rt.buffer, pos.buffer, nor.buffer, i16.buffer, i32.buffer, uv.buffer, rows.buffer]);
    if (e.data.keep) kept.set(stage, d);   // the packed copies went to the main thread; these views stay for bake
  } catch (err) {
    (self as unknown as Worker).postMessage({ id, err: String(err) });
  }
};
