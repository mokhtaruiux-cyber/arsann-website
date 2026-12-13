/** Values read (not exported or modified) from the approved Blender edit scene01_origin_v4_work.blend:
 *  camera path, Arabia cloud clearing, final white-out and the fly-through cloud sprites. Index = story progress x 100. */
import * as THREE from 'three';
import { asset } from '@/lib/asset';

export type EarthV4 = {
  cam: number[][];     // [x, y, z, qx, qy, qz, qw] world pose
  clear: number[];     // how far the satellite clouds are cleared over Arabia
  white: number[];     // final white-out
  puffs: number[][];   // [x, y, z, size (negative = mirrored), tile, appearsAt, fullAt, opacity]
};
/** Owner 2026-12-13: no clouds while the planet is still seen from space; they start as we enter it. In the approved file the fly-through
 *  puffs appear at 86-94 % of the scene, with the globe's edge and black space still in frame; that window is moved to CLOUDS_IN .. 99 %. */
export const CLOUDS_IN = 94;
const lateClouds = (v4: EarthV4): EarthV4 => { const k = (99 - CLOUDS_IN) / 8, at = (v: number) => CLOUDS_IN + (v - 86) * k; return { ...v4, puffs: v4.puffs.map(p => [p[0], p[1], p[2], p[3], p[4], at(p[5]), at(p[6]), p[7]]) }; };
export const loadEarthV4 = (signal?: AbortSignal): Promise<EarthV4> => fetch(asset('/data/scene01_v4.json'), { signal }).then(r => { if (!r.ok) throw new Error(`scene01_v4 ${r.status}`); return r.json(); }).then(lateClouds);

/** Sample a 0..100 curve at story progress 0..1. */
export const at100 = (curve: number[], progress: number) => { const f = Math.min(1, Math.max(0, progress)) * 100, i = Math.min(99, Math.floor(f)); return curve[i] + (curve[i + 1] - curve[i]) * (f - i); };

const pos = new THREE.Vector3(), quat = new THREE.Quaternion(), q2 = new THREE.Quaternion(), mat = new THREE.Matrix4(), scale = new THREE.Vector3(1, 1, 1);
/** Put the GLB camera on the v4 path (after the mixer has run: the clip still holds the older v3 dive). */
export function applyV4Camera(cam: THREE.PerspectiveCamera, v4: EarthV4, progress: number) {
  const f = Math.min(1, Math.max(0, progress)) * 100, i = Math.min(99, Math.floor(f)), t = f - i, a = v4.cam[i], b = v4.cam[i + 1];
  pos.set(a[0], a[1], a[2]).lerp(scale.set(b[0], b[1], b[2]), t); scale.set(1, 1, 1);
  quat.set(a[3], a[4], a[5], a[6]).slerp(q2.set(b[3], b[4], b[5], b[6]), t);
  mat.compose(pos, quat, scale);
  if (cam.parent) { cam.parent.updateWorldMatrix(true, false); mat.premultiply(cam.parent.matrixWorld.clone().invert()); }
  mat.decompose(cam.position, cam.quaternion, cam.scale); cam.updateMatrixWorld(true);
}
