/** ARS-120 (Phase 1, item 4): the car's merged batches, made where the stage was decoded (the decode worker) instead of on the main thread.
 *
 *  Same steps, in the same order, with three.js's own code (its source modules: BufferAttribute.applyMatrix4 / applyNormalMatrix, Matrix3
 *  getNormalMatrix, Matrix4.set), as carScene.ts runs them on the main thread (clone each copy, tint it or keep its uv, applyMatrix4, then
 *  mergeSliced): the merged arrays are byte-identical (checked in diagnostics builds: timings.bakeDigest with ?p1=-workerbuild vs default).
 *  No Worker here: the worker and carScene.ts both import this file. */
import { BufferAttribute } from 'three/src/core/BufferAttribute.js';
import { Matrix3 } from 'three/src/math/Matrix3.js';
import { Matrix4 } from 'three/src/math/Matrix4.js';
import type { Decoded } from './unpackCore';

/** One placement row set that is merged rather than instanced. `tint`: vertex colour (normalised 16-bit) for palette materials, which drop
 *  their uv; `cell`: static city pieces are batched per 600 m cell (cellKey), the rest per key0 only. */
export type BakeJob = { index: number; g: number; key0: string; cell: boolean; tint: [number, number, number] | null; m: number; group: string;
  /** ARS-122 W3a: palette part's slot in the roughness/metalness table (carScene.ts rmSlot), one unsigned byte per vertex ('rm') */
  rm?: number | null;
  /** ARS-147: clearing boxes of a later scene (Scene 16's corridor), 4 numbers each: centre x, y and half size x, y (metres) */
  clear?: number[] | null };
export type BakedArray = Float32Array<ArrayBuffer> | Int8Array<ArrayBuffer> | Uint16Array<ArrayBuffer> | Uint8Array<ArrayBuffer>;
export type BakedBatch = { key: string; m: number; group: string; names: string[]; arrays: BakedArray[]; index: Uint16Array<ArrayBuffer> | Uint32Array<ArrayBuffer>; empty?: true };

/** Batch cell of a static piece: fine cells in the centre, coarse ones far out (shared with carScene.ts). */
export const cellKey = (x: number, y: number, fine: number) => (Math.abs(x) < 300 && y > -450 && y < 250) ? `${Math.floor(x / fine)},${Math.floor(y / fine)}` : `far ${Math.floor(x / 900)},${Math.floor(y / 900)}`;
/** Batch of one copy (shared with carScene.ts). ARS-147: a static copy inside a clearing box goes to a batch of its own ("…|clear <box>"),
 *  which the page switches off from that scene's cut; without boxes every key is exactly as before. */
export const batchKey = (job: BakeJob, x: number, y: number) => {
  if (!job.cell) return job.key0;
  const key = `${job.key0}|${cellKey(x, y, 600)}`, c = job.clear;
  if (c) for (let i = 0; i < c.length; i += 4) if (Math.abs(x - c[i]) < c[i + 2] && Math.abs(y - c[i + 1]) < c[i + 3]) return `${key}|clear ${i / 4}`;
  return key;
};

/** §50 (town kit): a copy folded to nothing (unpackCore.ts data.hide: a stand-in a kit building replaces) is left out of every merge */
export const folded = (rows: Float32Array, k: number) => rows[k * 12] === 0 && rows[k * 12 + 1] === 0 && rows[k * 12 + 2] === 0 && rows[k * 12 + 5] === 0 && rows[k * 12 + 10] === 0;

