# ARSANN — Cinematic WebGL Master Plan

| | |
|---|---|
| Status | **v1.0 — audit complete, implementation plan awaiting approval** |
| Date | 2026-11-29 |
| Baseline | Deployed commit `34e56c4` (branch `main`, GitHub Pages run 45221263797, 2026-11-23) |
| Evidence | `docs/audit/2026-11-29/` (results, screenshots, re-runnable harness) |
| Scope | Website architecture, scroll/animation, WebGL, mobile, assets, Blender→web pipeline, City strategy, deployment |

**Rule for every agent and developer:** this is the single source of truth for ARSANN web engineering. Extend it; do not write a parallel plan. When a decision changes, update the relevant section and the changelog at the end. Creative rules in `../../docs/ARSANN_PROJECT_STATUS_AND_SCENE_NUMBERING_2026-11-22.md` §4 (preview MP4 before web export, only agreed edits, clouds not fog, neon/gold labels, no text in renders) still apply and override anything here that would change the look.

Evidence labels used throughout:

- **[V]** verified by measurement in this audit (numbers come from `docs/audit/2026-11-29/results`).
- **[C]** verified by reading the code or files (static), not measured at runtime.
- **[H]** hypothesis: plausible, needs a real device, Safari, or missing assets to confirm.
- **[R]** recommendation.

---

## 0. Executive verdict

1. **The stack is sound; the architecture around it is not ready for 15 scenes.** Next 16.4.6, React 19.3.0, three r187, R3F 9.8.2, drei 10.7.9, GSAP 3.15.1 + ScrollTrigger, Lenis 1.3.27 and lottie-web 5.13.0 are current and correctly paired [V installed versions]. The Lenis↔GSAP wiring follows the Lenis docs [C]. No library needs replacing.
2. **On a high-end desktop, steady scrolling is already smooth.** On an M2 Pro, a full forward pass has p95 18.3 ms and p99 19.2 ms frame time [V]. The roughness people feel comes from **discrete freezes** and **input lag**, not from slow frames:
   - a **2,029 ms frozen frame** at the Earth→Dive hand-off on a first visit, caused by synchronous shader compilation in the second WebGL renderer [V];
   - **0.64–0.89 s** freezes while the user is still on the Earth, caused by building the horse scene on the main thread (runtime ray casts, geometry smoothing, procedural meshes) [V];
   - on a 4× CPU-throttled phone profile, a **2,664 ms freeze** at the heritage scene [V];
   - **two smoothing stages in series** (Lenis plus a second damper), which add roughly 0.3 s of lag to wheel input [C].
3. **Mobile has structural problems that emulation can only partly show.** Proven: rotating the phone moves the story from 20% to 43%, because the scroll offset is kept in pixels [V]. The hero entrance animation finishes under the loader, so nobody ever sees it [V]. The desert renders at 1× on 3× phone screens [C]. Code-verified but needing a real device: the stage is sized `100svh`, which leaves a strip when the browser toolbars hide; and the pin toggles `position: fixed` after scrolling starts [C/H].
4. **GPU memory is over budget on the high tier.** Two WebGL contexts stay alive for the whole session. The high tier allocates about 635 MB (estimate: half-float MSAA×4 at full Retina resolution, 383 MB of renderbuffers alone), and the Earth costs 13–16 ms of frame time on an M2 Pro with vsync off [V]. Safari never exposes `navigator.connection`, so desktop Safari **always** gets the high tier [C].
5. **ARSANN City v11 is 273 million triangles** (21,661 mesh instances, 4,318 unique meshes) [V]. 81% of it (220 M) is 11,232 background "Horizon olive" trees. The architecture itself is light. The City is feasible on the web as a **derived, chunked, instanced, LOD'd export**. It is not feasible as a direct export.
6. **Process risk:** three diverging copies of the site exist. The deployed code is **not** the `website` checkout this plan lives in (see ARS-001) [V].

**GO / NO-GO for integrating the remaining high-complexity Blender scenes (City, Services): NO-GO now.** It becomes GO per scene once Phases 1 and 2 pass their gates and that scene has gone through the Phase 4 asset pipeline (§17). Blender production can continue in parallel, provided new scenes follow the export standards in §9 from now on.

---

## 1. Repository and deployment topology [V]

| Path | Git | Branch / HEAD | State | Role today |
|---|---|---|---|---|
| `~/ARSANN/website` | repo `arsann-website` (HTTPS remote) | `reconstruction` @ `3810086` | Untracked assets; source differs from deployed in 10 files (`asset()` base-path helper etc.) | Called "active" in the brief, **but not what is deployed** |
| `~/ARSANN/website-merge` | **worktree of the same repo** | `main-merge` @ `34e56c4` = `origin/main` | 1 uncommitted change (`Scene03HorseCanvas.tsx`: yields + `compileAsync`) | **What production runs** |
| `~/ARSANN/arsann-website` | separate clone (SSH remote) | `main` @ `c982c36` (behind) | 10 modified + untracked files (loader, horse canvas) | Older line; a 20 Nov note called it the source of truth |

Deployment: on push to `main`, `.github/workflows/pages.yml` runs `npm ci`, then `EXPORT=1 next build` (static export, `basePath=/arsann-website`), then `scripts/prefix-css-urls.mjs`, then GitHub Pages. A local rebuild of `main-merge` succeeded in 6.3 s; `tsc` is clean; ESLint reports 1 error in a tools page (`(tools)/scene02-dive/page.tsx`) [V].

---

## 2. Current architecture [C]

```mermaid
flowchart TB
  IN[Wheel / trackpad / touch] --> LENIS[Lenis lerp 0.085<br/>driven by gsap.ticker]
  LENIS --> ST[ScrollTrigger pin: true<br/>2110vh desktop, 1160vh compact]
  ST --> DAMP[second damper<br/>k = 9/s desktop, 16/s touch]
  DAMP --> BUS[(progress stores<br/>scene01..04 refs + listeners)]
  BUS --> DOM[HTML copy: GSAP timeline.progress<br/>labels: gsap.ticker + DOM writes<br/>header/sky/scrims: CSS vars]
  BUS --> E[WebGL ctx #1 — R3F Canvas<br/>Earth: GLB camera, 6 custom shaders,<br/>HalfFloat RT + AgX pass<br/>own rAF loop, frameloop always]
  BUS --> D[WebGL ctx #2 — raw three.js<br/>Dive + Heritage desert world,<br/>shadows, PMREM, actors<br/>own rAF loop, never stops]
  BUS --> CAR[Canvas 2D — Scene 4<br/>174 WebP frames, on-demand]
  LOAD[ArsannLoader — Lottie SVG<br/>own rAF] -. holds until Earth ready + loop end .-> ST
```

- **One page** (`/[lang]`) hosts all scenes inside one pinned `.s01-stage`. Scroll length: S1 700vh, S2 260vh, S3 450vh, S4 700vh. Phones use 55% of that.
- **Progress bus:** `src/lib/scene01/progress.ts` holds plain refs and listener sets (no React state while scrolling). This works: 0 React commits at idle and **7 commits in a full forward pass** [V].
- **Two WebGL contexts:** Earth (`ExperienceCanvas.tsx` / `EarthScene.tsx`) and the desert (`Scene03HorseCanvas.tsx`, which also hosts the Scene 2 dive via `DesertDiveAtmosphere.ts`). A third, throw-away context is created at boot by `hasWebGL()` [V].
- **Scene 4** is a scroll-scrubbed image sequence on a 2D canvas (`Scene04Car.tsx`).
- **Obsolete or duplicate code** [C]: `Scene02Dive.tsx` (an earlier dive with its own renderer; only used by the `/scene02-dive` tool page), `components/scene01/*` and `recon/*` (tool pages), the legacy `?v=1` Earth variant, and unused public assets (§14).

---

## 3. Verified performance baseline

### 3.1 Test conditions

- Machine: Apple M2 Pro (19-core GPU), 16 GB, macOS (Darwin 25.4). Real GPU through ANGLE Metal, confirmed by `UNMASKED_RENDERER`.
- Browser: system Google Chrome in Playwright 1.65.1 headless (new headless mode). Instrumentation is injected before page scripts (`harness/instrument.js`). It wraps `requestAnimationFrame` and the WebGL draw, link, texture and renderbuffer calls, and adds the React DevTools commit hook plus Long Task, Long Animation Frame and Layout Shift observers.
- Target: the live site over the real network (GitHub Pages; the Fastly edge was **Frankfurt** for this client).
- Scenarios: idle 3 s → (phone) first swipe → full **forward** pass → full **reverse** pass → **rapid** flings both ways → **jumps** (0.95/0.05/0.6/0.2/0) → 3 extra full cycles for memory growth.
- Profiles:
  - `desk2x`: 1728×1117 @2×, real headless NetInfo (≈1.5 Mbps "3g") → the site picked the **low** tier.
  - `desk2x_high`: same, `?tier=high` (what a desktop on a fast link, or any desktop Safari, receives).
  - `phone`: 390×844 @3×, touch, 4× CPU throttle. **The GPU is not throttled**, so GPU numbers do not represent a phone.
