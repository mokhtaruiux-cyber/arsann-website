import type * as THREE from 'three';
import { installGpuTracker } from '@/components/studio/gpuTracker';

/** Phase 0 diagnostics (master plan §30, ARS-119): feature-isolation switches and renderer adoption.
 *
 *  Compiled in only when NEXT_PUBLIC_PERF=1 (`PERF=1 scripts/preview-lan.sh`, `PERF=1 scripts/perf/build.sh`). In every other build
 *  PERF_BUILD is the constant false: every switch reads as "on", `adopt` returns at once, and the diagnostics panel is not bundled
 *  (marker for the production-bundle check: ARSANN_PERF_PHASE0). Switches never change production defaults; they only exist in the URL
 *  of a diagnostics build:
 *
 *    ?hud=1                         diagnostics panel + collector (?hud=0 or absent: switches only, nothing measured)
 *    ?perf=noshadows,res=0.5        comma list: `no<switch>` turns a feature off, `<name>=<value>` sets a number
 *
 *  Off switches: aa (canvas MSAA + Earth HDR MSAA), shadows, detail (all procedural car surfaces), detail.road, detail.building,
 *  detail.cloth, reflect (car mirror capture), env (environment lighting), fog, atmo (Earth atmosphere shell), clouds (Earth cloud layer
 *  and both cloud decks), steam, trails, post (Earth HDR composer: draw straight to the canvas), preload (no early desert mount or car
 *  download), adaptive (phone pixel-ratio governor).
 *  Numbers: res (multiplier on each renderer's own pixel ratio), dpr (absolute pixel ratio for every renderer), shadowsize (shadow map
 *  edge in px). Modes: inactive=skip (skip renders whose canvas is not visible), cull=all (frustum-cull every non-skinned mesh).
 *  Test only (ARS-120): noparallelext (hide KHR_parallel_shader_compile: link programs as a device without background compiling does).
 *  Test only (ARS-121): nofxclear (the FXAA pass of lib/engine/fxaa.ts without its clear: measures the tile reload on phone GPUs). */
export const PERF_BUILD = process.env.NEXT_PUBLIC_PERF === '1';

const off = new Set<string>(); const nums: Record<string, number> = {}; const modes: Record<string, string> = {}; let raw = ''; let hud = false;
if (PERF_BUILD && typeof window !== 'undefined') {
  const q = new URLSearchParams(window.location.search); raw = q.get('perf') ?? ''; hud = q.get('hud') === '1';
  for (const t of raw.split(',').map(s => s.trim()).filter(Boolean)) {
    const eq = t.indexOf('=');
    if (eq > 0) { const k = t.slice(0, eq), v = t.slice(eq + 1); const n = Number(v); if (Number.isFinite(n) && v !== '') nums[k] = n; else modes[k] = v; }
    else if (t.startsWith('no')) off.add(t.slice(2));
  }
  if (off.has('detail')) ['detail.road', 'detail.building', 'detail.cloth'].forEach(k => off.add(k));
  if ('res' in nums || 'dpr' in nums) off.add('adaptive');   // a fixed resolution experiment must not be moved by the phone governor
  if (hud) installGpuTracker();   // before any WebGL context exists, so allocation estimates are complete (same tracker as ARSANN Studio)
  // ARS-120: ?perf=noparallelext hides KHR_parallel_shader_compile from every WebGL context (before any exists): this Mac then links programs
  // the way the vivo V23e does (synchronously at first use), so Phase 1's one-program-per-task compiling can be compared on the Mac.
  if (off.has('parallelext')) {
    const KHR = 'KHR_parallel_shader_compile';
    for (const C of [WebGL2RenderingContext, WebGLRenderingContext]) {
      const proto = C.prototype as unknown as { getExtension(n: string): unknown; getSupportedExtensions(): string[] | null };
      const get = proto.getExtension, list = proto.getSupportedExtensions;
      proto.getExtension = function (this: unknown, name: string) { return name === KHR ? null : get.call(this, name); };
      proto.getSupportedExtensions = function (this: unknown) { return (list.call(this) ?? []).filter(n => n !== KHR); };
    }
  }
}

export const perf = {
  /** true when a feature is enabled (always true outside a diagnostics build) */
  on(k: string) { return !PERF_BUILD || !off.has(k); },
  off(k: string) { return PERF_BUILD && off.has(k); },
  num(k: string): number | null { return PERF_BUILD && k in nums ? nums[k] : null; },
  mode(k: string): string | null { return PERF_BUILD ? modes[k] ?? null : null; },
  get hud() { return PERF_BUILD && hud; },
  /** the active switch string, for result files ('' = production defaults) */
  get config() { return PERF_BUILD ? raw : ''; },
};

