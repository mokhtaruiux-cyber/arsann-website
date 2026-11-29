import * as THREE from 'three';
import { liveSurfaceHit, type SurfaceHit } from '../../lib/scene03/surfaceHits';

/** Runtime-only cleanup of the imported static meshes. Never overwrite the source GLBs.
 *  ARS-031: flat typed arrays instead of per-vertex Vector3s, string edge keys and Sets. The arithmetic and its order are unchanged
 *  (the result is bit-identical to the previous implementation for horse.glb and man.glb), at about half the main-thread time. */
export function finishOrganicGeometry(geometry: THREE.BufferGeometry, kind: 'horse' | 'man') {
  const p = geometry.getAttribute('position'), index = geometry.getIndex();
  if (!index || !p || geometry.userData.heritageFinished) return;
  geometry.userData.heritageFinished = true;
  // Weld by position rounded to 1e-6 (first occurrence defines the group order).
  const n = p.count, keys = new Map<string, number>(), membership = new Int32Array(n);
  const ox: number[] = [], oy: number[] = [], oz: number[] = [], members: number[][] = [];
  for (let i = 0; i < n; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), key = `${Math.round(x * 1e6)},${Math.round(y * 1e6)},${Math.round(z * 1e6)}`;
    let id = keys.get(key); if (id === undefined) { id = ox.length; keys.set(key, id); ox.push(x); oy.push(y); oz.push(z); members.push([]); }
    members[id].push(i); membership[i] = id;
  }
  // Neighbours keep their first-insertion order: the averages below add them in that order.
  const G = ox.length, neighbors: number[][] = Array.from({ length: G }, () => []), boundary = new Uint8Array(G), edges = new Map<number, number>();
  const link = (a: number, b: number) => { if (a === b) return; const na = neighbors[a]; if (!na.includes(b)) na.push(b); const nb = neighbors[b]; if (!nb.includes(a)) nb.push(a); const key = a < b ? a * G + b : b * G + a; edges.set(key, (edges.get(key) ?? 0) + 1); };
  for (let i = 0; i < index.count; i += 3) { const a = membership[index.getX(i)], b = membership[index.getX(i + 1)], c = membership[index.getX(i + 2)]; link(a, b); link(b, c); link(c, a); }
  for (const [key, count] of edges) if (count !== 2) { const lo = Math.floor(key / G); boundary[lo] = 1; boundary[key - lo * G] = 1; }
  // Protect the eye, muzzle, ears, hooves, mane/tail, human face, fingers, and open boundaries.
  const w = new Float64Array(G);
  for (let i = 0; i < G; i++) { if (boundary[i] || neighbors[i].length < 3) continue; const x = ox[i], y = oy[i], z = oz[i];
    w[i] = kind === 'horse' ? (y > -.24 && y < .29 && z > -.31 && z < .26 ? 1 : 0) : (y > -.37 && y < .13 && Math.abs(x) < .125 ? .7 : 0); }
  // Two gentle opposite passes limit shrinkage. Welded positions are used only for the calculation; UV vertices remain separate.
  // Same operations as Vector3 lerp / sub / clampLength / add, in float64.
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
  // Smooth UV seams without merging vertices or averaging opposing/sharp normals.
  const normals = geometry.getAttribute('normal'), on = new Float64Array(n * 3);
  for (let i = 0; i < n; i++) { on[i * 3] = normals.getX(i); on[i * 3 + 1] = normals.getY(i); on[i * 3 + 2] = normals.getZ(i); }
  for (let g = 0; g < G; g++) { const ids = members[g];
    for (const id of ids) { const x = on[id * 3], y = on[id * 3 + 1], z = on[id * 3 + 2]; let rx = 0, ry = 0, rz = 0;
      for (const o of ids) { const qx = on[o * 3], qy = on[o * 3 + 1], qz = on[o * 3 + 2]; if (x * qx + y * qy + z * qz > .48) { rx += qx; ry += qy; rz += qz; } }
      if (rx * rx + ry * ry + rz * rz > 1e-8) { const inv = 1 / (Math.sqrt(rx * rx + ry * ry + rz * rz) || 1); rx *= inv; ry *= inv; rz *= inv; normals.setXYZ(id, rx, ry, rz); } } }
  normals.needsUpdate = true; geometry.computeBoundingBox(); geometry.computeBoundingSphere();
}

