# Phase 0 — live rendering architecture (inventory)

ARS-119 · 2026-12-10 · branch `perf/2026-12-10-phase0`, based on `release/daily-scenes` 9474b5f (scenes 1–8 live).

This file describes the code as it is. It proposes nothing; the proposals are in the plan (master plan §30).

**Correction to my earlier messages:**
- The live site has **3** WebGL renderers, not 5.
- There are **2** renderer hand-offs, not 3.
- Every other scene boundary happens inside the car renderer.

## 1. The story (8 live scenes, one scroll)

| # | Scene id | Story span, desktop (P) | Renderer | Scene progress mapping |
|---|---|---|---|---|
| 1 | `earth` | 0.000 – 0.156 | Earth (R3F) | `EARTH_WARP` |
| 2 | `landing` | 0.156 – 0.198 | Desert | `DIVE_WARP` |
| 3 | `horse` | 0.198 – 0.309 | Desert | linear |
| 4 | `car` (drive, city overview, garage) | 0.309 – 0.555 | Car | `CAR_WARP`. The first 8 % is the cross-fade from the desert; then film frames 0–239 |
| 5 | `paid` | 0.555 – 0.666 | Car | linear, appended film frames |
| 6 | `hardware` | 0.666 – 0.778 | Car | linear |
| 7 | `ticketless` | 0.778 – 0.889 | Car | linear |
| 8 | `ev` | 0.889 – 1.000 | Car | linear |

- **Scroll length:** 3595 vh on desktop. Phones use the compact layout (×0.55, about 1977 vh).
- **Spans:** they come from `lengths()` in `src/lib/story/scenes.ts` and change whenever a scene is added.
- **Checkpoints:** the benchmark defines them in each scene's own progress (`src/lib/perf/bench.ts`), not as total story positions.

## 2. The three live renderers

| | Earth | Desert | Car city |
|---|---|---|---|
| Code | `ExperienceCanvas.tsx` + `EarthScene.tsx` (R3F, `frameloop="never"`, advanced by `SchedulerBridge`) | `Scene03BlenderCanvas.tsx` (raw three) | `src/lib/scene04/carScene.ts` via `Scene04CarLive.tsx` (raw three) |
| Scenes | 1 | 2, 3 | 4–8 |
| Canvas AA | off | on (MSAA) | on (MSAA) |
| Post | HDR half-float composer target, MSAA 2 (0 on low tier), cloud-deck pass, AgX | cloud-deck pass, ACES | AgX tone mapping, no post pass |
| Pixel ratio | min(dpr, 2); 1.5 on low tier | min(dpr, 1.5), `adaptiveDpr` on phones | phones 1.6 (higher than desktop!), desktop 1.5 |
| Shadows | — | PCFSoft asked for; three r187 maps it to PCF (console warning); 2048 phone / 3072 desktop | PCF 1024 |
| Heavy parts | atmosphere and cloud shaders (fragment cost) | horse, rider, dunes; 0.84 M triangles | about 1050 draw calls and 8.0 M triangles (shadow pass included) at the city overview; per-pixel 3D value-noise detail on road, building, cloth; half-float 512 cube mirror targets; steam points; light trails; instanced traffic |
| Draws while hidden | no (stops after the hand-off) | no; on phones its buffers drop to 1×1 after 30 hidden frames | **yes**: the ARS-095 GPU warm-up draws hidden frames before the car scene (and during the horse scene) |
| Context kept after hand-off | yes (full-size canvas buffer stays allocated) | phones: released (1×1); desktop: kept | — |

All three canvases stack in one document. They are separate WebGL contexts and do not share GPU resources. A fourth, short-lived context is created at boot by the `hasWebGL()` probe; it is lost at once and shows as "1 lost" in the panel.

## 3. Hand-offs

1. **Earth → desert** (story P ≈ 0.156)
   - Clouds cover the screen.
   - The desert canvas (`.s02-canvas`) fades in.
   - The Earth stops drawing.
   - Readiness gate `dive` (scroll held at most 15 s while the desert loads).
2. **Desert → car** (P ≈ 0.309 – 0.329)
   - The car canvas cross-fades in over the first 8 % of Scene 04 (`HANDOFF = .08`).
   - At full cover, `html[data-car-cover]` hides the desert and Earth canvases.
   - Readiness gate `car`.
   - The ARS-111/116 still image covers the warm-up for at most 1.5 s.

Scene boundaries 4→5→6→7→8 do not change renderer: the car film plays on with appended frames.

## 4. Engine pieces kept as they are

- **Scheduler** (`src/lib/engine/scheduler.ts`):
  - gsap ticker;
  - phases: input → progress → scene → render → post;
  - render accounting and a freezable ambient clock;
  - `window.__engine`.
- **Readiness gates and preloading**
  - Readiness gates: `src/lib/engine/readiness.ts`.
  - Preloading (`Scene04CarLive`) honours ARS-103: nothing of the car loads while the Earth is on screen.
  - Car files are stored in Cache Storage `arsann-scenes`. That needs a secure context, so it is not available on the http LAN preview.
- **Assets:** compressed textures (KTX2 / Basis); shader pre-compile and warm-up (ARS-095).
- **Studio and golden frames:** ARSANN Studio (`NEXT_PUBLIC_STUDIO=1`), the golden-frame harness, and `REFERENCE_FRAMES`.

## 5. Legacy and development renderers (not on the live page)

| Renderer | Where | Reached by |
|---|---|---|
| `Scene03HorseCanvas` | old horse scene | only `?scene03=old` |
| `Scene02Dive` | old dive | tools pages only |
| `scene01/Stage.tsx`, `ReconScene` | Scene 01 tools | `(tools)` routes: scene01-compare, -recon, -scroll-test, -test, -visual-review |

