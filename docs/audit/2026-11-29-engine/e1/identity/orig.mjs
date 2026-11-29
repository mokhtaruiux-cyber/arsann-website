import * as THREE from 'three';
export function finishOrig(geometry, kind) {
  const p = geometry.getAttribute('position'), index = geometry.getIndex();
  if (!index || !p || geometry.userData.heritageFinished) return;
  geometry.userData.heritageFinished = true;
  const groups = [];
  const keys = new Map(), membership = new Int32Array(p.count);
  for (let i = 0; i < p.count; i++) {
    const xyz = new THREE.Vector3().fromBufferAttribute(p, i), key = xyz.toArray().map(v => Math.round(v * 1e6)).join(',');
    let id = keys.get(key); if (id === undefined) { id = groups.length; keys.set(key, id); groups.push({ ids: [], original: xyz, neighbors: new Set(), boundary: false }); }
    groups[id].ids.push(i); membership[i] = id;
  }
  const edges = new Map();
  for (let i = 0; i < index.count; i += 3) {
    const ids = [membership[index.getX(i)], membership[index.getX(i + 1)], membership[index.getX(i + 2)]];
    for (let j = 0; j < 3; j++) { const a = ids[j], b = ids[(j + 1) % 3]; if (a === b) continue; groups[a].neighbors.add(b); groups[b].neighbors.add(a); const lo = Math.min(a,b), hi = Math.max(a,b), key = `${lo}:${hi}`; const e = edges.get(key); if (e) e[2]++; else edges.set(key, [lo, hi, 1]); }
  }
  for (const [a,b,count] of edges.values()) if (count !== 2) { groups[a].boundary = true; groups[b].boundary = true; }
  const weights = groups.map(g => { const { x,y,z } = g.original; if (g.boundary || g.neighbors.size < 3) return 0;
    if (kind === 'horse') return y > -.24 && y < .29 && z > -.31 && z < .26 ? 1 : 0;
    return y > -.37 && y < .13 && Math.abs(x) < .125 ? .7 : 0;
  });
  let positions = groups.map(g => g.original.clone());
  for (const factor of [.16,-.08]) positions = positions.map((point, i) => {
    if (!weights[i]) return point.clone(); const average = new THREE.Vector3(); for (const id of groups[i].neighbors) average.add(positions[id]); average.divideScalar(groups[i].neighbors.size);
    const proposed = point.clone().lerp(average, factor * weights[i]), delta = proposed.sub(groups[i].original);
    return groups[i].original.clone().add(delta.clampLength(0, kind === 'horse' ? .0012 : .0009));
  });
  groups.forEach((g,i) => g.ids.forEach(id => p.setXYZ(id,positions[i].x,positions[i].y,positions[i].z))); p.needsUpdate = true;
  geometry.computeVertexNormals();
  const normals = geometry.getAttribute('normal'), originalNormals = Array.from({length:p.count},(_,i)=>new THREE.Vector3().fromBufferAttribute(normals,i));
  groups.forEach(g => g.ids.forEach(id => { const original = originalNormals[id], result = new THREE.Vector3(); for (const other of g.ids) if (original.dot(originalNormals[other]) > .48) result.add(originalNormals[other]); if (result.lengthSq() > 1e-8) { result.normalize(); normals.setXYZ(id,result.x,result.y,result.z); } }));
  normals.needsUpdate = true; geometry.computeBoundingBox(); geometry.computeBoundingSphere();
}