/** ARS-036: PMREMGenerator links its three programs (equirect → cube, GGX convolution, integration) synchronously on first use: a 20–46 ms blocking
 *  stall on desktop while the Earth renders. A dry run with drawing disabled collects those exact materials; compileAsync then links them in the
 *  background (KHR_parallel_shader_compile) with a half-float render target bound, as in the real passes. The real generator afterwards finds the
 *  programs in three's cache (same shader source and parameters) and does not block. Call the returned function after the real environment exists. */
export async function prewarmEnvironmentPrograms(renderer: THREE.WebGLRenderer): Promise<() => void> {
  const dry = new THREE.PMREMGenerator(renderer); const materials = new Map<THREE.Material, THREE.BufferGeometry>(); let camera: THREE.Camera | null = null;
  const canvas = document.createElement('canvas'); canvas.width = 512; canvas.height = 256;   // same size as the real source: same passes
  const source = new THREE.CanvasTexture(canvas); source.colorSpace = THREE.SRGBColorSpace; source.mapping = THREE.EquirectangularReflectionMapping;
  const render = renderer.render; let target: THREE.WebGLRenderTarget | null = null;
  renderer.render = ((scene: THREE.Object3D, cam: THREE.Camera) => { const m = scene as THREE.Mesh; if (m.isMesh && !Array.isArray(m.material) && !materials.has(m.material)) materials.set(m.material, m.geometry); camera ??= cam; }) as typeof renderer.render;
  try { target = dry.fromEquirectangular(source); } finally { renderer.render = render; }
  const cleanup = () => { target?.dispose(); dry.dispose(); source.dispose(); };
  if (!camera || !materials.size) return cleanup;
  const scene = new THREE.Scene(); for (const [m, g] of materials) scene.add(new THREE.Mesh(g, m));
  const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType }); const prev = renderer.getRenderTarget(); renderer.setRenderTarget(rt);
  const p = renderer.compileAsync(scene, camera); renderer.setRenderTarget(prev);
  try { await p; } catch { /* optimisation only */ } rt.dispose();
  return cleanup;
}

/** Warm sand and blue-sky reflection, assigned only to the animals, cloth, metal and leather. */
export function makeCharacterEnvironment(renderer: THREE.WebGLRenderer) {
  const canvas = document.createElement('canvas'); canvas.width = 512; canvas.height = 256; const ctx = canvas.getContext('2d')!;
  const gradient = ctx.createLinearGradient(0,0,0,256); gradient.addColorStop(0,'#77a9dd'); gradient.addColorStop(.46,'#c1d3e3'); gradient.addColorStop(.52,'#e1c5a2'); gradient.addColorStop(1,'#82624a'); ctx.fillStyle = gradient; ctx.fillRect(0,0,512,256);
  const sun = ctx.createRadialGradient(172,65,1,172,65,35); sun.addColorStop(0,'#ffffff'); sun.addColorStop(.12,'#fff4d9'); sun.addColorStop(1,'#ffffff00'); ctx.fillStyle = sun; ctx.fillRect(132,25,80,80);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace; texture.mapping = THREE.EquirectangularReflectionMapping;
  const generator = new THREE.PMREMGenerator(renderer); const target = generator.fromEquirectangular(texture); generator.dispose(); texture.dispose(); return target;
}