None of these is created on the production page. They stay untouched; removing them is not Phase 0 work.

## 6. Phase 0 instrumentation added (inert in production)

- **Build gate:** `NEXT_PUBLIC_PERF=1` (`PERF=1 scripts/perf/build.sh`). In a normal build every switch is a no-op and the panel code is not bundled.
- **Panel:** `?hud=1` loads it (`src/components/perf/PerfMount.tsx` → `src/lib/perf/hud.ts`).
- **`flags.ts`:**
  - parses `?perf=` switches;
  - `adopt()` hooks each renderer (pixel ratio, shadows, scene-level hiding, hidden-canvas skip, culling).
- **`collector.ts`:**
  - one row per scheduler frame;
  - per-renderer CPU submit time, GPU timer query (where available), calls and triangles, and hidden renders;
  - long animation frames;
  - memory every second;
  - load marks;
  - cold/warm evidence.
- **`bench.ts`:** checkpoints, scroll passes (normal, fast, reverse), 5-minute soak, and the isolation matrix (one page load per configuration).
- **`gpuTracker.ts`** (Studio's): now also times blocking `getProgramParameter` / `getShaderParameter` waits (additive).
- **Upload:** `scripts/perf/serve.mjs` takes `POST /__perf` only when `PERF_UPLOAD_DIR` is set (JSON only, 20 MB cap, generated file names).

| Switch (`?perf=`) | Effect | Wired in |
|---|---|---|
| `res=0.5`, `dpr=1` | internal resolution scale / fixed pixel ratio (turns adaptiveDpr off) | all three |
| `noaa` | canvas MSAA off (desert, car) + composer MSAA 0 (Earth) | all three |
| `nopost` | Earth draws straight to the screen, no HDR composer | Earth |
| `noshadows`, `shadowsize=N` | shadow maps off / size | desert, car |
| `nodetail`, `nodetail.road`, `.building`, `.cloth` | per-pixel noise detail off by category | car |
| `noreflect` | cube mirror captures off | car |
| `noenv`, `nofog` | scene environment map / fog off | all |
| `noclouds`, `noatmo`, `nosteam`, `notrails` | object groups hidden | Earth clouds deck, desert deck, car steam and trails |
| `inactive=skip` | skip renders of a canvas that is not visible (this also stops the warm-up) | all |
| `cull=all` | frustum culling forced on every non-skinned mesh | all |
| `noadaptive` | adaptiveDpr off | desert |
| `nopreload` | no background prefetch of the next scene | Scene 01, car |

## 7. First readings (Mac, M2 Pro, Chrome + Metal, 60 Hz; diagnostics build; smoke run)

These are smoke numbers, used to check the tools. The full desktop runs are in `RESULTS_DESKTOP.md`. The "phone" column is Chrome on the Mac with a 393×851 @2.75 viewport. It is **not** a phone.

| Checkpoint | Renderer | Buffer | Draw calls | Triangles | GPU ms (measured) |
|---|---|---|---|---|---|
| earth-cities, desktop | Earth | 3024×1964 | 63 | 0.08 M | 9.7 |
| earth-cities, phone viewport | Earth | 589×1276 | 63 | 0.08 M | 0.9 |
| horse-close, desktop | Desert | 2268×1473 | 98 | 0.84 M | 8.0 |
| horse-close, phone viewport | Desert | 589×1276 | 98 | 0.84 M | 4.7 |
| car-overview, desktop | Car | 2268×1473 | 1054 | 7.99 M | 10.3 |
| car-overview, phone viewport | Car | 628×1361 | 843 | 7.62 M | 8.7 |

**Reading:**
- The Earth's GPU time follows its pixel count, which is what fragment-bound work does.
- The car's GPU time barely moves when pixels drop by 74 %. On the M2 Pro the car scene is not pixel-bound: its cost is in vertices, draw calls and the shadow pass.
- These readings come from an Apple GPU. The vivo's Mali-G57 MC2 has a different balance, and its GPU time cannot be measured (§8 of the phone steps). The matrix on the phone decides.

## 8. Findings from the inventory

1. **`REFERENCE_FRAMES` is stale** (`src/lib/engine/referenceFrames.ts`).
   - Its total-story P values date from when only 4 scenes were live. Example: `car-garage` P 0.97 is now in the EV scene.
   - The golden-frame harness and Studio's reference list therefore capture different shots than their names say.
   - Phase 0 does not change it. Approved golden images are not replaced.
   - The new checkpoints are scene-local. Fix proposed for Phase 1: derive the reference P from scene-local values, as `bench.ts` does.
2. **The car warm-up draws hidden frames during the horse scene.**
   - Emulated phone: 114 of 150 frames at the horse close-up. On a phone that GPU work adds to the horse scene's own.
   - This is deliberate (ARS-095), but its cost on the vivo is unknown until measured: the matrix has `inactive=skip`, and the panel shows hidden draws in red.
3. **The Earth canvas keeps a full-size buffer for the whole story** (3024×1964 on the Mac).
   - On desktop the desert canvas does too. On phones the desert drops to 1×1 when hidden; the Earth does not.
   - The GPU memory estimate is 1.30 GB on desktop and 0.44 GB in the phone viewport (allocation estimate, not a driver figure).
4. **The car uses a higher pixel ratio on phones (1.6) than on desktop (1.5).**
5. **Shader programs:** 182 programs are linked across the story, with 537 ms of blocking status-query waits on the Mac. On a phone driver that wait is expected to be several times longer (to be measured).
6. **The desert asks for PCFSoft shadows; three r187 replaced them with PCF** (console warning).
   - What is on screen today is PCF.
   - Any change is a visual change and needs owner approval.
