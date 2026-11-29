import * as THREE from 'three'; import fs from 'node:fs';
import { finishOrig } from './orig.mjs'; import { finishFast } from './fast.mjs';
const W = process.argv[2];
const TYPES = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array, 5121: Uint8Array };
const SIZE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
function load(f) { const b = fs.readFileSync(f); const jl = b.readUInt32LE(12); const j = JSON.parse(b.subarray(20, 20 + jl).toString()); const bin = b.subarray(20 + jl + 8);
  const acc = i => { const a = j.accessors[i], v = j.bufferViews[a.bufferView], T = TYPES[a.componentType], k = SIZE[a.type]; if (v.byteStride && v.byteStride !== k * T.BYTES_PER_ELEMENT) throw new Error('stride');
    const off = bin.byteOffset + (v.byteOffset ?? 0) + (a.byteOffset ?? 0); return { arr: new T(bin.buffer.slice(off, off + a.count * k * T.BYTES_PER_ELEMENT)), k, norm: !!a.normalized }; };
  const out = []; for (const m of j.meshes) for (const pr of m.primitives) { const g = new THREE.BufferGeometry(); for (const [n, i] of Object.entries(pr.attributes)) { const a = acc(i); g.setAttribute(n.toLowerCase(), new THREE.BufferAttribute(a.arr, a.k, a.norm)); } const ix = acc(pr.indices); g.setIndex(new THREE.BufferAttribute(ix.arr, 1)); out.push(g); } return out; }
const sum = { orig: 0, fast: 0 }; let identical = true;
for (const [f, kind] of [[W + '/public/models/scene03/horse.glb', 'horse'], [W + '/public/models/scene03/man.glb', 'man']]) {
  for (let rep = 0; rep < 6; rep++) {
    const A = load(f), B = load(f);
    let t = performance.now(); A.forEach(g => finishOrig(g, kind)); const to = performance.now() - t;
    t = performance.now(); B.forEach(g => finishFast(g, kind)); const tf = performance.now() - t;
    if (rep >= 2) { sum.orig += to; sum.fast += tf; }
    for (let i = 0; i < A.length; i++) for (const n of ['position', 'normal']) { const x = A[i].getAttribute(n).array, y = B[i].getAttribute(n).array; const bx = new Uint32Array(x.buffer, x.byteOffset, x.length), by = new Uint32Array(y.buffer, y.byteOffset, y.length); for (let k = 0; k < bx.length; k++) if (bx[k] !== by[k]) { identical = false; console.log('DIFF', kind, n, k, x[k], y[k]); break; } }
    if (rep === 5) console.log(kind, 'orig', to.toFixed(1), 'ms fast', tf.toFixed(1), 'ms');
  }
}
console.log('bit-identical positions+normals:', identical, 'avg(4 reps) orig', (sum.orig / 4).toFixed(1), 'fast', (sum.fast / 4).toFixed(1));