function irisMap() {
  const c = document.createElement('canvas'); c.width = c.height = 256; const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#160f0d'; ctx.fillRect(0,0,256,256);
  ctx.save(); ctx.translate(128,128); ctx.scale(1,.82);
  const iris = ctx.createRadialGradient(0,0,9,0,0,115); iris.addColorStop(0,'#090604'); iris.addColorStop(.30,'#1c1009'); iris.addColorStop(.64,'#563015'); iris.addColorStop(.84,'#2b160d'); iris.addColorStop(1,'#080504'); ctx.fillStyle=iris; ctx.beginPath(); ctx.arc(0,0,115,0,Math.PI*2); ctx.fill();
  let seed=7239; const rand=()=>{seed=(seed*16807)%2147483647;return seed/2147483647;};
  for(let i=0;i<320;i++){const a=rand()*Math.PI*2, r=51+rand()*33, l=13+rand()*25;ctx.strokeStyle=rand()>.5?'rgba(179,108,48,.18)':'rgba(15,8,5,.25)';ctx.lineWidth=.7+rand()*1.1;ctx.beginPath();ctx.moveTo(Math.cos(a)*r,Math.sin(a)*r);ctx.lineTo(Math.cos(a+.025)*(r+l),Math.sin(a+.025)*(r+l));ctx.stroke();}
  ctx.fillStyle='#050403'; ctx.beginPath();ctx.ellipse(0,0,85,45,0,0,Math.PI*2);ctx.fill();ctx.restore();
  // Small soft sky reflection in addition to the physical corneal reflections.
  const highlight=ctx.createRadialGradient(93,88,1,93,88,14);highlight.addColorStop(0,'rgba(224,240,255,.84)');highlight.addColorStop(.23,'rgba(181,212,238,.48)');highlight.addColorStop(1,'rgba(180,205,230,0)');ctx.fillStyle=highlight;ctx.fillRect(77,72,32,32);
  const texture=new THREE.CanvasTexture(c);texture.colorSpace=THREE.SRGBColorSpace;return texture;
}

/** Fit both glossy eyes to the actual local head surfaces. No baked-light texture edits. */
export function makeHorseEyes(horse: THREE.Object3D, environment: THREE.Texture, hitAt: SurfaceHit = liveSurfaceHit(horse)) {
  horse.updateWorldMatrix(true,true); const group=new THREE.Group();group.name='Fitted corneal eyes and eyelid rims';
  const map=irisMap(); const eyeMat=new THREE.MeshPhysicalMaterial({map,roughness:.24,metalness:0,clearcoat:.35,clearcoatRoughness:.18,envMap:environment,envMapIntensity:.28,emissive:0xffffff,emissiveMap:map,emissiveIntensity:.16,side:THREE.DoubleSide});
  const rimMat=new THREE.MeshStandardMaterial({color:0x362018,roughness:.67,envMap:environment,envMapIntensity:.45});
  const slices=48, rings=10;
  for(const side of [-1,1]){
    const centerY=1.435, centerZ=-.931;
    const sample=(angle:number,radius:number,bulge:number)=>{
      const z=centerZ+.025*radius*Math.cos(angle), y=centerY+.0145*radius*Math.sin(angle)+.0045*radius*Math.cos(angle);
      const hit=hitAt(new THREE.Vector3(.78+side*.25,y,z),new THREE.Vector3(-side,0,0),0,Infinity);
      return new THREE.Vector3((hit?.x??(.78+side*.09))+side*bulge,y,z);
    };
    const pos:number[]=[],uv:number[]=[],idx:number[]=[];
    for(let r=0;r<=rings;r++)for(let i=0;i<=slices;i++){const a=i/slices*Math.PI*2, rr=r/rings,p=sample(a,rr,.0015+.0055*(1-rr*rr));pos.push(p.x,p.y,p.z);uv.push(.5+.5*rr*Math.cos(a),.5+.5*rr*Math.sin(a));}
    for(let r=0;r<rings;r++)for(let i=0;i<slices;i++){const a=r*(slices+1)+i,b=a+slices+1;idx.push(a,a+1,b,b,a+1,b+1);}
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();
    const eye=new THREE.Mesh(g,eyeMat);eye.name=side<0?'Left cornea':'Right cornea';group.add(eye);
    const points=Array.from({length:slices},(_,i)=>sample(i/slices*Math.PI*2,1.06,.0018));const lid=new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points,true),slices,.0018,8,true),rimMat);group.add(lid);
  }
  return {group,map};
}
