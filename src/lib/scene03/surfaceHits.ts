import * as THREE from 'three';

/** Where a ray from `origin` along `direction` first meets the horse surface (or null). The halter straps and the fitted eyes are built from ~1,400 such samples. */
export type SurfaceHit = (origin: THREE.Vector3, direction: THREE.Vector3, near: number, far: number) => THREE.Vector3 | null;

/** Placement of the horse GLB in the heritage scene. Shared by the runtime (Scene03HorseCanvas) and the offline derivation (scripts/derive-horse-surface.mjs). */
export const HORSE_PLACEMENT = { scale: 2, position: [0.78, 0.84, -0.05] as const, rotationY: Math.PI } as const;

/** Live ray casts against the mesh (brute force over every triangle: ~0.6 s on desktop, ~2.7 s at 4× CPU for the full set — ARS-003). */
export function liveSurfaceHit(target: THREE.Object3D): SurfaceHit {
  const ray = new THREE.Raycaster();
  return (origin, direction, near, far) => { ray.set(origin, direction); ray.near = near; ray.far = far; return ray.intersectObject(target, true)[0]?.point ?? null; };
}

/** Offline-derived samples (public/models/scene03/derived/horse-surface-hits.v1.json), produced from the exported horse.glb by scripts/derive-horse-surface.mjs. */
export type BakedSurfaceHits = {
  version: 1; generator: string; source: { file: string; sha256: string; vertices: number; indices: number };
  placement: typeof HORSE_PLACEMENT; count: number;
  /** base64 Float32Array, 6 per call: origin xyz, direction xyz (used to check that the caller still asks the same questions) */ inputs: string;
  /** base64 Float64Array, 3 per call: hit xyz, NaN when the ray missed */ hits: string;
};
export type SurfaceStats = { mode: 'live' | 'baked' | 'mixed'; calls: number; fallbacks: number; maxDelta: number; checked: number };

const b64 = (s: string) => { const bin = atob(s); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u.buffer; };

/** Replays the derived samples in call order. Any call that does not match the recorded ray (code or asset changed) falls back to a live cast, so the result is never wrong, only slower.
 *  With `verify`, every replayed sample is also cast live and the largest difference is reported (QA: ?surfacecheck=1). */
export function bakedSurfaceHit(data: BakedSurfaceHits, live: SurfaceHit, stats: SurfaceStats, verify = false): SurfaceHit {
  const inputs = new Float32Array(b64(data.inputs)), hits = new Float64Array(b64(data.hits)); let i = 0;
  const same = (k: number, o: THREE.Vector3, d: THREE.Vector3) => Math.abs(inputs[k] - o.x) < 1e-5 && Math.abs(inputs[k + 1] - o.y) < 1e-5 && Math.abs(inputs[k + 2] - o.z) < 1e-5 && Math.abs(inputs[k + 3] - d.x) < 1e-5 && Math.abs(inputs[k + 4] - d.y) < 1e-5 && Math.abs(inputs[k + 5] - d.z) < 1e-5;
  return (origin, direction, near, far) => {
    stats.calls++;
    if (i < data.count && same(i * 6, origin, direction)) {
      const k = i * 3; i++; const x = hits[k]; const out = Number.isNaN(x) ? null : new THREE.Vector3(x, hits[k + 1], hits[k + 2]);
      if (verify) { const l = live(origin, direction, near, far); stats.checked++; stats.maxDelta = Math.max(stats.maxDelta, !l !== !out ? Infinity : l && out ? l.distanceTo(out) : 0); }
      return out;
    }
    stats.fallbacks++; stats.mode = 'mixed'; return live(origin, direction, near, far);
  };
}
