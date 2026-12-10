# Device-adaptive rendering: game-style quality and frame rate on every device

2026-12-10. Proposal, nothing built. Master plan §30 records it; it replaces §13.

**Update, same evening:** Phase 0 is measured. Results and the proposed revised phase order are in §10 and in `docs/audit/2026-12-10-phase0/PHASE0_REPORT.md`. The text of §1–§9 is unchanged.

**Brief (owner, 2026-12-10).** The scenes run well on the Mac but lag on a vivo V23e and other phones, which also fails accessibility. Design a solution the way games do it: choose frame rate and quality from the device's hardware, so every device runs smoothly without visibly losing quality or detail. Base it on current best practice for this stack, and start fresh instead of building on the earlier performance attempts in the repo.

---

## 1. Why the Mac is smooth and the vivo lags (the numbers)

| | MacBook (M2 Pro, 16-core GPU) | vivo V23e |
|---|---|---|
| Chip / GPU | Apple M2 Pro | MediaTek Helio G96, Arm Mali-G57 MC2 |
| GFXBench Manhattan 3.1 offscreen (average fps) | about 318 | about 24 |
| Relative GPU power | 13× to 31× (16-core to 19-core) | 1× |
| Screen | 1512 × 982 CSS px, 120 Hz | 1080 × 2400 AMOLED, 60 Hz, about 393 × 850 CSS px (DPR ≈ 2.75, to confirm) |

Sources: Notebookcheck GPU benchmark pages; GSMArena and UL Benchmarks spec pages for the V23e.

**What we ask the phone to draw today:**

- **Car city (scenes 4–11):**
  - pixel ratio 1.6 on phones, which is more than the desktop's 1.5 (`carScene.ts:62`);
  - 4× MSAA;
  - a real-time sun shadow map, redrawn every frame;
  - two to three layers of 3D value noise plus joint lines, computed per pixel, on every road, paver, kerb, wall and garage surface (`carScene.ts:118–260`);
  - half-float mirror cube targets;
  - transparent steam points up to 512 px across.
- **Desert (scenes 2–3):**
  - pixel ratio 1.5 and MSAA;
  - a 2048 soft (PCFSoft) shadow map, redrawn every frame for the horse and the man;
  - stacked full-screen transparent cloud layers.
- **Earth (scene 1):** a half-float HDR target plus a full-screen final pass.
- **Overall:** three separate WebGL renderers (Earth, desert, car city), each with its own GPU memory.

**Rough estimate (Phase 0 confirms it).**

1. The car scene scrolls at 53–58 fps on the Mac, so about 18–19 ms a frame.
2. The phone draws about a quarter of the Mac's pixels (0.86 MP against 3.3 MP), with 1/13 to 1/31 of the GPU power.
3. If the scene is limited by the GPU, the same work therefore takes about 60–150 ms a frame on the vivo, which is **6–16 fps**.

**What follows.** The gap is about 4–8× per pixel. Lowering the pixel ratio alone cannot close that without a visibly soft image, which explains why the earlier patches did not solve it. Games close a gap like this with three measures that work together, plus a safety net:

1. **Make each pixel cheaper without changing how it looks:** bake, compress and use level of detail (§4).
2. **Choose a quality preset and a fixed frame rate per device:** measure at start-up, then lock to 60 fps or 30 fps (§3).
3. **Dynamic resolution with a good upscaler:** keep every frame inside its time budget, invisibly (§3.4).
4. **Safety net:** a pre-rendered tier for devices below the floor (§5).

**Estimate after the work (Phase 0 confirms it).**

- Per-pixel cost falls about 3–4× (baked detail, dynamic-only shadows, compressed textures, overdraw caps).
- The 3D image renders at about 0.45 MP with sharpening.
- The car scene then takes about 10–23 ms on the vivo: a **locked 30 fps is safe, and 60 fps is reachable** on the better half of that range.

---

## 2. Principles: what "no quality loss" means here

