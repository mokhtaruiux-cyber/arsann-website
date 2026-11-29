import type * as THREE from 'three';

/** Live handles of the running scenes, for ARSANN Studio (development inspector) and diagnostics. Scenes register what they own; nothing here
 *  creates or renders anything. In production the registry is filled but never read (a few object references). */
export type SceneHandle = {
  id: string; label: string;
  renderer?: THREE.WebGLRenderer;
  camera?: () => THREE.Camera | null | undefined;
  /** Live numbers (draw calls, triangles, programs, textures, geometries, tier…). */
  info?: () => Record<string, unknown>;
};
const handles = new Map<string, SceneHandle>();
export const registry = {
  register(h: SceneHandle) { handles.set(h.id, h); return () => { if (handles.get(h.id) === h) handles.delete(h.id); }; },
  list() { return [...handles.values()]; },
  get(id: string) { return handles.get(id); },
};

/** Development overrides read by the scenes every frame. Defaults reproduce production exactly; only ARSANN Studio changes them. */
export const overrides = {
  earthExposure: 1, earthToneMapping: true, earthArcs: true, earthCloudCover: true,
  desertExposure: 1, desertFog: true, desertShadows: true,
  version: 0,   // bumped on every change so scenes can re-render on demand
};
export type Overrides = typeof overrides;
export function setOverride<K extends Exclude<keyof Overrides, 'version'>>(k: K, v: Overrides[K]) { overrides[k] = v; overrides.version++; }
export function resetOverrides() { Object.assign(overrides, { earthExposure: 1, earthToneMapping: true, earthArcs: true, earthCloudCover: true, desertExposure: 1, desertFog: true, desertShadows: true }); overrides.version++; }

if (typeof window !== 'undefined') (window as unknown as { __registry?: typeof registry }).__registry = registry;
