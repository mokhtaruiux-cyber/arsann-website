/** Sparse dry desert shrubs on the dune patch (owner 2026-12-05: "real desert plants to match Figma"; Figma 28:82 shows low, scattered
 *  dark tufts on the sand). Arfaj / rimth-like bushes: a low dome of thin grey-brown twigs with a few dusty grey-green leaves.
 *  Website-only: no Blender file is touched. Each bush is three crossed cards with a twig texture drawn once on a canvas,
 *  all bushes in one instanced draw. They sit on the exported dune surface and keep clear of the horse, the man and the rope. */
import * as THREE from 'three';

function rand(seed: number) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

/** One bush seen from the side, on a transparent canvas (bottom centre = root). */
function shrubTexture() {
  const W = 256, H = 192, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d')!; const r = rand(7);
  g.lineCap = 'round';
  const twig = (x: number, y: number, ang: number, len: number, w: number, depth: number) => {
    const x2 = x + Math.cos(ang) * len, y2 = y - Math.sin(ang) * len;
    const shade = 92 + r() * 38; g.strokeStyle = `rgb(${shade + 26},${shade + 12},${shade - 8})`; g.lineWidth = w;
    g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo((x + x2) / 2 + (r() - .5) * len * .25, (y + y2) / 2, x2, y2); g.stroke();
    if (depth <= 0 || len < 6) {
      for (let k = 0; k < 2; k++) { if (r() < 0.35) continue; const l = 118 + r() * 30; g.fillStyle = `rgba(${l - 10},${l},${l - 32},${0.8 + r() * .2})`; g.beginPath(); g.ellipse(x2 + (r() - .5) * 6, y2 + (r() - .5) * 4, 1.2 + r() * 1.5, 0.9 + r() * 1.0, r() * 3, 0, 6.3); g.fill(); }
      return;
    }
    const n = 2 + Math.floor(r() * 2);
    for (let k = 0; k < n; k++) twig(x2, y2, ang + (r() - .5) * 1.1, len * (0.62 + r() * .2), Math.max(.6, w * .68), depth - 1);
  };
  // a low dome: many stems fanning out from the root
  for (let k = 0; k < 15; k++) { const a = Math.PI * (0.1 + 0.8 * (k + r()) / 15); twig(W / 2 + (r() - .5) * 18, H - 2, a, 34 + r() * 26, 2.4, 4); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

/** Ground height lookup over a mesh: triangles binned on a grid, then a vertical ray per query. */
function heightField(mesh: THREE.Mesh, cell = 2) {
  mesh.updateWorldMatrix(true, false);
  const geo = mesh.geometry, pos = geo.getAttribute('position'), idx = geo.index, m = mesh.matrixWorld;
  const tri = idx ? idx.count / 3 : pos.count / 3, P: THREE.Vector3[] = [];
  for (let i = 0; i < pos.count; i++) P.push(new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(m));
  const bins = new Map<string, number[]>(); const key = (x: number, z: number) => `${Math.floor(x / cell)},${Math.floor(z / cell)}`;
  const at = (t: number, k: number) => idx ? idx.getX(t * 3 + k) : t * 3 + k;
  for (let t = 0; t < tri; t++) {
    const a = P[at(t, 0)], b = P[at(t, 1)], c = P[at(t, 2)];
    const x0 = Math.floor(Math.min(a.x, b.x, c.x) / cell), x1 = Math.floor(Math.max(a.x, b.x, c.x) / cell), z0 = Math.floor(Math.min(a.z, b.z, c.z) / cell), z1 = Math.floor(Math.max(a.z, b.z, c.z) / cell);
    for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) { const k = `${x},${z}`; let l = bins.get(k); if (!l) bins.set(k, l = []); l.push(t); }
  }
  const ray = new THREE.Ray(new THREE.Vector3(), new THREE.Vector3(0, -1, 0)), hit = new THREE.Vector3();
  return (x: number, z: number): number | null => {
    const l = bins.get(key(x, z)); if (!l) return null; ray.origin.set(x, 1e4, z);
    for (const t of l) if (ray.intersectTriangle(P[at(t, 0)], P[at(t, 1)], P[at(t, 2)], false, hit)) return hit.y;
    return null;
  };
}

/** Adds the bushes to `scene`. `avoid` = centre of the actors (they keep clear of it); returns per-frame visibility control. */
export function createDesertPlants(scene: THREE.Scene, ground: THREE.Mesh, avoid: THREE.Vector3, count = 260) {
  const height = heightField(ground);
  const box = new THREE.Box3().setFromObject(ground), r = rand(20261205);
  // three crossed cards, root at y = 0
  const card = new THREE.PlaneGeometry(1, 0.75); card.translate(0, 0.375, 0);
  const cards = [0, 1, 2].map(k => card.clone().rotateY(k * Math.PI / 3));
  const geo = new THREE.BufferGeometry();
  const merge = (name: string, size: number) => geo.setAttribute(name, new THREE.Float32BufferAttribute(cards.flatMap(c => Array.from(c.getAttribute(name).array as Float32Array)), size));
  merge('position', 3); merge('normal', 3); merge('uv', 2);
  geo.setIndex(cards.flatMap((c, k) => Array.from(c.index!.array).map(i => i + k * c.getAttribute('position').count)));
  // light from above for every card, so a bush is not lit like a flat sheet
  const n = geo.getAttribute('normal') as THREE.BufferAttribute; for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0);
  const map = shrubTexture();
  const mat = new THREE.MeshStandardMaterial({ map, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 1, metalness: 0 });
  const mesh = new THREE.InstancedMesh(geo, mat, count); mesh.name = 'desert shrubs';
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), col = new THREE.Color();
  let placed = 0;
  for (let tries = 0; placed < count && tries < count * 20; tries++) {
    const x = THREE.MathUtils.lerp(box.min.x + 3, box.max.x - 3, r()), z = THREE.MathUtils.lerp(box.min.z + 3, box.max.z - 3, r());
    const d = Math.hypot(x - avoid.x, z - avoid.z); if (d < 7.5) continue;
    if (r() > THREE.MathUtils.smoothstep(d, 7.5, 18) * 0.9 + 0.1) continue;   // thinner near the actors
    const y = height(x, z); if (y === null) continue;
    const big = r() < 0.12, w = big ? 1.3 + r() * 0.9 : 0.45 + r() * 0.7, h = w * (0.55 + r() * 0.3);
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), r() * Math.PI * 2); s.set(w, h, w); p.set(x, y - 0.04 * h, z);
    mesh.setMatrixAt(placed, m.compose(p, q, s));
    const v = 0.62 + r() * 0.22; mesh.setColorAt(placed, col.setRGB(v, v * (0.97 + r() * 0.05), v * 0.95)); placed++;
  }
  mesh.count = placed; mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.castShadow = false; mesh.receiveShadow = true; mesh.frustumCulled = false; scene.add(mesh);
  return {
    mesh,
    /** hidden from high above (sub-pixel there; the patch itself dissolves into the far dunes) */
    update(cameraHeight: number) { mesh.visible = cameraHeight < 160; },
    dispose() { geo.dispose(); card.dispose(); cards.forEach(c => c.dispose()); map.dispose(); mat.dispose(); mesh.dispose(); },
  };
}
