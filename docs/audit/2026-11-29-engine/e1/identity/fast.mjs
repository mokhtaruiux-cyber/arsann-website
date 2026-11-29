// candidate: same arithmetic in the same order, without per-vertex objects, string edge keys or Sets
export function finishFast(geometry, kind) {
  const p = geometry.getAttribute('position'), index = geometry.getIndex();
  if (!index || !p || geometry.userData.heritageFinished) return;
  geometry.userData.heritageFinished = true;
  const n = p.count, keys = new Map(), membership = new Int32Array(n);
  const ox = [], oy = [], oz = [], members = [];
  for (let i = 0; i < n; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), key = `${Math.round(x * 1e6)},${Math.round(y * 1e6)},${Math.round(z * 1e6)}`;
    let id = keys.get(key); if (id === undefined) { id = ox.length; keys.set(key, id); ox.push(x); oy.push(y); oz.push(z); members.push([]); }
    members[id].push(i); membership[i] = id;
  }
  const G = ox.length, neighbors = Array.from({ length: G }, () => []), boundary = new Uint8Array(G), edges = new Map();
  const link = (a, b) => { if (a === b) return; const na = neighbors[a]; if (!na.includes(b)) na.push(b); const nb = neighbors[b]; if (!nb.includes(a)) nb.push(a); const key = a < b ? a * G + b : b * G + a; edges.set(key, (edges.get(key) ?? 0) + 1); };
  for (let i = 0; i < index.count; i += 3) { const a = membership[index.getX(i)], b = membership[index.getX(i + 1)], c = membership[index.getX(i + 2)]; link(a, b); link(b, c); link(c, a); }
  for (const [key, count] of edges) if (count !== 2) { const lo = Math.floor(key / G); boundary[lo] = 1; boundary[key - lo * G] = 1; }
  const w = new Float64Array(G);
  for (let i = 0; i < G; i++) { if (boundary[i] || neighbors[i].length < 3) continue; const x = ox[i], y = oy[i], z = oz[i];
    w[i] = kind === 'horse' ? (y > -.24 && y < .29 && z > -.31 && z < .26 ? 1 : 0) : (y > -.37 && y < .13 && Math.abs(x) < .125 ? .7 : 0); }
  let px = Float64Array.from(ox), py = Float64Array.from(oy), pz = Float64Array.from(oz); const maxLen = kind === 'horse' ? .0012 : .0009;
  for (const factor of [.16, -.08]) {
    const nx = new Float64Array(G), ny = new Float64Array(G), nz = new Float64Array(G);
    for (let i = 0; i < G; i++) {
      if (!w[i]) { nx[i] = px[i]; ny[i] = py[i]; nz[i] = pz[i]; continue; }
      const nb = neighbors[i]; let ax = 0, ay = 0, az = 0; for (const id of nb) { ax += px[id]; ay += py[id]; az += pz[id]; }
      const inv = 1 / nb.length; ax *= inv; ay *= inv; az *= inv;
      const alpha = factor * w[i]; let dx = px[i], dy = py[i], dz = pz[i]; dx += (ax - dx) * alpha; dy += (ay - dy) * alpha; dz += (az - dz) * alpha;
      dx -= ox[i]; dy -= oy[i]; dz -= oz[i];
      const len = Math.sqrt(dx * dx + dy * dy + dz * dz), invLen = 1 / (len || 1), clamped = Math.max(0, Math.min(maxLen, len));
      dx *= invLen; dy *= invLen; dz *= invLen; dx *= clamped; dy *= clamped; dz *= clamped;
      nx[i] = ox[i] + dx; ny[i] = oy[i] + dy; nz[i] = oz[i] + dz;
    }
    px = nx; py = ny; pz = nz;
  }
  for (let g = 0; g < G; g++) for (const id of members[g]) p.setXYZ(id, px[g], py[g], pz[g]); p.needsUpdate = true;
  geometry.computeVertexNormals();
  const normals = geometry.getAttribute('normal'), on = new Float64Array(n * 3);
  for (let i = 0; i < n; i++) { on[i * 3] = normals.getX(i); on[i * 3 + 1] = normals.getY(i); on[i * 3 + 2] = normals.getZ(i); }
  for (let g = 0; g < G; g++) { const ids = members[g];
    for (const id of ids) { const x = on[id * 3], y = on[id * 3 + 1], z = on[id * 3 + 2]; let rx = 0, ry = 0, rz = 0;
      for (const o of ids) { const qx = on[o * 3], qy = on[o * 3 + 1], qz = on[o * 3 + 2]; if (x * qx + y * qy + z * qz > .48) { rx += qx; ry += qy; rz += qz; } }
      if (rx * rx + ry * ry + rz * rz > 1e-8) { const inv = 1 / (Math.sqrt(rx * rx + ry * ry + rz * rz) || 1); rx *= inv; ry *= inv; rz *= inv; normals.setXYZ(id, rx, ry, rz); } } }
  normals.needsUpdate = true; geometry.computeBoundingBox(); geometry.computeBoundingSphere();
}
