/** ARS-103: the decoder alone (no Worker creation here: the worker imports this file).
 *  Turns one packed stage (see scripts/pack_car.mjs) back into geometry arrays and instance placements. */
/* eslint-disable @typescript-eslint/no-explicit-any */
type Words = Uint16Array | Uint32Array;
export type Decoded = { geoms: Map<number, { position: Float32Array<ArrayBuffer>; normal: Int8Array<ArrayBuffer>; index: Uint16Array<ArrayBuffer> | Uint32Array<ArrayBuffer>; uv: Float32Array<ArrayBuffer> | null }>; rows: Map<number, Float32Array> };
const unplane = <T extends Words>(bytes: Uint8Array, at: number, count: number, width: number, Type: new (n: number) => T): T => {
  const out = new Type(count);
  for (let k = 0; k < width; k++) { const base = at + k * count; for (let i = 0; i < count; i++) out[i] |= bytes[base + i] << (8 * k); }
  return out;
};

export function decodeStage(data: any, stage: number, buffer: ArrayBuffer): Decoded {
  const bytes = new Uint8Array(buffer), geoms: Decoded['geoms'] = new Map(), rows: Decoded['rows'] = new Map();
  let at = 0;
  data.geoms.forEach((g: any, id: number) => {
    if (g.s !== stage) return;
    const { nv, ni } = g;
    const zz = unplane(bytes, at, nv * 3, 2, Uint16Array); at += nv * 6;
    const position = new Float32Array(nv * 3), normal = new Int8Array(nv * 3);
    for (let c = 0; c < 3; c++) {
      let p = 0, n = 0;
      for (let i = 0; i < nv; i++) {
        const z = zz[c * nv + i];
        p = ((p + ((z >>> 1) ^ -(z & 1))) << 16) >> 16;
        position[i * 3 + c] = g.c[c] + p / 32767 * g.h[c];
        n = ((n + bytes[at + c * nv + i]) << 24) >> 24;
        normal[i * 3 + c] = n;
      }
    }
    at += nv * 3;
    const wide = nv > 65535, w = wide ? 4 : 2;
    const codes = unplane(bytes, at, ni, w, Uint32Array); at += ni * w;
    const index = wide ? new Uint32Array(ni) : new Uint16Array(ni);
    for (let i = 0, next = 0; i < ni; i++) index[i] = codes[i] ? next - codes[i] : next++;
    let uv: Float32Array<ArrayBuffer> | null = null;
    if (g.t) {
      const f = new Float32Array(unplane(bytes, at, nv * 2, 4, Uint32Array).buffer as ArrayBuffer); at += nv * 8;
      uv = new Float32Array(nv * 2);
      for (let i = 0; i < nv; i++) { uv[i * 2] = f[i]; uv[i * 2 + 1] = f[nv + i]; }
    }
    geoms.set(id, { position, normal, index, uv });
  });
  // §50 (town kit): the stand-in houses that real kit buildings replace are folded to nothing here (their pieces keep their place in
  // every batch, so batch ids and the visibility tables stay the same); data.hide comes from townKit.ts
  const hideInst = data.hide ? new Set<number>(data.hide.inst) : null, hideKeys = data.hide ? new Set<string>(data.hide.keys) : null;
  data.instances.forEach((it: any, i: number) => {
    if (data.geoms[it.g].s !== stage) return;
    const col = new Float32Array(unplane(bytes, at, it.n * 12, 4, Uint32Array).buffer as ArrayBuffer); at += it.n * 48;
    const r = new Float32Array(it.n * 12);
    for (let k = 0; k < it.n; k++) for (let c = 0; c < 12; c++) r[k * 12 + c] = col[c * it.n + k];
    if (hideInst?.has(i)) for (let k = 0; k < it.n; k++)
      if (hideKeys!.has(`${Math.round(r[k * 12 + 3] * 10)},${Math.round(r[k * 12 + 7] * 10)}`)) for (const c of [0, 1, 2, 4, 5, 6, 8, 9, 10]) r[k * 12 + c] = 0;
    rows.set(i, r);
  });
  if (at !== bytes.length) throw new Error(`stage ${stage}: read ${at} of ${bytes.length} bytes`);
  return { geoms, rows };
}