1. **Text, labels and UI are HTML and stay at full sharpness on every tier.** Only the 3D image adapts. This is the site's big advantage over a game: the parts people read are never scaled.
2. **The order in which things give way**, cheapest-to-see first:
   1. invisible savings: baking, texture compression, level of detail, culling;
   2. 3D render resolution, hidden by a sharpening upscaler;
   3. 60 → a *locked* 30 fps on weak phones;
   4. ambient extras: particle density, far traffic, mirror detail.

   **Never touched:** hero geometry, camera paths, timing, copy, colours or the approved look.
3. **Even frame pacing beats a higher average.** A locked 30 fps feels smoother than 40–55 fps that jumps around (judder). Games choose the lock for this reason.
4. **The tier comes from the GPU, never from the network or the user agent.** The network only decides download sizes (what to fetch and when).
5. **One system owns quality.** Scenes no longer choose their own pixel ratio, shadows or anti-aliasing. These earlier attempts are removed when the new system lands:
   - `lib/engine/adaptiveDpr.ts`;
   - tier picking in `lib/recon/config.ts` and `lib/renderFlags.ts`;
   - the `small` / `coarse` / `isPhone` quality branches in `carScene.ts`, `Scene03BlenderCanvas.tsx` and `ExperienceCanvas.tsx`;
   - the fps-based fallback in `Scene01Experience.tsx`.
6. **Quality never changes where people can see it.** Preset changes wait for a cover the story already has: the cloud cover, the dive veil, garage darkness or a scene cut.

---

## 3. Architecture: the performance governor (`src/lib/perf/`)

```
 loader screen                                 every frame (scheduler)                 every ~10 s
 ─────────────                                 ───────────────────────                 ───────────
 DeviceProfile ──► choose Preset + target fps ──► frame pacing (60 / 30 lock) ──► sustained check
   GPU signals                                    dynamic resolution (DRS)           step preset ↓/↑
   benchmark (~0.7 s)                             fixed-size target + upscale         only under a cover
   cached per device
```

### 3.1 DeviceProfile: measured while the loader shows

The ARSANN loader already holds the screen for a moment. That time is used to profile the device.

- **Signals:**
  - unmasked GPU renderer string (`WEBGL_debug_renderer_info`; Safari reports only "Apple GPU");
  - `MAX_TEXTURE_SIZE`, `MAX_SAMPLES` and float render-target support;
  - `hardwareConcurrency` and `deviceMemory`;
  - screen size × DPR;
  - **display refresh rate**, measured from `requestAnimationFrame` intervals over 0.5 s (60 / 90 / 120 Hz).
- **Prior:** `@pmndrs/detect-gpu` (GPU tier from GFXBench data). Its benchmark data is **self-hosted**, so no third-party request is made. It gives a first guess, and the benchmark has the final say.
- **Micro-benchmark (about 0.7 s, offscreen):**
  - It draws a fixed workload that looks like our shaders (textured surface, noise, one shadow lookup, one transparent layer) at a fixed size.
  - It times completion with `fenceSync` / `clientWaitSync`. GPU timer queries are not available in Chrome for Android, so fences are the reliable method.
  - The result is a **GPU score in ms per megapixel**.
- **Cache:**
  - The profile is stored in `localStorage`, keyed by renderer and screen. Later visits skip the benchmark.
  - The profile is re-checked quietly in the background.
  - `?tier=` overrides it for testing.

### 3.2 Quality presets ("graphics settings")

One `QualityProfile` object is read by every scene. Typical devices are listed only as examples; the benchmark decides.