/** R3F dpr range with the res / dpr experiments applied (Earth canvas: its HDR target follows R3F's dpr, so the switch must act here). */
export function perfDpr(range: [number, number]): [number, number] {
  if (!PERF_BUILD) return range;
  const d = perf.num('dpr'); if (d) return [d, d];
  const r = perf.num('res'); return r ? [range[0] * r, range[1] * r] : range;
}

export type Adopted = { id: string; renderer: THREE.WebGLRenderer; adoptedAt: number };
const adopted: Adopted[] = []; let hook: ((a: Adopted) => void) | null = null;
export const adoptedRenderers = () => adopted;
export function onAdopt(f: (a: Adopted) => void) { hook = f; adopted.forEach(f); }

/** Every renderer of the story calls this once, right after its own configuration and before it compiles anything. In a diagnostics build
 *  it applies the creation-time switches (resolution, shadows) and hands the renderer to the collector; elsewhere it does nothing.
 *  `pixelRatio` false: the renderer's resolution is controlled elsewhere (the Earth's R3F dpr, see perfDpr). */
export function adopt(renderer: THREE.WebGLRenderer, id: string, { pixelRatio = true }: { pixelRatio?: boolean } = {}) {
  if (!PERF_BUILD) return;
  const d = perf.num('dpr'), r = perf.num('res');
  if (pixelRatio && (d || r)) {
    const set = renderer.setPixelRatio.bind(renderer);
    renderer.setPixelRatio = (v: number) => set(d ?? v * (r as number));
    renderer.setPixelRatio(renderer.getPixelRatio());
  }
  if (perf.off('shadows')) { renderer.shadowMap.enabled = false; Object.defineProperty(renderer.shadowMap, 'enabled', { configurable: true, get: () => false, set: () => {} }); }
  if (SCENE_SWITCHES.some(k => off.has(k)) || nums.shadowsize || modes.cull === 'all' || modes.inactive === 'skip') {
    const render = renderer.render.bind(renderer); let n = 0;
    renderer.render = (scene, camera) => {
      if (modes.inactive === 'skip' && !canvasVisible(renderer.domElement)) return;
      const s = scene as THREE.Scene; if ((n++ % 30) === 0 && s.isScene) applySceneSwitches(s);   // late-loaded pieces are caught within 30 renders
      const fog = s.fog, env = s.environment;
      if (off.has('fog')) s.fog = null; if (off.has('env')) s.environment = null;
      try { render(scene, camera); } finally { s.fog = fog; s.environment = env; }
    };
  }
  const a = { id, renderer, adoptedAt: performance.now() }; adopted.push(a); hook?.(a);
}

const SCENE_SWITCHES = ['fog', 'env', 'atmo', 'clouds', 'steam', 'trails'];
/** Objects a switch can hide: by the name they have in the exported files, or by a `userData.perf` tag set where they are created. */
const NAME_TAGS: Record<string, string> = { CLOUDS: 'clouds', ATMOSPHERE: 'atmo' };
export const canvasVisible = (c: HTMLCanvasElement) => (c as HTMLCanvasElement & { checkVisibility?: (o: object) => boolean }).checkVisibility?.({ opacityProperty: true, visibilityProperty: true }) ?? true;
const hidden = new WeakSet<object>(), culled = new WeakSet<object>();
function applySceneSwitches(scene: THREE.Scene) {
  const size = nums.shadowsize;
  scene.traverse(o => {
    const tag = (o.userData?.perf as string | undefined) ?? NAME_TAGS[o.name];
    if (tag && off.has(tag) && !hidden.has(o)) { hidden.add(o); Object.defineProperty(o, 'visible', { configurable: true, get: () => false, set: () => {} }); }
    const m = o as THREE.Mesh & { isSkinnedMesh?: boolean };
    if (modes.cull === 'all' && m.isMesh && !m.isSkinnedMesh && !culled.has(o)) { culled.add(o); m.frustumCulled = true; }
    const l = o as THREE.DirectionalLight;
    if (size && l.isLight && l.castShadow && l.shadow && l.shadow.mapSize.x !== size) { l.shadow.mapSize.set(size, size); l.shadow.map?.dispose(); l.shadow.map = null; }
  });
}