/** `only` (§50.6, the town by area): bake just these batch keys */
export function bake(d: Decoded, jobs: BakeJob[], only?: Set<string>): BakedBatch[] {
  // 1. every copy to its batch, in the order the main thread visits them (placements in index order, copies in order)
  const batches = new Map<string, { m: number; group: string; parts: [BakeJob, number][] }>(), emptied = new Map<string, BakeJob>();
  for (const job of jobs) {
    const rows = d.rows.get(job.index); if (!rows) throw new Error(`bake: no rows for ${job.index}`);
    for (let k = 0; k < rows.length / 12; k++) {
      if (folded(rows, k)) { if (!only) emptied.set(batchKey(job, rows[k * 12 + 3], rows[k * 12 + 7]), job); continue; }
      const key = batchKey(job, rows[k * 12 + 3], rows[k * 12 + 7]);
      if (only && !only.has(key)) continue;
      let b = batches.get(key); if (!b) batches.set(key, b = { m: job.m, group: job.group, parts: [] });
      b.parts.push([job, k]);
    }
  }
  // 2. per batch, each copy transformed straight into the merged arrays
  const place = new Matrix4(), normalMatrix = new Matrix3(), out: BakedBatch[] = [];
  for (const [key, b] of batches) {
    const names = (job: BakeJob) => job.tint ? ['position', 'normal', 'color', ...(job.rm != null ? ['rm'] : [])] : d.geoms.get(job.g)!.uv ? ['position', 'normal', 'uv'] : ['position', 'normal'];
    const first = names(b.parts[0][0]).join();
    let nv = 0, ni = 0;
    for (const [job] of b.parts) {
      if (names(job).join() !== first) throw new Error('bake: mixed attributes in one batch');   // the main thread would use mergeGeometries: let it
      const s = d.geoms.get(job.g)!; nv += s.position.length / 3; ni += s.index.length;
    }
    const position = new Float32Array(nv * 3), normal = new Int8Array(nv * 3), extra = b.parts[0][0].tint ? new Uint16Array(nv * 3) : d.geoms.get(b.parts[0][0].g)!.uv ? new Float32Array(nv * 2) : null;
    const rm = b.parts[0][0].rm != null ? new Uint8Array(nv) : null;
    const index = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
    let vo = 0, io = 0;
    for (const [job, k] of b.parts) {
      const s = d.geoms.get(job.g)!, r = d.rows.get(job.index)!.subarray(k * 12, k * 12 + 12), count = s.position.length / 3;
      place.set(r[0], r[1], r[2], r[3], r[4], r[5], r[6], r[7], r[8], r[9], r[10], r[11], 0, 0, 0, 1);
      const pos = position.subarray(vo * 3, (vo + count) * 3); pos.set(s.position); new BufferAttribute(pos, 3).applyMatrix4(place);
      const nor = normal.subarray(vo * 3, (vo + count) * 3); nor.set(s.normal); new BufferAttribute(nor, 3, true).applyNormalMatrix(normalMatrix.getNormalMatrix(place));
      if (job.tint) { const t = job.tint, c = (extra as Uint16Array).subarray(vo * 3, (vo + count) * 3); for (let i = 0; i < c.length; i++) c[i] = t[i % 3]; }
      if (rm && job.rm != null) rm.fill(job.rm, vo, vo + count);
      else if (s.uv) (extra as Float32Array).set(s.uv, vo * 2);
      for (let i = 0; i < s.index.length; i++) index[io + i] = s.index[i] + vo;
      vo += count; io += s.index.length;
    }
    out.push({ key, m: b.m, group: b.group, names: first.split(','), arrays: [position, normal, ...(extra ? [extra] : []), ...(rm ? [rm] : [])], index });
  }
  // §50 phone tuning: a batch every copy of which was folded away comes back empty, so the main thread keeps its id (visibility table)
  for (const [key, job] of emptied) if (!batches.has(key)) out.push({ key, m: job.m, group: job.group, names: [], arrays: [], index: new Uint16Array(0), empty: true });
  return out;
}

/** FNV-1a over the bytes of a batch's arrays (diagnostics: both paths must give the same digest) */
export function digestArrays(h: number, arrays: ArrayBufferView[]) {
  for (const a of arrays) { const u = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); for (let i = 0; i < u.length; i++) { h ^= u[i]; h = Math.imul(h, 16777619) >>> 0; } }
  return h;
}
