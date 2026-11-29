import * as THREE from 'three';
const clamp = x => Math.min(1, Math.max(0, x)); const smooth = x => { const t = clamp(x); return t * t * (3 - 2 * t); }; const mix = (a, b, t) => a + (b - a) * t;
function duneHeight(x, y) {
  const foreground = .025 * Math.sin(x * .19 + y * .13) + .018 * Math.sin(x * .09 - y * .16);
  const a = 1.35 * Math.exp(-(((y - (17 + 7 * Math.sin(x * .052))) / 8.5) ** 2));
  const b = Math.exp(-(((y - (34 - 10 * Math.sin(x * .043 + .6))) / 12) ** 2));
  const c = .55 * Math.exp(-(((y - (53 + 8 * Math.sin(x * .035))) / 15) ** 2));
  return foreground + a + b + c + .1 * Math.sin(x * .25 + y * .11) * Math.sin(y * .17);
}
const axis = n => { const outer = Array.from({ length: 48 }, (_, i) => 70 * Math.pow(45000 / 70, (i + 1) / 48)); return [...outer.map(x => -x).reverse(), ...Array.from({ length: n + 1 }, (_, i) => -70 + 140 * i / n), ...outer]; };
export function makeDunesOrig(segmentsX, segmentsZ) {
  const g = new THREE.BufferGeometry(), pos = [], uv = [], idx = [];
  const xs = axis(segmentsX), zs = axis(segmentsZ).reverse();
  for (const z of zs) { const sourceY = -z; for (const x of xs) { const t = smooth((Math.hypot(x, z) - 55) / 180); const macro = 10 * Math.sin(x * .0013 + z * .0017) + 7 * Math.cos(x * .0021 - z * .0011) + 3 * Math.sin(x * .004 - z * .003); pos.push(x, mix(duneHeight(x, sourceY), macro, t), z); uv.push(x * .14, sourceY * .14); } }
  for (let j = 0; j < zs.length - 1; j++) for (let i = 0; i < xs.length - 1; i++) { const a = j * xs.length + i, b = a + xs.length; idx.push(a, a + 1, b, a + 1, b + 1, b); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
export function* duneSteps(g, segmentsX, segmentsZ) {
  const xs = axis(segmentsX), zs = axis(segmentsZ).reverse(), X = xs.length, Z = zs.length, nv = X * Z;
  const pos = new Float32Array(nv * 3), uv = new Float32Array(nv * 2);
  for (let j = 0, v = 0; j < Z; j++) { const z = zs[j], sourceY = -z;
    for (let i = 0; i < X; i++, v++) { const x = xs[i]; const t = smooth((Math.hypot(x, z) - 55) / 180); const macro = 10 * Math.sin(x * .0013 + z * .0017) + 7 * Math.cos(x * .0021 - z * .0011) + 3 * Math.sin(x * .004 - z * .003);
      pos[v * 3] = x; pos[v * 3 + 1] = mix(duneHeight(x, sourceY), macro, t); pos[v * 3 + 2] = z; uv[v * 2] = x * .14; uv[v * 2 + 1] = sourceY * .14; }
    yield; }
  const ni = (Z - 1) * (X - 1) * 6, idx = nv - 1 >= 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
  for (let j = 0, k = 0; j < Z - 1; j++) { for (let i = 0; i < X - 1; i++) { const a = j * X + i, b = a + X; idx[k++] = a; idx[k++] = a + 1; idx[k++] = b; idx[k++] = a + 1; idx[k++] = b + 1; idx[k++] = b; } if (j % 16 === 15) yield; }
  const nrm = new Float32Array(nv * 3);
  for (let i = 0; i < ni; i += 3) {
    const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3;
    const pAx = pos[a], pAy = pos[a + 1], pAz = pos[a + 2], pBx = pos[b], pBy = pos[b + 1], pBz = pos[b + 2], pCx = pos[c], pCy = pos[c + 1], pCz = pos[c + 2];
    const cbx = pCx - pBx, cby = pCy - pBy, cbz = pCz - pBz, abx = pAx - pBx, aby = pAy - pBy, abz = pAz - pBz;
    const nx = cby * abz - cbz * aby, ny = cbz * abx - cbx * abz, nz = cbx * aby - cby * abx;
    const nAx = nrm[a] + nx, nAy = nrm[a + 1] + ny, nAz = nrm[a + 2] + nz, nBx = nrm[b] + nx, nBy = nrm[b + 1] + ny, nBz = nrm[b + 2] + nz, nCx = nrm[c] + nx, nCy = nrm[c + 1] + ny, nCz = nrm[c + 2] + nz;
    nrm[a] = nAx; nrm[a + 1] = nAy; nrm[a + 2] = nAz; nrm[b] = nBx; nrm[b + 1] = nBy; nrm[b + 2] = nBz; nrm[c] = nCx; nrm[c + 1] = nCy; nrm[c + 2] = nCz;
    if (i % 30000 === 29997) yield;
  }
  for (let v = 0; v < nv; v++) { const x = nrm[v * 3], y = nrm[v * 3 + 1], z = nrm[v * 3 + 2], inv = 1 / (Math.sqrt(x * x + y * y + z * z) || 1); nrm[v * 3] = x * inv; nrm[v * 3 + 1] = y * inv; nrm[v * 3 + 2] = z * inv; }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3)); g.setIndex(new THREE.BufferAttribute(idx, 1));
}
const same = (x, y) => { if (x.constructor !== y.constructor || x.length !== y.length) return `type/len ${x.constructor.name}/${y.constructor.name} ${x.length}/${y.length}`; const bx = new Uint8Array(x.buffer, x.byteOffset, x.byteLength), by = new Uint8Array(y.buffer, y.byteOffset, y.byteLength); for (let k = 0; k < bx.length; k++) if (bx[k] !== by[k]) return 'diff@' + k; return 'identical'; };
for (const [sx, sz] of [[150, 122], [84, 68]]) {
  let t = performance.now(); const A = makeDunesOrig(sx, sz); const to = performance.now() - t;
  const B = new THREE.BufferGeometry(); t = performance.now(); let steps = 0, worst = 0; const gen = duneSteps(B, sx, sz); for (;;) { const s0 = performance.now(); const r = gen.next(); worst = Math.max(worst, performance.now() - s0); steps++; if (r.done) break; } const tf = performance.now() - t;
  console.log(`${sx}x${sz}: orig ${to.toFixed(1)} ms | stepped total ${tf.toFixed(1)} ms in ${steps} steps, worst step ${worst.toFixed(2)} ms | position ${same(A.attributes.position.array, B.attributes.position.array)} uv ${same(A.attributes.uv.array, B.attributes.uv.array)} normal ${same(A.attributes.normal.array, B.attributes.normal.array)} index ${same(A.index.array, B.index.array)} (${A.index.array.constructor.name})`);
}
