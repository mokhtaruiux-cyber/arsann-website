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
const DEFAULTS = {
  earthExposure: 1, earthToneMapping: true, earthArcs: true, earthCloudCover: true,
  desertExposure: 1, desertFog: true, desertShadows: true,
  /** ARS-199 (Studio v1): the car world's look. Exposure is a factor on the scene's own (day, night, dusk); night and dusk -1 follow the
   *  film (Scene 12's night, Scene 16's dusk), 0..1 hold that mix at every frame. Production never changes these. */
  carExposure: 1, carFog: true, carNight: -1, carDusk: -1,
};
export const overrides = { ...DEFAULTS, version: 0 };   // version: bumped on every change so scenes can re-render on demand
export type Overrides = typeof overrides;
export function setOverride<K extends Exclude<keyof Overrides, 'version'>>(k: K, v: Overrides[K]) { overrides[k] = v; overrides.version++; }
/** ARS-199: ask the scenes to draw again without changing a value (Studio's library controls change shader uniforms) */
export function touchOverrides() { overrides.version++; }
export function resetOverrides() { Object.assign(overrides, DEFAULTS); overrides.version++; }

if (typeof window !== 'undefined') (window as unknown as { __registry?: typeof registry }).__registry = registry;