| | **Ultra** | **High** | **Medium** | **Low** | **Lite** |
|---|---|---|---|---|---|
| Typical devices | M-series Macs, desktop GPUs | iPhone 13+, recent flagships | mid Android (Adreno 6xx), iPhone 11/12, iPads | Mali-G52/G57 class (vivo V23e, Redmi Note 10/11, Galaxy A1x) | no WebGL2, below the Low floor, repeated context loss |
| Target frame rate | 60 (120 when there is headroom) | 60 | 60, else locked 30 | locked 30 (60 with headroom) | display rate |
| 3D render scale (3D px per CSS px, dynamic range) | 1.5–2.0 | 1.3–2.0 | 1.0–1.5 | 0.85–1.25 | — |
| Output canvas pixel ratio | up to 2 | 2 | 1.75 | 1.5 | — |
| Anti-aliasing | MSAA 2× | edge AA in the upscale pass (or MSAA if Phase 0 shows it is free on-tile) | edge AA | edge AA | baked |
| Car surface detail | live procedural (today's look) | baked detail textures | baked | baked | baked into frames |
| Dynamic shadows | today's maps | 1024, moving casters only | 1024, moving casters only, updated at 30 Hz | 512 or contact shadow under moving actors | baked |
| Steam, clouds, veils | full resolution | full | half-resolution pass | half-resolution pass, fewer particles | baked |
| Car mirrors | half-float 512 | RGBA8 256 | RGBA8 256 | one static capture | baked |
| Far city | full | full | LOD | LOD / impostors | baked |
| Textures | KTX2, full | KTX2, full | KTX2 | KTX2, top mip dropped where the screen cannot show it | — |

The Low column is the one that has to deliver the brief: with it, the vivo runs every scene at a locked 30 fps or better.

### 3.3 Frame pacing

- **Choosing the target:** 60 fps when the benchmark shows at least 1.3× headroom at the preset's middle render scale; otherwise a locked 30. Screens at 90 or 120 Hz target 60 and draw on every second or third vsync.
- **How the lock works:**
  - The scheduler's render phase draws on a fixed cadence (every second vsync at 30 on a 60 Hz screen).
  - A late frame does not shift the cadence; that shift is the 16/50 ms judder.
  - Scroll input, story progress and the HTML text still update on every vsync.
- **Ambient animation** (walk loop, steam, cloud drift) keeps using the scheduler's clamped clock, so it moves at the correct speed at either rate.

### 3.4 Dynamic resolution (DRS), without hitches

This is how consoles and mobile games hold a frame rate.

- **One fixed render target:**
  - Each renderer draws its 3D into **one offscreen target, allocated once at the preset's maximum size**.
  - Each frame uses a **viewport sub-rectangle** of it. Changing resolution therefore reallocates nothing, clears no canvas and causes no stall. Resizing the canvas or a render target during play is what causes hitches.
- **One final pass:**
  - It upscales to the canvas with an edge-aware upscale plus contrast-adaptive sharpening (FSR 1-style: AMD's open-source EASU + RCAS, one cheap full-screen pass).
  - It also does tone mapping, colour output and the Earth's sun glow, so the scenes need no extra pass.
  - The Earth already has such a final pass (`Composer`), and it absorbs this. The desert and car renderers gain it.
- **Controller:**
  - It uses frame time in 0.5 s windows, plus a non-blocking fence poll each frame. The poll shows real GPU headroom even when vsync caps the frame rate.
  - **Down quickly:** 8% when p90 exceeds 95% of the budget.
  - **Up slowly:** 4% after four windows under 75% of the budget.
  - Sizes snap to 8 px steps.
  - Limits come from the preset's render-scale range.
- **What is excluded:** one-off long frames from loading, shader compilation or garbage collection are not counted. They are a separate problem, solved by preparation (§12 of the master plan), not by lowering quality.

### 3.5 Sustained governor (heat and battery)

Phones lower their clock speeds after a few minutes of work.

- **Step down:** if DRS sits at its floor for three windows and frames are still over budget, the governor asks for the next lower preset. Possible steps, in order:
  1. shadow size;
  2. then particle resolution;
  3. then far-city level of detail.
- **When the step happens:** at the next cover or scene boundary. DRS carries the load until then.
- **Step up:** only after 30 s at the top of the range with headroom, under a cover, and at most once per scene.

### 3.6 HUD and measurement

- **`?hud=1`:**
  - It shows: device tier, GPU score, refresh rate, target fps, current render scale, frame p50/p95, draw calls, triangles and the active preset steps.
  - A "copy results" button puts a summary on the clipboard, so a phone run can be pasted into chat.
- **`?perf=` switches for Phase 0:**
  - `res50` (half resolution);
  - `noshadow`;
  - `nodetail` (procedural noise off);
  - `noaa`;
  - `nofx` (steam, clouds, trails off);
  - `unlit` (shading cost).
- **Optional anonymous beacon:** tier, scene and p95, with no identifiers. Owner decision (D5).

---

## 4. Cheaper pixels with the same look (bake, do not compute)

The film is fixed and every scene is a pure function of scroll position. Most per-frame work can therefore be computed once, ahead of time. Everything below uses **already exported assets and web-side scripts only**. Blender-side items are listed separately for the Blender team (master plan §9.0).

### 4.1 Car city (scenes 4–11): the biggest gain

| Item | Today | Change | Look |
|---|---|---|---|
| Surface detail | 2–3 octaves of 3D noise, `fwidth` and joint lines computed per pixel on most materials | A script runs the same GLSL offline into tiling detail maps (height/normal + tone, KTX2). The shader does 1–2 texture reads. | same (Ultra may keep the live version as the reference) |
| Shadows | full sun shadow map, every frame | Static shadows are already baked. Only moving actors (our car, traffic) cast into a small map, which is redrawn only when they move; contact shadow on Low. | same |
| Anti-aliasing | 4× MSAA on the canvas | Phase 0 measures it. On Mali, on-tile MSAA can be nearly free; if not, edge AA in the upscale pass. | same |
| Textures | WebP decoded to raw RGBA on the GPU | KTX2 (ETC1S colour, UASTC normals) through the existing `ktx2-encoder`. 4–8× less memory and bandwidth, which is the main limit on Mali. | near-identical |
| Draw calls / geometry | the whole stage is drawn and frustum-culled | Precomputed visibility per film segment: the camera path is fixed, so which meshes each frame range can see is computed offline. Static batches are merged (`BatchedMesh`). | same |
| Mirrors | two half-float 512 cube targets | RGBA8 256 (they cover a few hundred pixels) | same at that size |
| Steam, light trails | full-resolution transparent points up to 512 px | A point-size cap per preset; on Medium and Low, drawn into a half-resolution target and composited (the standard "low-res particles" technique) | soft by nature |

### 4.2 Desert (scenes 2–3)

| Item | Change |
|---|---|
| PCFSoft 2048 shadow every frame | Tight frustum around the actors; 1024 PCF on Medium and Low, updated at 30 Hz; contact shadow plus baked dune occlusion on Low |
| Stacked full-screen cloud layers and veils | One merged pass, at half resolution on Medium and Low |
| Shrubs and sand tracks | Instanced, culled by distance |
| Hair strands | Measured in Phase 0. If they are expensive, hair cards for Low are a **Blender-team item** |

### 4.3 Earth (scene 1)

| Item | Change |
|---|---|
| Half-float HDR target | RGBA8 with in-material tone mapping on Low (no visible banding at this exposure; checked with golden frames) |
| Earth textures | Already KTX2. On screens under 450 CSS px wide, the 4096 top mip is skipped (the screen cannot show it) |

### 4.4 Across all scenes (Phase 3)

- **One WebGL context instead of three.** Scenes take turns in one renderer, and cross-fades are blended in the shader rather than by stacking canvases with CSS opacity. That saves:
  - memory: fewer context losses on 4–6 GB phones;
  - one full-screen compositor blend per transition;
  - duplicated programs and textures.
- **Streaming:** only the current, previous and next scene are kept on the GPU. `nearScenes()` in `lib/story/scenes.ts` already gives that list.

### 4.5 Queue for the Blender team (owner and GPT; website engineering does not touch .blend files)

- LOD meshes for far city blocks, as a fallback if impostors are not enough;
- hair cards for the man and the horse, if Phase 0 shows strand hair is expensive;
- optional light-map/AO bake for the desert actors' ground contact.

---

## 5. Lite tier: pre-rendered stream (safety net)

Because every scene is a pure function of scroll position, the site can **record its own Ultra rendering frame by frame**. This uses Studio's frozen clock and Playwright, with no Blender work. The recording is encoded as AVIF/WebP frames or short-keyframe video and scrubbed by scroll, the way Apple product pages work.

- **Look:** identical to Ultra on any phone, at almost no GPU cost. Label positions are recorded per frame, so the HTML labels still line up.
- **Cost:** download size. The estimate is about 8–20 MB per scene at 720p; it must be measured. Live ambience between scroll steps also stops, so the walk loop pauses when scrolling stops unless a short loop clip is added.
- **Used for:**
  - devices below the Low floor;
  - no WebGL2;
  - repeated context loss;
  - recovery after a crash, instead of today's static fallback.

Owner decision (D3).

---

## 6. Accessibility

- **Reduced motion** (`prefers-reduced-motion`): still frames and full text, with no camera motion (as today). It never gets the 3D or the stream.
- **Quality switch in the menu:** "Auto / Smooth / Sharp", as in a game's graphics settings. It is remembered per device. It helps people with older phones, motion sensitivity or battery limits. Owner decision (D4).
- **Content is never held back by a slow 3D frame:** all copy is HTML and readable at any frame rate.
- **Battery:** the scheduler draws only when something changes (already the case). On Low, ambient animation runs at 30 Hz.
- **Text contrast and sizes do not depend on the tier.**

---

## 7. Phases, deliverables and acceptance

Each phase gets its own branch (`perf/2026-12-xx-…`), one commit per item with an `ARS-` ID, and before/after measurements (§16 of the master plan). Nothing goes to `main` without the owner's "push".

| Phase | Work | Deliverables | Acceptance | Size |
|---|---|---|---|---|
| **0 Measure** (ARS-119) | HUD and `?perf=` switches; runs on the vivo V23e (USB debugging, LAN preview `scripts/preview-lan.sh`), one iPhone and one mid Android | A ms-per-feature table for each scene: Earth, dive, horse close-up, car drive, overview with trails, garage, Scene 08 | It says whether each scene is limited by the GPU or the CPU, and which feature costs what. MSAA is decided. | 1–2 days |
| **1 Governor** (ARS-120) | `lib/perf/deviceProfile.ts`, `quality.ts`, `governor.ts`, `upscale.ts`, `components/perf/PerfHud.tsx`; pacing in `lib/engine/scheduler.ts`; old ad-hoc paths removed (§2.5) | Device-chosen preset and frame rate; DRS on all three renderers | **vivo:** each scene holds its target with p95 ≤ 1.2× budget. **Mac (Ultra):** golden frames within the noise floor, fps ≥ today. | about 4 days |
| **2 Cheaper pixels** (ARS-121…) | §4.1–4.3, ordered by the ms saved in Phase 0 | One item per commit, each measured | Ultra golden-frame diff within the noise floor (or the owner approves the look); ms saved on the vivo recorded | 5–7 days |
| **3 One context + memory** (ARS-12x) | One renderer, shader cross-fades, streaming by `nearScenes` | WebGL contexts = 1 | 5 full scroll cycles on the vivo without context loss; no hand-off frame > 100 ms | about 4 days |
| **4 Lite tier** (if approved) | Ultra capture pipeline, encoder, scroll scrubber, per-frame labels | Lite tier for every live scene | Visual match with Ultra captures; download size within the agreed budget | 3–4 days |
| **Later** | Rendering in a worker (`OffscreenCanvas`: Chrome for Android, Safari/iOS 17+) so main-thread work can never drop a 3D frame; WebGPU | Only if Phase 1–3 measurements show the main thread is the limit | — | — |

**WebGPU is not proposed now.** The phones' limit is fill rate and shading, which a new API does not change. Android support also still depends on the device.

**Fit with the release plan (§29).** Phases 0 and 1 run as their own lane beside the daily scene releases, because they help every later scene. Phase 2 items land scene by scene and reach the release branch by cherry-pick.

---

## 8. Decisions needed from the owner

| # | Decision | Recommendation |
|---|---|---|
| D1 | The tier table in §3.2: what Medium and Low may give up (particle density, far traffic, mirror detail) | Approve as written; review it on the phone at the end of Phase 1 |
| D2 | A locked 30 fps as the floor on low-end phones, with 60 wherever the hardware allows | Yes: an even 30 looks smoother than an uneven 45 |
| D3 | Lite pre-rendered tier (§5) | Yes, after Phase 3, as a safety net only |
| D4 | Visible quality switch (Auto / Smooth / Sharp) | Yes (accessibility) |
| D5 | Anonymous performance beacon (tier, scene, p95; no identifiers) | Optional; needs a privacy-policy line |
| D6 | Phase 0 on the vivo: the phone connected to the Mac with USB debugging on | As soon as possible: Phases 1–2 are tuned from its numbers |
| D7 | Blender-team queue (§4.5) | Add it to the Blender lane; only needed if Phase 0 points there |

---

## 9. What this plan does not do

- No user-agent sniffing and no tier from network speed.
- No change to camera, timing, copy, colours or approved looks.
- No Blender file is touched. Blender-side items go to the Blender team's queue.
- No quality change while the viewer can see it.
- No claim without a before/after measurement on the device.

## 10. Phase 0 outcome (2026-12-10, measured)

Full figures: `docs/audit/2026-12-10-phase0/PHASE0_REPORT.md`. Summary: master plan §30.1.

**Against §1:** the estimate of 6–16 fps for the car on the vivo was right (measured 4–13 fps at fixed views, 10–13 fps while scrolling).

**Against §7, Phase 0 acceptance:**
- **"GPU or CPU per scene":**
  - Earth: stalls from loading, shader compiles and hidden warm-ups; steady drawing is fine (34–47 fps).
  - Desert: GPU fill.
  - Car: both. Pixels are about 55 % of the frame on the vivo. Main-thread draw submission takes 23–43 ms. Geometry is 6–8 M triangles.
- **"Which feature costs what":** the vivo isolation matrix in report §4.3, and the Mac GPU-time matrix in report §3.1.
- **"MSAA is decided":** measured at about half the car frame on the vivo, about half the Earth's GPU time on the Mac. The decision is the owner's (report §9, decision 1), because removing it changes edges.

**Corrections to this plan:**
- **§7 "the phones' limit is fill rate and shading":** true for the desert. For the car it is only half the story: draw submission and geometry also cost on the main thread. Fewer draws per view (city cells, merged meshes) comes before any worker or WebGPU idea.
- **§7 phase order:** report §8 proposes doing the no-visual-change fixes first, then the governor, then derived runtime data. It waits for the owner's approval.
- **D6:** the phone ran over the LAN with the diagnostics panel, so no USB step is needed.
- **Devices:** an iPhone and a mid-range Android are still unmeasured.

## Sources

- GPU benchmarks: [Mali-G57 MP2 (Notebookcheck)](https://www.notebookcheck.net/Mali-G57-MP2-vs-Mali-G57-MP3-vs-Mali-G57-MP1_10691_10571_11103.247598.0.html), [Apple M2 Pro 16-core GPU (Notebookcheck)](https://www.notebookcheck.net/M2-Pro-16-Core-GPU-vs-M2-10-Core-GPU_11570_11368.247598.0.html), [Apple M2 Pro 19-core GPU (Notebookcheck)](https://www.notebookcheck.net/Apple-M2-Pro-19-Core-GPU-Benchmarks-and-Specs.682670.0.html)
- vivo V23e specs: [GSMArena](https://www.gsmarena.com/vivo_v23e-11204.php), [UL Benchmarks](https://benchmarks.ul.com/hardware/phone/Vivo+V23e+review), [MediaTek Helio G96](https://www.mediatek.com/products/smartphones/mediatek-helio-g96)
- GPU tiering: [@pmndrs/detect-gpu README](https://cdn.jsdelivr.net/npm/@pmndrs/detect-gpu@6.0.15/README.md)
- GPU timing on mobile: [EXT_disjoint_timer_query_webgl2 (caniuse)](https://caniuse.com/mdn-api_ext_disjoint_timer_query_webgl2), [Babylon.js forum on mobile GPU timers](https://forum.babylonjs.com/t/frame-time-counters-gpu-engine-intrumentation-dont-work-on-mobile/25375)
- Worker rendering: [OffscreenCanvas WebGL support (caniuse)](https://caniuse.com/mdn-api_offscreencanvas_getcontext_webgl_context), [three.js OffscreenCanvas manual](https://threejs.org/manual/en/offscreencanvas)
- General: [MDN WebGL best practices](https://developer.mozilla.org/docs/WebGL/WebGL_best_practices), [three.js responsive manual](https://threejs.org/manual/en/responsive)