- Caveats: headless Chrome is vsync-locked at 60 Hz. A *first-ever* run pays shader compiles that later runs partly skip through the OS Metal shader cache (stalls of 2,756 ms on the first run versus 131 ms on a later one). No Safari, real iPhone or real Android was tested (§16).

### 3.2 Load

| Metric | desk2x (low) | desk2x_high | phone (emu) |
|---|---|---|---|
| TTFB / FCP | 362 / 664 ms | 261 / 572 ms | 264 / 460 ms |
| Planet shell visible (under loader) | 1,577 ms | 1,626 ms | 1,925 ms |
| Earth ready | 1,894 ms | 2,768 ms | 2,384 ms |
| **Loader gone (first interactive frame)** | **3,794 ms** | **3,853 ms** | **4,585 ms** |
| Transfer before Earth ready | 1.55 MB / 29 req | 2.51 MB | 2.71 MB (incl. ≈1.2 MB duplicate, ARS-016) |
| CLS | 0 | 0 | 0 |
| LCP (meaningless: the poster sits under the loader) | 872 ms | 2,632 ms | 1,380 ms |

### 3.3 Frame time (ms; 60 Hz budget 16.7)

| Scenario | Profile | p50 | p95 | p99 | max | frames >34 / >50 |
|---|---|---|---|---|---|---|
| Idle at Earth | all | 16.7 | 17.3–18.3 | 17.7–19.0 | ≤19 | 0 / 0 |
| Forward full pass | desk2x | 16.7 | 18.3 | 19.2 | **2,028.5** | 3 / 3 (757, 889, 2,029) |
| Forward full pass | desk2x_high | 16.7 | 18.4 | 19.1 | **690.3** | 3 / 3 |
| Forward full pass | phone (4× CPU) | 16.7 | 17.8 | 34.3 | **2,663.8** | 8 / 5 |
| Reverse full pass | desk2x / high / phone | 16.7 | 18.6 | 19.5 / 19.6 / 19.2 | 69 / 162 / 394 | 2 / 1–2 |
| Rapid flings | all | 16.6–16.7 | 18.1–19.2 | 19.4–21.8 | ≤33.5 | 0 / 0 |
| Jumps | all | 16.6–16.7 | 17.8–18.3 | 19.2–20.4 | ≤24 | 0 / 0 |

Where the long frames happen in the forward pass (Long Animation Frame attribution and CPU profile) [V]:

| When (total progress P) | Duration | Cause |
|---|---|---|
| P≈0.19 (still on the Earth) | 750 ms | React effect mounting the desert renderer: context, dunes, PMREM (`MessagePort.onmessage` → React scheduler) |
| P≈0.20 | 641 ms (desktop) / **2,650 ms** (4× CPU) | Actor setup after the GLBs resolve. The CPU profile's top functions: `intersectTriangle`, `_computeIntersections`, `getVertexPosition` ≈ 600 ms (runtime ray casts in `HeritageCharacterFinish.ts:68` and `HorseHalter.ts:8`), plus `texSubImage2D` 185 ms |
| P≈0.335 (Earth→Dive) | **2,029 ms** | First desert frames: 18 synchronous shader link stalls (`getProgramInfoLog`) totalling **2,756 ms**, all in WebGL context #2 |

Reverse passes, rapid flings and jumps show no long tasks once everything is compiled [V].

### 3.4 Rendering cost [V]

| | Earth (ctx #1) | Desert (ctx #2) |
|---|---|---|
| Draw calls / frame | 7 idle, 28–30 scrolling, 66 with arcs+clouds | 51–66 |
| Triangles / frame | 52 k idle → 65–84 k | ≈ 295–305 k (≈160 k of it is the procedural rein in main + shadow pass, [C] ARS-015) |
| Renders while nothing changes | yes: 7 draws every frame at P=0 | yes: the loop never stops after mount |
| rAF callbacks / frame (whole page) | 3.07 idle → 3.3–3.8 scrolling | GSAP ticker, ScrollTrigger's internal workaround loop, R3F, desert loop, plus car and Lottie |

Frame cost with vsync off (median / p95 ms, M2 Pro, desk2x) [V]:

| Shot | Low tier (DPR 1.5, no MSAA) | High tier (DPR 2, MSAA×4 half-float) |
|---|---|---|
| Earth, arcs + labels (P 0.22) | 2.5 / 2.7 | **14.1 / 32.5** |
| Earth, clouds (P 0.30) | 4.9 / 6.0 | **12.8 / 16.3** |
| Earth→Dive overlap, both contexts (P 0.338) | 8.1 / 11.4 | **15.7 / 33.1** |
| Dive (P 0.40) | 3.4 / 3.8 | 3.4 / 3.8 |
| Heritage wide / rein close-up | 2.4–2.6 / 3.4–3.7 | same |

The high tier uses most of the 16.7 ms budget even on an M2 Pro. Integrated-GPU laptops and older MacBook Air models will drop frames.

### 3.5 Memory [V]

GPU estimate (allocation-level, from intercepted `texStorage2D`, `texImage2D`, `compressedTexImage2D` and `renderbufferStorage*`; excludes the canvas back buffers and driver overhead):

| Profile | Earth textures | Earth renderbuffers | Desert textures | Total (est.) |
|---|---|---|---|---|
| desk2x (low) | 67.8 MB | 16.6 MB | 92.2 MB | ≈ 177 MB |
| desk2x_high | 159.6 MB | **382.9 MB** | 92.2 MB | **≈ 635 MB** |
| phone (emu) | 40.3 MB | 2.8 MB | 84.2 MB | ≈ 127 MB |

- JS heap: 10 MB at load, 14–16 MB after the first pass; **+0.2 MB after 3 more full cycles**. No GPU growth either. **No leak** [V].
- DOM nodes: 306–354 [V].

### 3.6 Network and caching [V]

- Every asset is served with `Cache-Control: max-age=600` (10 minutes), including 4–11 MB KTX2 files. There is no immutable caching and no Brotli; text, GLB and WASM use gzip.
- The font preload `<link>`s point to `/fonts/...` without the base path, so they **404** (EN and AR). The real font loads through CSS succeed.
- The static export (`out/`) is **100 MB** and includes 28 MB of review PNGs (`public/reference`), the 11.6 MB legacy Earth GLB, unused Scene 2 GLBs and textures, the 11 MB high-tier region texture, and the public tool routes (`/tools`, `/scene01-*`, `/scene02-dive`).

---

## 4. Root causes — scrolling and animation

| # | Finding | Evidence | Effect |
|---|---|---|---|
| A1 | **No single frame owner.** GSAP ticker (Lenis, damper, labels), R3F's loop, the desert loop, the car's on-demand rAF, Lottie, and ScrollTrigger's internal loop. | [V] 3.0–3.8 rAF callbacks per frame; loop identities in `results/*.summary.json → rafKinds` | Ordering between progress publication and rendering is implicit, not enforced; idle frames are rendered anyway (A6) |
| A2 | **Two smoothing stages in series.** Lenis `lerp 0.085` (≈ λ 5.1/s) feeds a second exponential damper (`9/s` desktop, `16/s` touch) in `ScrollController.tsx`. | [C] two cascaded first-order filters (τ ≈ 196 ms + 111 ms): an estimated ≈ 0.25 s to 50% of a wheel step and ≈ 0.75 s to 95%, against ≈ 0.14 s and ≈ 0.59 s for Lenis alone | "Floaty" response; the camera keeps drifting after the hand stops |
| A3 | **Scene preparation and shader compiles run inside the scroll.** | [V] §3.3 | The multi-second freezes |
| A4 | **The story position is stored in pixels.** Lengths are in `vh`, the ScrollTrigger pin and `refresh()` keep `scrollY`. | [V] rotation 390×844→844×390: P 0.200 → **0.433**; rotating back returns to 0.200 | Rotating a phone (or resizing a desktop window) jumps to another scene |
| A5 | **Pinning by toggling `position: fixed` after scrolling begins** (ScrollTrigger `pin: true`, start at scroll 0). No `overscroll-behavior` once the loader is gone. | [C]; Chromium emulation showed **0** un-pinned frames on the first swipe [V]. Chromium cannot reproduce iOS rubber-band behaviour or the compositor/main-thread race | [H] the "ordinary page scroll before the Earth" on iPhone |
| A6 | **Continuous rendering of static frames.** Earth at P=0 still renders 52 k triangles every frame (cloud drift of 0.004 rad/s). The desert loop runs for the rest of the session. | [V] §3.4 | Battery and heat on phones; competes with the active scene |
| A7 | **The label layer reads layout inside the ticker** (`getBoundingClientRect` every 4th frame, after style writes). | [C]; measured cost is small (style + layout ≈ 0.2 ms/frame) [V] | Low; fix as part of the rewrite |
| A8 | **React is not the problem.** | [V] 0 commits idle, 7 per forward pass, 12 in the jump test | Keep the ref/subscription pattern |

Scroll direction and speed do not change what is shown: every scene computes its state from progress, and only ambient shimmer depends on time [C]. Reverse and rapid scrolling stayed jank-free once assets were warm [V]. The non-determinism comes from (a) freezes that make the camera jump when they end, and (b) A4.

## 5. Root causes — mobile viewport and initial state

| # | Finding | Evidence | Status |
|---|---|---|---|
| M1 | `.s01-stage { height: 100vh; height: 100svh }`, and every canvas fills that box. When iOS Safari or Android Chrome hide their toolbars, the visible viewport grows to `100lvh` and a strip below the stage is uncovered. | [C] `site.css` stage rule | **Needs a real device**: emulation has no dynamic toolbar |
| M2 | "Ordinary page scrolling before the Earth": see A5 (pin toggling after scroll starts; rubber-band at the top is not suppressed after the loader). | [C] + [V] it does not reproduce in Chromium | **Hypothesis**: confirm with an iPhone screen recording |
| M3 | **The hero entrance plays under the loader.** Ten `s01-word-rise` CSS animations run from 360 ms to 2,338 ms; the loader is removed at 3,444 ms. | [V] `harness/hero2.mjs` | The first composed state is never seen. Visitors always arrive at the static after-state |
| M4 | **Reload restarts at 0 in Chromium** (`scrollRestoration` is set only after hydration, but the document is still 1 screen tall at restore time). | [V] desktop and phone emulation | Safari's restore behaviour is **untested** [H] |
| M5 | Swiping during the loader does not move the page in Chromium. | [V] | iOS untested [H] |
| M6 | **Phone render resolution:** the desert renderer forces `pixelRatio 1` on coarse pointers (`Scene03HorseCanvas.tsx:163`), so a 3× screen gets 1/3 of the resolution on each axis; the Earth is capped at 1.5. | [C] | Soft image on phones |
| M7 | **Rotation teleports the story** (A4). | [V] | |
| M8 | Layout: no horizontal overflow, and copy blocks do not collide with the header or progress bar at 360×740, 430×932, 844×390, 768×1024 or 1024×1366, EN and AR. | [V] `harness/layout.mjs`, `screens/layout/*` | Good |
| M9 | Phones on slow links preload the KTX2 textures and Basis transcoder in `<head>`, then switch to WebP, so they **download both** (≈ 1.2 MB wasted). | [V] phone waterfall | ARS-016 |

## 6. Three.js rendering findings

1. **Two persistent contexts (+1 probe), never released** [V]. The Earth context keeps 85–543 MB (tier-dependent) through Scenes 2–4. The desert context keeps ≈ 90 MB through Scene 4. Each context has its own shader cache, so programs are never shared.
2. **High-tier composer** (`EarthScene.tsx` `Composer`): `HalfFloat` render target with `samples: 4` at full DPR 2, **plus** `antialias: true` on the canvas, even though the final pass is a full-screen quad [C]. This gives 383 MB of renderbuffers and 13–16 ms of GPU time [V].
3. **Low-tier textures are kept after the upgrade** (the `textures` map in `EarthScene` is only disposed on unmount; 9 live textures on high versus 7 on low) [V/C].
4. **Shader programs:** Earth 16–18 programs, compiled behind the loader (`compileAsync`, 17–52 ms) [V]. Desert: up to 18 link stalls on first use, including permutations from `onBeforeCompile` (coat rim, rein dissolve, depth materials) and shadows [V].
5. **Frustum culling is disabled** on every Earth layer and on all actors (`frustumCulled = false`) [C]. Fine for a globe; wrong for a city.
6. **Context loss:** the Earth switches the whole page to the static fallback with no restore path; the desert has no handler at all [C].
7. **Disposal** is mostly correct on unmount [C]. No growth across cycles [V].
8. **Tab visibility:** rAF pauses in hidden tabs (browser default). There is no explicit suspend or resume logic [C].
9. **Color management:** the Earth renders scene-linear into half-float, then one AgX + sRGB pass. The desert uses AgX on its own renderer with an exposure that changes with altitude (1.15→1.55) [C]. The look across the hand-off depends on two separate tone-mapping setups.

## 7. Target architecture [R]

```mermaid
flowchart LR
  IN[Wheel / touch / keys] --> LENIS[Lenis<br/>wheel smoothing only]
  TICK((gsap.ticker<br/>the ONLY rAF)) --> LENIS
  LENIS --> PM[ProgressModel<br/>normalized 0..1<br/>preserved on resize/rotation]
  TICK --> DIR[SceneDirector.update p, dt]
  PM --> DIR
  DIR --> MODS[Scene modules<br/>Earth · Dive/Desert · Heritage · Journey · City chunks · Services]
  DIR --> DOM[DOM timelines<br/>write-only, layout cached on resize]
  DIR --> REN[Single WebGL2 renderer<br/>render-on-demand, compositor + transitions]
  AM[AssetManager<br/>priority queue, workers, KTX2 + meshopt] --> MODS
  QG[QualityGovernor<br/>tiers, DPR, hysteresis] --> REN
  QG --> MODS
```

- **Keep R3F as the canvas host** (no dependency churn) but run it with `frameloop="never"` and call `advance()` from the GSAP ticker after the progress update. React mounts the canvas and the HTML overlays; scene logic lives in framework-agnostic TypeScript modules (the desert is already written this way).
- **Scene module contract:** `fetch()`, `decode()`, `upload(budgetMs)`, `warm(renderer)`, `activate()`, `update(p, dt)`, `deactivate()`, `evict()`, `dispose()`, `poster` (a pre-rendered entry still), `range` (progress window), `budget` (tris, draws, VRAM).
- **Order of work in each frame** (one tick): Lenis.raf → ProgressModel → Director.update (active modules compute camera and uniforms as pure functions of progress; time only for ambient loops) → DOM writes → `renderer.render` **only if** progress changed, an ambient loop is active, or a transition is running.
- **One renderer, one tone-mapping pipeline**, shared environment maps and shader cache. Scene transitions are composited inside the same context (render targets for cross-fades and cloud wipes), not by stacking canvases.

## 8. Animation and scroll strategy [R]

1. **Fixed stage, no pin.** `.stage { position: fixed; inset: 0 }` from first paint (CSS, no JS toggling), plus a separate spacer element whose height sets the scroll length. Master progress = `lenis.scroll / lenis.limit`. ScrollTrigger stays available for ordinary DOM sections but is no longer used for the cinematic pin. This removes A5 and simplifies A4. Accessibility is kept: the document still scrolls natively, the keyboard works, and nothing is hijacked.
2. **Progress is the state; pixels are not.** On `resize`/`orientationchange`: record `p`, recompute the spacer, restore `scrollTo(p × newLimit, {immediate:true})`. Acceptance: |Δp| ≤ 0.005 after rotation.
3. **One smoothing stage.** Wheel and trackpad: Lenis only (`lerp` tuned after measurement, start ≈ 0.10). Touch: native momentum plus at most a light follower (τ ≈ 60 ms) to hide touch-event quantization. Remove the second damper on desktop. Tune with the creative lead against a recorded step response, not by feel alone.
4. **Determinism:** scene state = f(progress); time is only for ambient shimmer; no state is accumulated across frames (no `+=` on positions); camera interpolation uses the authored keys (as now) with monotone splines.
5. **Fast scrolling:** if a scene's required tier is not READY when its range is entered, show its **poster** (a pre-rendered Blender still of the entry frame) and cross-fade to live when READY. Never block the scroll and never show a blank frame.
6. **Loader hand-off:** the hero entrance starts when the loader starts fading (needs creative approval of the timing; ARS-010). Cap the wait for the Lottie loop at ≤ 600 ms after ready (needs approval; ARS-021).
7. **Overscroll:** `html, body { overscroll-behavior-y: none }` for the cinematic route; `touch-action: pan-y` on the stage.

## 9. Blender → WebGL production pipeline [R]

Extends `ARSANN_3D_PIPELINE_RECOMMENDATION.md` and `../../BLENDER_MCP_STANDARDS.md`. Source `.blend` files are never edited for web needs: each scene gets a **web derivative** produced by a versioned export script.

**9.1 Stages (each must pass before the next)**

1. **Approval:** preview MP4 approved (standing rule).
2. **Derivative:** script copies the scene to `scenes/<scene>/web/<scene>_web_vN.blend`, applies modifiers there, and removes archive collections.
3. **Geometry:**
   - Remove hidden and unused data.
   - Bake bevels to normal maps except on hero objects within ~30 m of the camera.
   - Merge static meshes per chunk per material.
   - Convert every repeat to collection instances, which become `EXT_mesh_gpu_instancing`.
   - Remove interior faces.
   - Triangulate at export.
   - Generate LODs (LOD0 hero, LOD1 ≈ 25%, LOD2 ≈ 5%, impostor) with explicit names.
4. **UVs:** non-overlapping UV1 for lightmaps and AO; UV0 for materials.
5. **Materials:** Principled BSDF only, mapping 1:1 to glTF PBR plus the allowed extensions (`KHR_materials_emissive_strength`, `_transmission`, `_clearcoat`, `_sheen`, `_specular`, `_ior`, `_volume`, `KHR_texture_transform`). Procedural node trees are **baked** to textures. Anything glTF cannot carry is flagged in the material matrix (§10) and rebuilt as a runtime shader.
6. **Texture baking:** AO, lightmaps for static scenery (daylight is fixed), base color of procedural materials, and channel-packed ORM (R = AO, G = roughness, B = metallic).
7. **Naming:**
   - Objects: `<SCENE>_<CHUNK>_<CATEGORY>_<NAME>_LOD<n>`, e.g. `S4_C12_BLD_KingdomCentre_LOD0`.
   - Materials: `M_<family>_<variant>`.
   - Cameras: `CAM_<scene>_<shot>`.
   - Empties for runtime anchors: `ANCHOR_<name>` (labels, effects).
8. **Units:** +Y up, 1 unit = 1 m, scale applied, origins meaningful. Cameras and animation are exported in **SCENE mode over the full range** (the lesson from Scene 1), with `camera_path.json` kept as the verification oracle.
9. **Export:**
   - glTF binary with external textures in the build stage.
   - `gltf-transform`: `dedup → prune → weld → instance → (simplify only where approved) → quantize → meshopt` (or Draco, §9.3), then `ktx2` (ETC1S for color/ORM/emissive, UASTC + Zstd for normals and hero albedo), then resize to the tier budgets.
10. **Validation:** Khronos glTF validator with 0 errors; `inspect_glb.mjs` budget check (tris, draws, materials, textures, VRAM estimate); camera error ≤ 0.01 BU against the oracle.
11. **Visual regression:** the web render at the reference frames is compared against approved Blender stills (SSIM / ΔE2000 thresholds in §16) and signed off by the creative lead.

**9.2 Asset budgets per class** (starting values, validated in Phase 3 and 5)

| Class | Tris LOD0 | Texture set (desktop / mobile) | Notes |
|---|---|---|---|
| Hero character (horse, man) | ≤ 60 k each, rigged | 2K / 1K (albedo, ORM, normal); hair cards separate | Close-ups P 0.55–0.66 |
| Hero vehicle (driven car) | ≤ 80 k (interior only if the shot needs it) | 2K / 1K | Paint uses the clearcoat extension |
| Traffic vehicle | LOD0 ≤ 8 k, LOD1 ≤ 1.5 k, impostor | shared 1K atlas | v11 sedan is 93.6 k |
| Landmark (Kingdom Centre) | ≤ 150 k | 2K trim sheets | Bevels baked |
| City building (generic) | ≤ 5 k | shared trim sheets 1K | Instanced modules |
| Vegetation (palm/olive) | LOD0 ≤ 4 k, LOD1 ≤ 400, impostor (2 tris) | shared 1K atlas, alpha-tested | v11 olive is ≈ 19.6 k |
| Interior (garage) | ≤ 300 k per interior chunk | lightmapped | Separate chunk |
| Ground / terrain chunk | ≤ 50 k | tiling detail + macro map | |

**9.3 Compression decision method.** Choose per asset class from measurements on our own files, not from generic claims. For each candidate (meshopt + quantize, Draco, uncompressed, each with KTX2 ETC1S/UASTC), record transfer size (gzip and br), decode time on the main thread and in workers (desktop and a mid phone), GPU memory, and visual diff. Default expectation to verify: **meshopt** for anything animated or instanced (fast WASM decode, compresses animation too); **Draco** only for very large static meshes if it saves more than 25% of transfer without hurting decode budgets; **KTX2 everywhere** (VRAM is ≈ ¼–⅛ of RGBA8). This project already uses KTX2 for the Earth.

## 10. Material and shader responsibility matrix [R]

Approach codes: **B** baked in Blender · **P** standard glTF PBR · **X** PBR plus three.js extensions or `onBeforeCompile` · **S** custom GLSL · **R** procedural at runtime.

| Material | Code | Blender responsibility | Three.js responsibility | Texture maps | Shader features | Desktop tier | Mobile tier | Cost | Visual acceptance |
|---|---|---|---|---|---|---|---|---|---|
| Earth surface day/night | S | UVs, sun direction, reference renders | Terminator, twilight, night-lights mask (existing `shaders.ts`) | Day 4K KTX2, night 4K, land mask | Sun-direction blend, regional detail mix | 4K UASTC | 4K ETC1S | Low | Matches `cycles_reference_*` at 0/15/40/65/85/100 |
| Earth clouds | S→B | Cloud map | Today: baked into a render target at runtime (4K RT = 44.7 MB); move to a KTX2 cloud map | Cloud alpha map | Lit alpha shell, slow drift | 4K | 2K | Low | No banding; drift subtle |
| Atmosphere / limb | S | Reference only | Additive Fresnel shell | none | View-angle falloff, sun tint | full | full | Low | Limb colour within ΔE 3 of the reference |
| Ocean specular | S | Land mask | Fresnel + GGX on mask | mask | | full | full | Low | |
| Cloud cover hand-off (3 layers) | S→X | | Screen-space fbm, 5 octaves × 3 full-screen layers (cost doubles at clouds: 2.5→4.9 ms low tier [V]); switch to a pre-baked tiling noise texture + 1 octave detail | noise atlas | Edge-in coverage, billow | 3 layers | 2 layers | **Medium–High** | Billowing, never flat fog (standing rule) |
| Desert sand / dunes | P+X | Bake dune mesh and macro variation (today generated at runtime) | Detail normal at distance, macro tint (existing `onBeforeCompile`) | Albedo, normal, roughness (KTX2; today 2K JPG = 67 MB VRAM) | Distance fade, haze/fog | 2K | 1K | Medium | Matches the approved landing still |
| Sky / haze | S | Reference | Gradient sky + exp fog, one model shared by dive and heritage | none | | full | full | Low | Seamless at the Earth→Dive seam |
| Horse coat and hair | X | Rigged mesh with normals, groomed hair → hair cards, baked AO | Rim/sheen term (existing coat rim), optional `KHR_materials_sheen` | Albedo, normal, ORM, hair-card atlas | Sheen, anisotropy optional | 2K, sheen | 1K, no anisotropy | Medium | Close-up at P≈0.58 reviewed against the Figma frame (28:82) |
| Human skin | X | Skin bake (albedo, normal, cavity), SSS reference | Wrapped diffuse / cheap SSS approximation | Albedo, normal, ORM | Wrap lighting | 2K | 1K | Medium | No waxy or plastic look in the hand close-up |
| Clothing (thobe, shemagh) | P | Fabric normal and pattern bake | Sheen extension | Albedo, normal, ORM | `KHR_materials_sheen` | 2K | 1K | Low | |
| Braided golden rope | B+X | Model the braid once (≤ 15 k tris), bake braid normal and AO, store the path coordinate in UV1 | Dissolve + gold rim (existing logic) driven by UV1 instead of a runtime-built TubeGeometry (≈ 80 k tris today) | Albedo, normal, ORM | Dissolve, edge glow | full | full | Low | Dissolve timing identical to the approved one |
| Leather (halter) | P | Model and bake straps (today built at runtime by ray casts) | none | Albedo, normal, ORM | | 1K | 512 | Low | |
| Automotive paint | X | Base color, flake normal | `clearcoat`, `clearcoatRoughness` | Small flake normal | Clearcoat, env reflection | Clearcoat + flakes | Clearcoat only | Medium | Highlights read like the EEVEE frames |
| Automotive glass | X | Tint, thickness | `transmission` only on the hero car; others alpha + env reflection | | Transmission costs an extra pass | Transmission | Alpha | **High** (transmission) | |
| Marble / limestone (Najdi) | B+P | Bake the procedural materials to texture, trim sheets | Box-projected env reflection on lobbies (optional) | Albedo, normal, ORM | | 2K trim | 1K | Low | |
| Architectural glass / curtain wall | X | Mullion trim sheet, fake interior map | Env reflection + Fresnel; parallax interior mapping optional | Albedo, ORM, interior atlas | Interior parallax (Ultra only) | Ultra / High | Env only | Medium | Matches the "KC V9 blue silver" look at the overview shot |
| Asphalt + road markings | B+P | Bake AO and decals into the road chunk, tiling detail | Detail blend at distance | Albedo, normal, ORM, decal atlas | | 2K | 1K | Low | |
| Vegetation (palms, olive) | B+X | LOD meshes + impostor bake (octahedral or cross cards) | Alpha-test, wind sway in the vertex shader (cheap), dithered LOD fade | Atlas albedo + normal | Alpha-to-coverage when MSAA is on | 3 LODs + impostor | 2 LODs + impostor | Medium | No visible pop; silhouette holds at the overview |
| Water (if required) | S | Mask | Planar or screen-space reflection only on Ultra; else env + normal scroll | normal | | Ultra: planar | env | High (planar) | |
| Neon signage / service labels | S + HTML | Anchors (`ANCHOR_*`) | Emissive mesh + bloom-lite in the tone-map pass; names stay HTML (bilingual) | | Emissive strength | Bloom | Bloom-lite | Low | Neon blue, same style as the Scene 1 city names (standing rule) |
| EV charging effects | S | Path curves / anchors | Animated energy flow along UV (same family as the arc shader) | | Additive, scroll-driven | full | full | Low | |
| Cinematic transitions | S | Matching hand-off frames | Compositor: cloud wipe, dissolve, luma wipe between modules in one context | noise atlas | Render-target blend | full | full | Medium | No black frame, no pop (§16) |

Rule: use **P** whenever the standard PBR result is approved. Use **S** only where glTF cannot express the effect (sun-dependent Earth, atmosphere, dissolves, transitions). Every **S** or **X** material has a named owner module and a program-count budget.

## 11. ARSANN City strategy [V numbers / R plan]

**11.1 What v11 is** (`ARSANN_City_v11_Kingdom_Centre.blend`, 57.1 MB, Cycles, AgX; `results/city_v11_*.json`)

| | v11 |
|---|---|
| Objects / mesh objects / unique meshes / meshes shared by >1 object | 8,064 / 7,768 / 4,318 / **50** |
| Rendered mesh instances | 21,661 |
| **Evaluated triangles** | **273.1 M** (260 M vertices) |
| Horizon olive trees | 11,232 instances × ≈ 19.6 k = **220.5 M (80.8%)** |
| Horizon detail A + B | 3,744 instances, 38.3 M |
| Palms (fruit, trunk, dates, leaves, crown) | ≈ 7.4 M |
| Traffic sedans | 38 × 93,621 = 3.56 M |
| Residential towers / infill / offices | ≈ 2.8 M |
| Kingdom Centre | 258 parts, 0.05 M |
| Materials / images | 165 (mostly simple Principled; ≈ 10 procedural noise) / 85 (mostly packed 2K) |
| Modifiers | 1,854 BEVEL + 1,854 WEIGHTED_NORMAL, 812 SOLIDIFY, 4 ARRAY |

The 57 MB `.blend` size says little about web cost. Triangles, instancing and texture VRAM do. The architecture is a few million triangles. The cost is almost entirely **repeated background vegetation stored as unique full-detail meshes**.

**11.2 Options compared**

| Option | Transfer | Runtime GPU | Streaming | Verdict |
|---|---|---|---|---|
| Single large GLB | Huge, all-or-nothing | Whole city resident | None | ✗ |
| Scene-specific GLBs only | Duplicates shared buildings | Medium | Coarse | ✗ alone |
| Modular GLBs + shared library | Good | Good | Per module | ✓ part of the answer |
| **Spatial chunks + shared instanced library + LODs + camera-path visibility** | Smallest per moment | Only what the path sees | Exact (camera path known) | **✓ Recommended** |
| Separate exterior / interior | — | Interiors resident only near portals | Yes | ✓ part of the answer |

**11.3 Recommended architecture**

1. **Shared library GLB** (`city_lib.glb`): one copy of each repeated item (olive LOD0/1/impostor, palms, cars, street furniture, facade modules) with an ≈ 20–30 material library on trim sheets. Placements live in the chunks as `EXT_mesh_gpu_instancing` transforms, which three.js renders as `InstancedMesh`.
2. **Spatial chunks** along the camera route (grid cells of ≈ 200–300 m, plus interior chunks for the garage and service interiors), each with LOD0/LOD1 and a baked lightmap/AO atlas (fixed daylight).
3. **Overview LOD** (`city_overview.glb`): merged low-poly blocks + impostor vegetation + Kingdom Centre LOD1 + one texture atlas, target ≤ 3 MB. This is what the aerial shot needs.
4. **Visibility from the camera path:** cameras are authored, so for each sampled camera key, compute offline which chunks and LODs are visible (ID-buffer render in Blender or a headless three.js tool). Write `visibility.json` with progress windows per chunk/LOD. At runtime this drives FETCH, WARM, ACTIVE and EVICT; no guesswork.
5. **Progressive descent:** aerial overview (overview LOD) → district (chunks LOD1 + instanced vegetation impostors) → street (LOD0 hero chunks, traffic LOD0 near camera) → interior (garage chunk, exterior evicted). Use dithered LOD cross-fades (screen-door in the shader) to avoid popping.
6. **Lighting:** baked lightmaps and AO for static geometry; real-time sun shadows only inside a tight shadow frustum around the hero car and characters.
7. **Expected order of magnitude** [estimate, validate in Phase 6]: horizon olives become impostors (≈ 22 k tris instead of 220 M), so a street-level frame should land around 0.5–1.5 M visible triangles on desktop.

## 12. Scene-loading architecture [R]

```mermaid
stateDiagram-v2
  [*] --> UNLOADED
  UNLOADED --> FETCHING: inside prefetch window (direction-aware)
  FETCHING --> DECODING: bytes received (HTTP cache)
  DECODING --> GPU_PREP: CPU-ready (meshopt/KTX2 in workers)
  GPU_PREP --> WARMING: buffers and textures uploaded (time-sliced ≤ 4 ms/frame)
  WARMING --> READY: compileAsync + hidden warm render
  READY --> ACTIVE: progress enters the visible range
  ACTIVE --> STANDBY: progress leaves the range
  STANDBY --> ACTIVE: re-enter
  STANDBY --> EVICTED: outside the keep window AND over the memory budget
  EVICTED --> FETCHING: approached again (HTTP cache hit)
  FETCHING --> FAILED: retries exhausted (3, backoff)
  FAILED --> FETCHING: retry on approach
```

- **Poster fallback:** a scene requested ACTIVE but not READY shows its poster and cross-fades to live. This also serves reduced motion and context loss.
- **Windows, expressed in progress units of the whole story** (tuned per scene): prefetch when the scene starts within +0.10 ahead (+0.05 behind when scrolling backwards); warm within +0.04; evict when more than 0.20 away and the resident estimate is over budget.
- **Priority queue:** critical (current) > next in scroll direction > previous > background. At most 4 parallel fetches (2 on Save-Data or slow ECT). Abort or deprioritize when direction flips.
- **Main-thread budget for preparation:** no task over 50 ms. All parsing in workers (KTX2 transcoder and meshopt decoder already run off-thread in three.js). GPU uploads go through `initTexture` and are sliced across frames.
- **Shader warm-up:** `renderer.compileAsync(scene, camera)` (uses `KHR_parallel_shader_compile` where exposed; Chrome exposes it, Safari to be checked at runtime), then one hidden render with every light, shadow and material permutation enabled. Where the extension is missing, warm-up still moves the stall behind the poster or a transition.
- **Caching:** content-hashed file names and `immutable` caching (needs a CDN, §14). Optionally a Service Worker for repeat visits.
- **Failure:** retry with backoff; after 3 failures the scene keeps its poster and the story continues.

**Per-scene plan (current and planned)**

| Scene | Critical assets | Fetch starts | Notes |
|---|---|---|---|
| 1 Earth | GLB 1.2 MB, camera JSON, KTX2 day/night, mask, transcoder | HTML head (already) | Upgrades after the first frame; drop the low tier once upgraded |
| 2 Dive | Shares the desert world | Earth idle, after first interaction | Must be WARM before P_S1 = 0.85 |
| 3 Heritage | Horse + man (rigged, baked straps/rein), sand KTX2 | With Scene 2 | Warm before the cloud wipe |
| 4 Journey (car, road, city entry) | Car interior/exterior or video, road chunk, city overview | Start of Scene 3 | Image sequence stays as the fallback |
| 4b City | `city_lib`, overview, chunks by `visibility.json` | Scene 4 start | Streams by camera path |
| 5 Services (×6) | One module per service + shared library | Each when within the prefetch window | Interiors evicted after use |
| 6–15 | Per-scene manifests | Same rules | Each through §9 before integration |

## 13. Adaptive quality [R]

**Tier selection** uses capability and measurement. It does not use network speed or the user agent; the network decides only *what to download first*. Today the tier depends on NetInfo `downlink` (Safari and Firefox don't expose it, so they always get High) and on pointer type (every phone gets Low) [C].

1. Capability gate: WebGL2; `MAX_TEXTURE_SIZE`; `MAX_SAMPLES`; compressed formats (ASTC/BC7/ETC2); `EXT_color_buffer_half_float`; `KHR_parallel_shader_compile`; `deviceMemory` where present; screen pixels × DPR.
2. Micro-benchmark behind the loader (≤ 400 ms): render the Earth shell and a representative fill-rate pass offscreen at target resolution; time with `EXT_disjoint_timer_query_webgl2` when present, else frame times.
3. **Runtime governor:** over 2 s windows, if p90 frame time > 1.15 × budget for 2 consecutive windows, step down. Step up only if p90 < 0.7 × budget for 10 s. Cooldown 8 s after any change. Never change during a transition. Adjust DPR first (continuous, ±0.1), discrete features second.

| Control | Ultra | High | Balanced | Low |
|---|---|---|---|---|
| DPR cap | 2.0 | 1.75 | 1.5 (phones 2.0 if the GPU benchmark passes) | 1.0–1.25 |
| AA | MSAA 4 on the HDR target | MSAA 2 or SMAA | FXAA in the tone-map pass | none or FXAA |
| HDR target | RGBA16F | RGBA16F | RGBA16F at 0.75 scale or RGBA8 + dither (validate) | RGBA8 |
| Shadows | 2048, soft | 1024 PCF | 1024 hero-only | baked only |
| Textures | UASTC 4K hero | 2–4K | 2K | 1K |
| Geometry | LOD0 | LOD0/1 | LOD1 | LOD1/2 |
| Vegetation | full + LOD0 near | 75% | 50% + impostors | impostors |
| Cloud layers | 3 | 3 | 2 | 1 |
| Glass | transmission (hero) | env + Fresnel | env | flat |
| Post | bloom, grain | bloom-lite | bloom-lite | none |

The mobile Balanced tier must stay premium: same composition, same timing, same copy. Fewer layers, never a different scene.

## 14. Deployment and infrastructure [V facts / R options]

- Production matches commit `34e56c4` (`main`). The `website` checkout does **not** (ARS-001).
- **Static-export limits:** no custom headers (cache, COOP/COEP), no server redirects (JS redirect in `public/index.html`), no image optimization. Acceptable for the app; the binding constraint is **caching and headers for large assets**.
- **GitHub Pages:**
  - `max-age=600` on everything; no `immutable`; gzip only.
  - Soft bandwidth limit of 100 GB/month (GitHub docs). At ≈ 15–40 MB per full visit that is only a few thousand full visits a month.
  - Edge seen from here: Frankfurt. Latency from Saudi Arabia is **not measured** (needs a KSA test location or a user in KSA).
- **No monitoring:** no RUM, no error reporting, no record of context loss.

| Option | Headers / immutable | Brotli | KSA edge | Effort | Note |
|---|---|---|---|---|---|
| A. Keep Pages for HTML/JS; move `/models`, `/textures`, `/frames` to a CDN bucket with hashed names | ✓ (CDN) | ✓ | depends on CDN (verify) | Low | **Recommended first step** |
| B. Cloudflare Pages (+R2 for files > 25 MiB) | ✓ `_headers` | ✓ | Cloudflare lists Saudi PoPs (verify) | Low–Med | Whole site |
| C. Vercel | ✓ | ✓ | verify | Low | Same Next build |
| D. S3 + CloudFront | ✓ | ✓ | verify | Med | Most control |

No migration happens without approval. Also recommended:

- exclude `public/reference`, unused GLBs and textures, and the tool routes from the production export (100 MB down to roughly 25–35 MB);
- fix the font preload base path;
- add lightweight RUM with privacy review: first cinematic frame, long frames > 100 ms, tier, renderer string, context-loss count.

## 15. Performance budgets (proposed — validate on real devices in Phase 0b/5)

| Metric | Desktop High | Desktop Balanced | Mobile Balanced | Mobile Low | Current status [V] |
|---|---|---|---|---|---|
| Frame time p95 / p99 (full pass) | ≤ 16.7 / ≤ 20 ms | ≤ 16.7 / ≤ 20 | ≤ 16.7 / ≤ 25 (60 Hz devices) | ≤ 33.3 / ≤ 40 | Desktop p95 18.3 / p99 19.2 (emu-phone p99 34.3) |
| Frames > 50 ms per full pass | 0 | 0 | ≤ 2 | ≤ 4 | desk 3 (worst **2,029**), emu-phone 5 (worst **2,664**) ✗ |
| Longest frame at a scene boundary | ≤ 50 ms | ≤ 50 | ≤ 100 | ≤ 150 | 2,029 ms ✗ |
| Shader programs compiled while ACTIVE | 0 | 0 | 0 | 0 | 18 (first visit) ✗ |
| Draw calls / frame | ≤ 250 | ≤ 150 | ≤ 120 | ≤ 80 | 7–66 per context ✓ |
| Visible triangles / frame | ≤ 1.5 M | ≤ 0.8 M | ≤ 0.4 M | ≤ 0.2 M | ≤ 0.31 M ✓ |
| Resident GPU memory (est.) | ≤ 500 MB | ≤ 300 | ≤ 200 | ≤ 120 | high ≈ 635 ✗, low ≈ 177 ✓, emu-phone ≈ 127 ✓ |
| Transfer to first interactive Earth frame | ≤ 2.5 MB | ≤ 2.0 | ≤ 1.5 | ≤ 1.2 | 1.55–2.71 MB (phone includes a duplicate) |
| First-entry transfer per scene | ≤ 8 MB | ≤ 5 | ≤ 3 | ≤ 2 | Scene 3 ≈ 13 MB (JPG/PNG) ✗ |
| Scene prep (fetch → READY) | ≤ 3 s at 20 Mbps | | ≤ 5 s at 10 Mbps | | not instrumented |
| First interactive frame (loader gone) | ≤ 3.0 s | ≤ 3.0 | ≤ 3.5 | ≤ 4.0 | 3.8 / 3.9 / 4.6 s ✗ |
| JS heap growth after 3 cycles | ≤ 5 MB | | | | +0.2 MB ✓ |
| CLS during the cinematic | 0 | 0 | 0 | 0 | 0 ✓ |
| WebGL contexts | 1 | 1 | 1 | 1 | 2 (+1 probe) ✗ |

## 16. Testing methodology and acceptance

**Harness** (`docs/audit/2026-11-29/harness/`; run from the `website/` folder so `@playwright/test` resolves):

```bash
node docs/audit/2026-11-29/harness/run.mjs "https://mokhtaruiux-cyber.github.io/arsann-website/en/" desk2x prod_desk2x
```

```bash
node docs/audit/2026-11-29/harness/analyze.mjs docs/audit/2026-11-29/harness/results/prod_desk2x.json
```

Profiles: `desk2x`, `desk1x`, `phone`, `phoneSmall`. Other scripts:

- `prof.mjs`: CPU profile of the desert mount.
- `uncapped.mjs`: vsync-off frame cost per scene.
- `restore.mjs`: reload and loader-swipe behaviour.
- `rotate.mjs`: progress across rotation.
- `layout.mjs`: viewport and overlap sweep.
- `hero2.mjs`: hero animation against the loader.
- `city_*.py`: read-only Blender stats; run `Blender -b <file> --python <script>`, nothing is saved.

Each run reports frame-time percentiles, frames > 34/50 ms, Long Tasks and LoAF with script attribution, shader link stalls, draws and triangles per context, a GPU allocation estimate, heap and DOM metrics, React commits, rAF callbacks per frame, layout shifts and the network waterfall.

**Rules:**

- Report p50, p95 and p99 plus the worst frame, never only the average.
- Record **cold** (first visit, fresh profile) and **warm** runs separately.
- Note the shader-cache state.
- Before/after comparisons use the same profile, URL parameters and machine.

**Visual regression:** 14 progress points (`screens/P*.jpg` is the current baseline at 1728×1117@2×) × {desktop, phone portrait, phone landscape, tablet} × {EN, AR}. Thresholds: SSIM ≥ 0.98 for unchanged scenes; for intended changes, creative sign-off against the approved Blender stills (ΔE2000 median ≤ 3 on the reference frames).

**Real-device matrix** (Phase 0b, required before Phase 1 sign-off):

- iPhone 15/16 Pro (Safari)
- iPhone 12/13 (Safari)
- iPhone SE 2/3 (small screen, Safari)
- iPad (Safari)
- Pixel 7/8 (Chrome)
- Samsung A-series mid-range (Chrome)
- MacBook Air M1 (Safari and Chrome)
- Windows laptop with integrated Intel Iris Xe (Chrome / Edge)
- Desktop Chrome and Safari on this M2 Pro

Capture on each device:

- Screen recordings of the first swipe from the top, with the toolbar collapsing.
- Rotation mid-story.
- A full forward and reverse pass.
- Remote-inspector performance traces (Safari Web Inspector / Chrome remote debugging).
- Context-loss behaviour after 10 cycles.

**What can be tested now vs later**

| Now (desktop Chromium + emulation) | Needs real devices | Needs assets / approvals |
|---|---|---|
| Frame pacing, long tasks, shader stalls, GPU allocation estimate, waterfall, rotation, layout overflow, React commits, heap, visual regression | iOS/Android toolbar gap (M1), pin/overscroll (M2), Safari compile times, Safari restore (M4), thermal throttling, real GPU cost on phones, context-loss thresholds, KSA latency | City web derivative, rigged horse, final service scenes, CDN/hosting, hero-entrance timing, loader timing, tier visual parity |

## 17. Implementation roadmap (each phase needs its gate; "it builds" is not a gate)

| Phase | Scope | Gate (all measured) |
|---|---|---|
| **0** Audit and baseline | This document; consolidate the repo (ARS-001); commit the harness; **0b real-device baseline** (§16) | One canonical branch with every other copy archived; baseline numbers for ≥ 4 real devices recorded here |
| **1** Scroll, animation, mobile viewport | Fixed stage without pin; spacer; progress kept across resize/rotation; one smoothing stage; single frame owner (R3F `frameloop="never"` + ticker; desert driven by the same tick); `lvh` canvas + `svh`/`dvh` UI + safe areas; overscroll; loader → hero hand-off (approval); font preload fix | iPhone + Android recordings show no gap and no pre-scroll; rotation \|Δp\| ≤ 0.005; 1 rAF callback per frame after load; step-response numbers approved by the creative lead; visual diff passes |
| **2** Rendering and scene lifecycle | One renderer; SceneDirector; Earth/Desert/Car as modules; lifecycle + posters; warm-up; render-on-demand; context-loss restore; eviction | 1 WebGL context; 0 programs compiled while ACTIVE on a **cold** first visit; no boundary frame > 50 ms desktop / > 100 ms mid phone; GPU and heap flat across 5 cycles |
| **3** Shader and material standards | Implement the §10 matrix for existing scenes; one tone-mapping pipeline; cloud noise textures; colour parity tests against Blender | ΔE2000 median ≤ 3 at reference frames or written creative sign-off; per-scene program budget met |
| **4** Assets, streaming, GPU prep | gltf-transform pipeline + compression comparison (§9.3); KTX2 for desert/actors; bake halter, eyes, rein and dunes offline; AssetManager + manifests; CDN + immutable (approval) | Per-scene transfer within budget; no main-thread task > 50 ms while streaming; repeat visit served from cache |
| **5** Adaptive quality and mobile | Tiers + governor; DPR policy; device matrix | Each reference device inside its tier budget for a full pass; ≤ 1 tier change per minute; no context loss in 10 cycles on the oldest supported iPhone |
| **6** ARSANN City | Web-derivative script from v11+; library + chunks + LODs + impostors; `visibility.json`; baked lighting; preview MP4 approval first | City shots inside budget on reference devices; visual approval against the Blender preview |
| **7** Remaining scenes and services | Each scene through §9 and the lifecycle | Per-scene gates (same as Phase 6) |
| **8** Cross-device QA and release | Full matrix, RUM live, rollback plan, production deploy | All §15 budgets green on the matrix; RUM shows p95 within budget for one week |

**Low-risk first steps, proposed for approval** (each reversible and measurable): ARS-001, ARS-003, ARS-002 (an uncommitted `compileAsync` change already exists in `website-merge`; measure it cold before keeping it), ARS-009, ARS-017, and the canvas `antialias:false` + high-tier DPR cap from ARS-005 behind a visual diff.

## 18. Issue register

Severity: **Critical** (multi-second user-visible failure or delivery risk) · **High** · **Medium** · **Low** · **Info**. Complexity: S (≤ 1 day) · M (≤ 1 week) · L (> 1 week).

| ID | Sev | Title | Files | Root cause | Evidence | Proposed solution | Expected impact | Cx | Depends | Regression risk | Verify |
|---|---|---|---|---|---|---|---|---|---|---|---|
| ARS-001 | Critical | Three diverging copies; deployed ≠ "active" | repo topology | Work happened in parallel clones and worktrees | [V] §1 | Make `main` canonical; merge `website` untracked work + the `website-merge` WIP + `arsann-website` diffs deliberately; archive the others; protect `main` | Removes the risk of losing work or deploying stale code | M | — | Losing an unmerged edit | `git` diff of all three copies is empty after the merge; deploy SHA = `main` |
| ARS-002 | Critical | Shader compile stalls at scene entry | `Scene03HorseCanvas.tsx`, `HeritageCharacterFinish.ts`, materials with `onBeforeCompile`, shadows | Programs link on first draw inside the scroll | [V] 18 stalls / 2,756 ms; 2,029 ms frame at P 0.335 | WARMING lifecycle stage: `compileAsync` + hidden warm render of every permutation before ACTIVE; fewer permutations | Removes the 2 s freeze | M | ARS-004 (best), works standalone | Low | Cold-cache run: 0 compiles while ACTIVE; boundary frame ≤ 50 ms |
| ARS-003 | Critical | Synchronous actor and world preparation | `Scene03HorseCanvas.tsx` `load()`, `HeritageCharacterFinish.ts:68` (ray grid), `HorseHalter.ts:8`, `finishOrganicGeometry`, `leatherTexture`, `makeDunes`, PMREM | Runtime ray casts, smoothing and procedural geometry on the main thread | [V] 641–750 ms desktop, 2,650 ms at 4× CPU; profile top = ray-triangle tests ≈ 600 ms | Bake halter, eyes, smoothed normals, rein (with the path coordinate), dunes and leather textures offline into GLB/KTX2; runtime only parses and uploads | Removes 0.6–2.7 s freezes during Scene 1 | M | §9 pipeline | Look changes if the bake differs; mitigate with a pixel diff | Profile: no task > 50 ms during the mount |
| ARS-004 | High | Two WebGL contexts, never released | `ExperienceCanvas.tsx`, `Scene03HorseCanvas.tsx`, `Scene01Experience.tsx` (`hasWebGL`) | Scenes built as separate canvases | [V] 2 contexts + probe; 127–635 MB est. | Single renderer + SceneDirector (§7) | Shared shader cache, memory headroom, simpler ordering | L | Phase 1 | Medium: tone-mapping hand-off must look identical | 1 context; visual diff at the seam |
| ARS-005 | High | High-tier render-target cost | `ExperienceCanvas.tsx` (`dpr [1,2]`, `antialias:true`), `EarthScene.tsx` `Composer` (`samples:4`) | MSAA×4 half-float at full DPR 2 + unused default-framebuffer AA | [V] 383 MB RB; 14.1/32.5 ms uncapped | `antialias:false`; DPR cap per tier; MSAA only on Ultra or SMAA/FXAA; measure | Roughly 3–5× lower Earth GPU cost on High (to be measured) | S–M | ARS-006 | Edge quality on the arcs; review | Uncapped Earth ≤ 6 ms on M2 Pro High; visual sign-off |
| ARS-006 | High | Tier choice depends on network and UA | `lib/recon/config.ts` `pickTier`, `ExperienceCanvas.tsx` | `downlink`, `coarse`, `deviceMemory` heuristics | [C]; [V] headless picked Low at "3g" | §13 capability + benchmark + governor | Predictable quality per device | M | ARS-004 | Tier mismatch on some devices | Device matrix |
| ARS-007 | High | Stage sized `100svh` (gap when toolbars hide) | `site.css` `.s01-stage`, canvases | Small-viewport unit used for the full-bleed layer | [C] | Canvas layer `100lvh`; UI layer `100svh`/`dvh`; safe-area padding | No uncovered strip | S | Phase 1 fixed stage | UI under the toolbar; check | iPhone/Android recordings |
| ARS-008 | High | Pin toggling + overscroll (pre-scroll feel) | `ScrollController.tsx`, `site.css` | `pin:true` switches to `fixed` only after scroll begins; no overscroll lock after the loader | [C]; not reproducible in Chromium [V] | Fixed stage + spacer; `overscroll-behavior-y:none`; `touch-action:pan-y` | Earth from the first pixel of scroll | M | — | Scroll-length or anchor changes | iPhone recording: stage never moves |
| ARS-009 | High | Rotation/resize jumps the story | `ScrollController.tsx`, `Scene01Experience.tsx` (`lengths`) | Progress kept as px while lengths are in vh | [V] P 0.200 → 0.433 | Keep normalized progress across refresh | Stable story position | S | — | Low | `rotate.mjs` \|Δp\| ≤ 0.005 |
| ARS-010 | Medium | Hero entrance hidden by the loader | `site.css` (`s01-word-rise`), `ArsannLoader.tsx`, `Scene01Content.tsx` | CSS animation starts at first paint | [V] 360–2,338 ms vs loader exit 3,444 ms | Start the entrance on loader fade (class toggle) | Correct first impression | S | Creative approval | Low | `hero2.mjs`: animations run after the loader |
| ARS-011 | Medium | Double smoothing lag | `ScrollController.tsx` | Lenis + second damper in series | [C] model ≈ 0.25 s to 50% / 0.75 s to 95% | One smoothing stage, tuned against a measured step response | Responsive yet smooth | S | ARS-012 | Feel; needs creative sign-off | Recorded step response |
| ARS-012 | Medium | Multiple rAF loops and render-always | R3F `frameloop="always"`, desert loop, car, Lottie | No frame owner | [V] 3.0–3.8 callbacks/frame; idle renders | Ticker-owned frame + render-on-demand | Lower power, deterministic order | M | ARS-004 | Missed updates if invalidation is incomplete | 1 callback/frame; idle draws = 0 when static |
| ARS-013 | Medium | Low phone render resolution | `Scene03HorseCanvas.tsx:163`, `ExperienceCanvas.tsx` | `pixelRatio 1` on coarse pointers | [C] | Tiered DPR + governor | Sharper mobile image | S | ARS-006 | GPU load on phones | Device matrix |
| ARS-014 | Medium | Uncompressed desert/actor textures | `public/textures/scene03/*.jpg`, `public/models/scene03/*.glb` (PNG) | JPG/PNG decode to RGBA8 | [V] 9.6 MB JPG → ≈ 67 MB VRAM; 2.3 MB PNG in GLB | KTX2 (UASTC normals, ETC1S color/ORM), channel packing | ≈ 4–8× less VRAM; smaller transfer | S | §9 | Compression artefacts; review | VRAM estimate + visual diff |
| ARS-015 | Medium | Over-tessellated procedural rein | `Scene03HorseCanvas.tsx` `makeBraidedRein` | `samples = length×220`, strands at 2× samples × 7 radial | [C] ≈ 80 k tris (≈ 160 k with shadows) of ≈ 300 k | Bake a ≤ 15 k braid + normal map; same dissolve | ≈ half the desert triangles | S–M | ARS-003 | Braid look must match | Visual diff at P 0.58–0.66 |
| ARS-016 | Medium | Preload/format mismatch on slow links | `app/(site)/[lang]/layout.tsx` (`EARTH_PRELOADS`), `ExperienceCanvas.tsx` | Format decided after the preloads | [V] phone downloads KTX2 + WASM and WebP | Decide the format once (inline script) or preload only shared files | −1.2 MB on slow links | S | — | Low | Waterfall |
| ARS-017 | Low | Font preload 404 under base path | `app/(site)/[lang]/layout.tsx` | `/fonts/...` without `asset()` | [V] 404 EN/AR | Use `asset()` | Fonts preloaded as intended | S | — | None | No 404 |
| ARS-018 | Low | Production export ships tools and dead assets | `public/reference`, `scene01_origin.glb`, `scene02/*`, `(tools)` routes | No production/tools split | [V] `out/` 100 MB; tool routes public | Exclude from the production export; separate tools build | Smaller deploys, no public WIP | S | ARS-001 | Tools still needed locally | `out/` size; routes 404 |
| ARS-019 | Medium | Weak caching for large assets | GitHub Pages | Host fixes `max-age=600` | [V] headers | CDN + hashed names + `immutable` (approval) | Fast repeat visits; less bandwidth | M | Approval | Cache busting needs hashed names | Repeat-visit waterfall |
| ARS-020 | Medium | No context-loss recovery | `ExperienceCanvas.tsx`, `Scene03HorseCanvas.tsx` | Loss → whole-page fallback, or unhandled | [C] | Restore handler in the single renderer; re-upload from cache; poster meanwhile | Survives iOS memory pressure | M | ARS-004 | — | `WEBGL_lose_context` test |
| ARS-021 | Low | Loader waits for the Lottie loop end | `ArsannLoader.tsx` | Dismiss only on `loopComplete` | [V] +1.4–1.9 s after Earth ready | Cap the wait (approval) | Earlier first interaction | S | Approval | Brand moment shorter | Loader-gone time |
| ARS-022 | Low | LCP not meaningful | — | Poster under the loader | [V] | Custom metric "first cinematic frame" in RUM | Honest KPI | S | §14 RUM | — | RUM |
| ARS-023 | Info | React and memory are healthy | progress bus | Refs and listeners | [V] 7 commits/pass; +0.2 MB after cycles | Keep the pattern | — | — | — | — | Harness |
| ARS-024 | High | City v11 not web-exportable as is | `scenes/scene-04-the-journey/arsann-city/ARSANN_City_v11_Kingdom_Centre.blend` | Unique full-detail repeats; horizon trees ≈ 19.6 k tris each | [V] 273 M tris; 50 shared meshes | §11 web-derivative pipeline | City feasible on web | L | Phases 2 and 4 | Visual parity of LODs | Phase 6 gate |
| ARS-025 | Medium | Characters not cinema-ready | `public/models/scene03/horse.glb`, `man.glb` | Static AI-style meshes without normals or rig, 1K PNG | [V] 6,478 / 8,016 verts, no normals | Rigged hero characters per §9.2 (the rig is already planned in the status doc) | Close-ups hold up | L | Blender work | Timeline | Close-up review |
| ARS-026 | Medium | Scene 4 as an image sequence | `Scene04Car.tsx`, `public/frames/car` (174 WebP, 8.4 MB) | Chosen to match EEVEE quickly | [C] | Keep as the fallback; decide live 3D (instanced city) vs video for Journey/City in Phase 6 | Unified pipeline | — | Phase 6 | — | Decision record |
| ARS-027 | Low | Low-tier Earth textures kept after the upgrade | `EarthScene.tsx` (texture map) | Disposed only on unmount | [V] 9 vs 7 live textures | Dispose the superseded tier after the upgrade | −10–20 MB | S | — | Flash if disposed too early | GPU estimate |
| ARS-028 | Low | Duplicate/obsolete implementations | `Scene02Dive.tsx`, `components/scene01/*`, `recon/*`, legacy `?v=1`, `scene01Progress` naming | Prototype history | [C] | Remove after ARS-001; rename the progress API | Less confusion for agents | S | ARS-001 | Tools break | Build + tools list |
| ARS-029 | Low | Lint error and tsconfig dist pollution | `(tools)/scene02-dive/page.tsx`, `tsconfig.json` include list | Tool page setState-in-effect; old dist dirs listed | [V] ESLint 1 error | Fix with the tools split | Clean CI | S | — | — | `eslint` clean |
| ARS-030 | Medium | Label layer reads layout in the ticker | `SceneLabels.tsx` | `getBoundingClientRect` every 4th frame | [C]; small measured cost [V] | Cache exclusion rects on resize and font load | Removes forced layout | S | — | — | Layout count during a pass |

## 19. Risks and mitigation

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Single-renderer refactor changes the approved look at the Earth→Dive seam | Medium | High | Golden-frame diffs at 14 points; one change per PR; creative sign-off |
| iOS Safari behaves differently from emulation (compile times, memory, toolbars) | High | High | Phase 0b device baseline before Phase 1 sign-off; keep posters as the universal fallback |
| City derivative loses visual richness | Medium | High | Impostor/LOD review against the Blender preview; keep LOD0 near the camera path |
| Hosting change slips | Medium | Medium | Option A (CDN for assets only) avoids moving the app |
| Credits and time pressure push scenes in before gates | High | High | This plan's NO-GO; per-scene gates; quick wins first |
| Repo consolidation loses unmerged work | Medium | High | Inventory diffs first (§1), merge on a branch, keep the copies read-only until verified |

## 20. Dependencies and ownership (roles)

| Area | Owner role | Needs |
|---|---|---|
| Repo consolidation, CI, hosting | Tech Director | Approval for the CDN/hosting option |
| Scroll/render architecture (Phases 1–2, 5) | WebGL / creative developer | Real devices |
| Materials and shaders (Phase 3) | Technical artist + WebGL developer | Approved Blender reference stills |
| Asset pipeline (Phase 4), City derivative (Phase 6) | Technical artist (Blender) + WebGL developer | Rigged characters, City v11+, camera paths |
| Creative approvals (timing, loader, tiers, looks) | Creative lead / PM | Preview MP4s, visual-diff reports |
| Device QA (Phases 0b, 5, 8) | QA | Device lab (§16) |

## 21. Changelog

- **2026-11-29 v1.0** — First audit. Baseline measured on deployed `34e56c4`. Evidence in `docs/audit/2026-11-29/`. No application code was changed. The local production build used a separate `.next-audit` folder; the `tsconfig.json` edit that Next made during that build was reverted.
