# Phase 0 report — measurements, bottlenecks, priorities

ARS-119 · 2026-12-10 · branch `perf/2026-12-10-phase0`. Nothing in this phase changes what the live site shows.

Every figure here is labelled **measured** or **inferred**:
- **Measured:** a value the browser or the tool reported.
- **Inferred:** a conclusion drawn from measured values.

GPU time is measured only on the Mac. Android Chrome has no GPU timer, so on the vivo GPU cost is always inferred.

Related documents: `ARCHITECTURE.md` (inventory), `PHONE_BENCHMARK_STEPS.md` (procedure), `HOOK_INVESTIGATION.md`, `visual_baseline_manifest.json`.

## 1. Summary

1. **The Mac holds 60 fps everywhere except the desert → car hand-off** (47 fps; both renderers draw at once).
2. **The vivo V23e runs the car scenes (4–8) at 4–13 fps.** The desert runs at 27–34 fps. The Earth runs at a steady 60 fps when nothing loads in the background; it stutters only while the next scenes prepare.
3. **The car scenes on the vivo have three costs that add up:**
   - **Pixels** (measured, relative): about 53–60 % of the frame. MSAA alone is about 49–56 %.
   - **Main-thread draw submission** (measured): about 25–35 ms per frame for 540–870 draw calls.
   - **Geometry** (counts measured, cost inferred): 6–8 M triangles in every view, because the instanced city is never culled.
4. **Freezes come from preparation, not steady drawing** (measured):
   - shader compiles block for 7.8–15 s per visit (this phone has no background shader compiling);
   - the first mirror capture freezes the page for 2.9–5.5 s;
   - hidden warm-ups of the next scene stutter the current one.
5. **Pixel-level fixes alone cannot reach 30 fps in the car scenes on the vivo** (inferred). Even at a very low resolution a car frame takes 51–61 ms. Draw calls and triangles must also come down; that is derived-data work (§7).

## 2. Method

- **Builds:**
  - Diagnostics: `PERF=1`, the live code plus the collector.
  - Visual: `STUDIO=1 PERF=1`, with a frozen ambient clock.
  - Production check: the diagnostics code is absent from the normal export (searched for 7 marker strings: 0 hits).
- **Mac:** M2 Pro (19-core GPU), Chrome with Metal, Playwright (`scripts/perf/phase0-desktop.mjs`).
  - Views: desktop 1512×982 @2, and a 393×851 @2.75 phone-size viewport. The phone-size view is not a phone.
  - 60 Hz vsync, plus uncapped runs.
- **vivo V23e:** Helio G96 / Mali-G57 MC2, 60 Hz.
  - Chrome 158 over the LAN (http), panel `?hud=1`, results uploaded to the Mac.
  - One earlier pair of visits in Brave: load timeline only.
- **Checkpoints:**
  - 16 views defined in each scene's own progress (`bench.ts`), measured for 4 s while the story moves ±0.25 % (a slow scroll).
  - The isolation matrix reloads the page once per switch. It first visits every view, so loading is finished before it measures.
- **Instrumentation cost** (measured):
  - Mac, uncapped: within run-to-run noise (collector on vs off: Earth 0.56 vs 0.59 ms, car 8.1 vs 8.5 ms per frame); the visible panel adds up to about 1 ms.
  - vivo, self-timed: 0.1–0.5 ms per frame at p50.

## 3. Mac results (M2 Pro)

| View | 60 Hz fps | uncapped fps | GPU p50 ms (measured) | Draw calls | Triangles |
|---|---|---|---|---|---|
| Earth (hero / cities / clouds) | 60 | 102–240 | 4.7–10.5 (16.1 under full cloud cover) | 8–66 | 0.1 M |
| Hand-off Earth → desert | 60 | 132 | 13.6–19.3 | 116 | 0.9 M |
| Landing, horse | 60 | 105–133 | 7.9–15.9 | 98–116 | 0.8–0.9 M |
| **Hand-off desert → car** | **47** | **63** | **18.3–35.1** (both renderers) | 1021 | 8.4 M |
| Car drive / overview / garage | 60 | 123–127 | 10.1–12.4 | 807–1054 | 8.0–8.2 M |
| Paid, hardware, ticketless, EV | 60 | 136–155 | 7.5–11.6 | 529–858 | 5.9–8.4 M |

- **Scroll passes** (measured): 59.5–59.6 fps overall.
  - Stalls only at the two renderer hand-offs (worst frames 92–149 ms) and in the landing (fast pass: 51 fps there).
- **5-minute soak** on the city overview: 60 fps in the first and last minute, no slowdown.
- **Load, cold:** globe 1.6 s; desert ready 5.8 s; car build 0.9 s.
- **Memory estimate:** 1.3 GB of GPU memory across the three contexts (allocation estimate).
- **Shaders:** 187 programs, 0.7 s of blocking shader waits.
- **Mac quick matrix** (GPU time, measured):
  - The Earth follows pixels: half resolution −71 %, no composer MSAA −48 %.
  - The desert follows pixels: half resolution −61 %; the cloud deck at the landing −43 %.
  - **The car barely reacts to any switch** (−6 to −17 %). On the Apple GPU the car is not pixel-bound.

### 3.1 Mac full matrix (desktop view; measured GPU time vs the mean of the two baselines)

At 60 Hz every configuration shows 16.7 ms frames (vsync), so only GPU time separates them. The two baselines agree within 1 ms in every view except the horse (9.2 vs 7.4 ms).

| Switch | Earth | Hand-off E→D | Landing | Horse | Hand-off D→C | Car drive | Car overview | Car garage | Paid | EV |
|---|---|---|---|---|---|---|---|---|---|---|
| Baseline GPU, ms | 10.1 | 26.4 | 14.2 | 8.3 | 31.7 | 10.3 | 10.2 | 10.3 | 9.0 | 9.7 |
| Resolution ×0.5 (`res=0.5`) | −72 % | −49 % | −60 % | −49 % | −53 % | −13 % | +13 % | −21 % | −23 % | −28 % |
| Resolution ×0.75 | −24 % | −19 % | −25 % | −9 % | −32 % | −20 % | −19 % | −19 % | −13 % | −15 % |
| Pixel ratio 1 | −61 % | −36 % | −39 % | −25 % | −35 % | −18 % | −16 % | −16 % | +6 % | +52 % |
| Pixel ratio 0.5 | −89 % | −75 % | −77 % | −65 % | −64 % | −32 % | −34 % | −17 % | −5 % | −8 % |
| No shadows | −1 % | +4 % | +15 % | −11 % | −13 % | −7 % | −7 % | −3 % | +3 % | −4 % |
| Shadow map 512 | −11 % | +16 % | −25 % | −15 % | −6 % | −1 % | −1 % | −1 % | −7 % | −1 % |
| No MSAA | −51 % | −7 % | −4 % | +6 % | −24 % | −17 % | −17 % | −14 % | +5 % | +1 % |
| No procedural detail | −5 % | +17 % | +14 % | +7 % | −7 % | −1 % | −2 % | 0 % | +11 % | −3 % |
| No road detail | −2 % | 0 % | −27 % | −14 % | −9 % | −5 % | −9 % | −7 % | −14 % | −7 % |
| No building detail | −16 % | −4 % | −14 % | −10 % | −5 % | −1 % | 0 % | 0 % | −7 % | +2 % |
| No Earth composer (`nopost`) | −59 % | −10 % | −9 % | −4 % | −3 % | 0 % | 0 % | 0 % | +8 % | +2 % |
| No clouds | −20 % | −28 % | −54 % | −13 % | −4 % | −1 % | 0 % | −2 % | −7 % | −1 % |
| No steam, no trails | −14 % | +5 % | −19 % | −10 % | −5 % | −1 % | −1 % | −1 % | −7 % | −1 % |
| No fog, no atmosphere | −15 % | +2 % | −5 % | −7 % | −6 % | −5 % | −4 % | −4 % | +6 % | 0 % |
| No mirror captures | −7 % | +14 % | −26 % | −13 % | −5 % | −1 % | −1 % | −2 % | −7 % | −1 % |
| No environment map | −11 % | −2 % | −19 % | −9 % | +3 % | −4 % | −4 % | −4 % | −8 % | −3 % |
| Hidden renderers skipped | +3 % | −7 % | −6 % | +4 % | −1 % | +1 % | +1 % | 0 % | −6 % | +50 % |
| Culling forced on | +6 % | −7 % | −26 % | −14 % | 0 % | 0 % | 0 % | −1 % | −7 % | +49 % |

**Reading:**
- **Earth:** pixels and the composer (half of it MSAA) are the whole cost.
- **Desert:** pixels, then the cloud deck at the landing (−54 %).
- **Car:** about 10 ms of GPU time that no switch moves by more than a third. Inferred: on this GPU the car's cost is its geometry (about 8 M triangles, about 1000 draws), not its pixels.
- **Noise:** changes of ±15 % in views at 8–15 ms are within run-to-run noise. The +50 % values at EV are single-run outliers.

Mac phone-size view, quick matrix: every view takes 1–15 ms of GPU time, so relative changes are too noisy to rank. It shows that the Mac at phone size is no model for a phone; the vivo results in §4 are the evidence.

## 4. vivo V23e results (Chrome)

### 4.1 Checkpoints, warm visit (HTTP cache)

| View | fps | Typical frame | p95 | Worst | Main thread p95 | Resolution after the automatic drop |
|---|---|---|---|---|---|---|
| Earth, cities | 34 | 17 ms | 85 | 389 | 7 | ×1.5 |
| Hand-off Earth → desert | 29 | 19 | 102 | 256 | 44 | — |
| Landing | 33 | 27 | 50 | 142 | 20 | ×1.0 |
| Horse close-up | 27 | 31 | 72 | 283 | 52 | ×1.0 |
| **Hand-off desert → car** | **7** | 121 | 308 | 684 | 86 | ×1.6 |
| Car drive | 13 | 64 | 217 | 314 | 210 | ×1.4 |
| Car overview | **4** | 106 | 146 | **3174** | 76 | ×1.2 |
| Car garage | 8 | 120 | 287 | 292 | 96 | ×1.0 |
| Paid | 12 | 83 | 156 | 176 | 55 | ×1.0 |
| EV | 11 | 84 | 119 | 201 | 59 | ×1.0 |

The page already lowers its own resolution on phones (`adaptiveDpr`). For the car scenes that drop happened, and frame times were still 64–120 ms.

**Warm restart (Run 5, same views):**
- **Earth, cities: 60 fps** (typical frame 16.7 ms, worst 20 ms), with no hidden draws and no shader links in the window. The 34 fps above was background preparation of the desert, not the Earth itself.
- **Desert:** landing 34 fps, horse 32 fps.
- **Car scenes: 6.5–11 fps**, as before. The overview's worst frame is 952 ms, with 39 shader links (mirror).

### 4.2 Loading and stalls (measured)

| | Chrome, cold | Chrome, warm | Chrome, warm restart (Run 5) | Brave, cold |
|---|---|---|---|---|
| Globe on screen | 3.3 s | 3.7 s | 3.0 s | 4.2 s |
| Desert ready | 22.9 s | 11.8 s | 18.3 s | 17.7 s |
| Car ready | 44.7 s | 38.7 s | 49.2 s | 45.4 s |
| Car geometry build (main thread) | 10.3 s | 8.0 s | 6.2 s | 5.4 s |
| Blocking shader waits, total | 9.9 s | 7.8 s | **4.5 s** | 15.0 s |
| Longest single shader wait | 2.7 s | 2.9 s | 0.7 s | 0.6 s |
| First mirror capture | 2.9 s | 3.1 s | **0.9 s** | 5.5 s |

- **How to read "ready" times:** they are measured from page open while the checkpoint run jumps through the story. A reader who scrolls normally reaches these scenes later, so more of the loading is hidden.
- **Warm restart (Run 5; tab closed and reopened, files from the HTTP cache):**
  - shader waits fall to 4.5 s and the first mirror capture to 0.9 s;
  - the geometry build is still 6.2 s;
  - inferred: Chrome's on-disk shader cache serves part of the compiles on a repeat visit. A first-time visitor never benefits.
- **The 3.2-second freeze in the car overview** (§4.1) is the first mirror capture compiling its shaders. Their timestamps coincide.
- **Background shader compiling** (`KHR_parallel_shader_compile`): not available in either browser on this phone.
- **GPU timer queries:** not available.
- **Memory estimate:** 0.33–0.39 GB.

### 4.3 Isolation matrix (frame time vs baseline; only measurements taken while the page was visible)

| Switch | Hand-off E→D | Landing | Horse | Hand-off D→C | Car drive | Car overview | Car garage | Paid | EV |
|---|---|---|---|---|---|---|---|---|---|
| Baseline (mean of both baseline runs), ms | 29 | 27 | 31 | 191 | 128 | 142 | 143 | 113 | 117 |
| Very low resolution (`dpr=0.5`) | -15 % | -39 % | -46 % | -60 % | -56 % | -60 % | -57 % | -55 % | -53 % |
| No shadows | -14 % | -12 % | -14 % | -4 % | -24 % | -13 % | -26 % | -23 % | -26 % |
| No MSAA | +52 % | -4 % | -6 % | -38 % | -49 % | -55 % | -56 % | -52 % | -50 % |
| No procedural detail | +2 % | -1 % | -3 % | -6 % | +9 % | +23 % | +68 % | +57 % | +61 % |
| No clouds, steam, trails, fog, atmosphere | -12 % | -10 % | -5 % | -13 % | -8 % | +6 % | -2 % | +0 % | +8 % |
| No mirror captures, no environment map | +13 % | -1 % | -1 % | +16 % | -0 % | -26 % | -23 % | -32 % | -37 % |
| Culling forced on (`cull=all`) | +5 % | -0 % | -1 % | -2 % | -4 % | -7 % | -2 % | +11 % | +2 % |

Earth checkpoint left out: its frame times in this matrix are dominated by background loading of the other scenes (varies run to run).

**Reading:**
- **Drift:** the two baselines agree (car frames 127–146 ms vs 127–156 ms), so heat did not drift the results noticeably.
- **Car, pixel cost:** very low resolution −53…−60 %; MSAA off −49…−56 % (these two overlap, they do not add up).
- **Car, other features:** mirror captures + environment map −23…−37 % in the views with mirrors (overview, garage, paid, EV), 0 % in the drive; shadows −13…−26 %; clouds/steam/trails no reliable effect (−8…+8 %).
- **Culling forced on:** no reliable effect, and the triangle count is unchanged (7.7 M). Object culling cannot help, because each instanced mesh spans the whole city. Only splitting the city into cells (§7 E) reduces it.
- **"No procedural detail" is 9–68 % slower in the car scenes.** This is not heat (the closing baseline came back). Main-thread time rose too, and the run had loading gaps. Unexplained so far; to investigate before acting on detail baking.
- **Desert:** pixels −39…−46 % (reaches 60 fps at very low resolution); shadows −12…−14 %; clouds −5…−10 %; MSAA −4…−6 %.
- **Desert → car hand-off:** pixels −60 %, MSAA −38 %.
- **Main thread (`render()`, p50) per car frame:** 23–43 ms; at very low resolution still 23–30 ms. That share is draw submission, independent of pixels.

Raw file: `perf-results/device-runs/2026-12-10T16-42-40-150Z_ANGLE-ARM-Mali-G57-MC2-OpenGL-ES-3-2-.json` (outside git).


### 4.4 Real scrolling (scroll passes through Lenis and the scroll gate; Chrome, warm HTTP cache, new page load)

| Scene | Normal pass (90 s): fps | worst frame | Fast pass (25 s): fps | worst frame |
|---|---|---|---|---|
| Earth | 47 | 408 ms | 52 | 63 ms |
| Landing | 18 | 471 ms | **7** | 693 ms |
| Horse | 26 | 205 ms | 26 | 94 ms |
| Car | 10 | **1078 ms** (at the desert → car hand-off) | 10 | 283 ms |
| Paid | 10 | 395 ms | 10 | 492 ms |
| Hardware | 12 | 234 ms | 11 | 241 ms |
| Ticketless | 10 | 265 ms | 10 | 347 ms |
| EV | 13 | 297 ms | 15 | 192 ms |
| **Whole story** | **18** (70 % of frames dropped) | | **19** | |

**Measured:**
- **Normal pass:** 9.0 s of main-thread blocking (long animation frames) and 173 shader programs linked during the 90 s.
- **Scroll gate:** the story fell 2.0–2.2 s behind the scroll position in total, while scenes loaded.
- **Hidden time:** the page was never hidden during either pass.

**Inferred:** the fast pass has no compile stalls (0 links), because the normal pass had already compiled everything on the same page. The landing's 693 ms frame during the flick is therefore drawing or loading work, not compiling.

### 4.5 Sustained load: 5-minute soak on the car city overview

| Time | fps | Typical frame | p95 |
|---|---|---|---|
| 0–40 s | 7.4–8.8 | 102–116 ms | 182–286 ms |
| 40 s – 5 min | **11.0–11.3** (steady) | 83–86 ms | 104–166 ms |

**Measured:**
- **No heat slowdown within 5 minutes.** The first 40 s are slower while the view settles after loading; after that, the rate stays flat.
- **Frame times are whole multiples of the display interval:** the 84 ms typical frame is 5 × 16.8 ms.
- **JS memory cannot be read here:** Chrome on Android reported a fixed 26.3 MB throughout. Memory growth on the phone therefore cannot be measured with this tool; on the Mac the 5-minute soak showed no growth (JS heap 321 → 189 MB).

### 4.6 Still to run on the vivo

Pending until the owner runs them (steps in `PHONE_BENCHMARK_STEPS.md`):
- Arabic checkpoints.

## 5. Visual baseline

- **Captures:** 64 PNGs (16 checkpoints × desktop/phone × EN/AR), ambient clock frozen at 12 s, Studio build.
- **Storage:** stored outside git in `perf-results/desktop/visual/`. The SHA-256 of each is in `visual_baseline_manifest.json`.
- **Check:** all 64 checked by eye on contact sheets. Each lands on the intended shot.
- **Status:** this is the record of what Phase 0 measured, not a golden reference. The approved golden images are untouched.
- **Known stale data:** `REFERENCE_FRAMES` (used by Studio and the golden harness) is stale (ARCHITECTURE §8.1).

### 5.1 Blender files and approved assets (integrity)

**Result: Phase 0 changed no Blender file.**

- **Scope:** SHA-256 of all 68 Blender files under `~/ARSANN` (outside `_backups/`), taken on 2026-12-10 at 19:10, after all Phase 0 work.
  - Recorded in `blender_checksums_after_phase0.sha256` (here) and in `_backups/2026-12-10-phase0/`.
- **Timing:** no Blender file was written after this session started (16:44). The newest are the Scene 05 services work file and its backup, saved at 01:22 and 01:46 that morning. This is the one work copy the Blender production team may save (HANDOFF_2026-12-07).
- **Against earlier records:**

| Record | Unchanged | Changed |
|---|---|---|
| 6 Dec city gate (14 files) | 14 | 0 |
| 5 Dec full record (65 files) | 64 | `ARSANN_City_v11_car_work.blend`, last written 6 Dec 03:04 (car work copy, Blender production) |
| 29 Nov baseline (58 still present) | 57 | `ARSANN_City_v11_Kingdom_Centre.blend`, last written 30 Nov 23:04, already recorded in the 5 Dec audit |

- **GLBs and textures:** Phase 0 did not modify any. All its code changes are in `src/lib/perf/`, `scripts/perf/`, and a few guarded lines in the renderers and the engine and Studio helpers (inert in normal builds).

## 6. Ranked bottlenecks per scene (vivo first)

| # | Scene | Bottleneck | Evidence | Kind |
|---|---|---|---|---|
| 1 | Car 4–8 | Pixel cost; MSAA alone about half the frame | very low resolution −53…−60 %; MSAA off −49…−56 % | measured (relative) |
| 2 | Car 4–8 | Main-thread draw submission, 540–870 draw calls | `render()` 25–35 ms p50 even at very low resolution | measured |
| 3 | Car 4–8 | Geometry: 6–8 M triangles in every view; instanced city drawn whole (`frustumCulled = false`, `carScene.ts:877`) | counts measured; at very low resolution frames 51–61 ms against 28–35 ms of main thread | counts measured, GPU share inferred |
| 4 | Car hand-off | Desert and car drawn together during the cross-fade | vivo 7 fps; Mac 47 fps | measured |
| 5 | All | Shader compiles block the main thread; no background compiling on this phone | 7.8–15 s of waits per visit; single waits up to 2.9 s | measured |
| 6 | Car overview | First mirror capture | 2.9–5.5 s freeze | measured |
| 7 | Earth, horse | Hidden warm-up of the next renderer during the current scene; car keeps drawing hidden after a visit | Earth: 50 hidden desert draws + 31 shader links in the stutter window; Mac horse: 59 hidden car draws, single draws up to 1.6 s; vivo matrix: 74 hidden car draws at the Earth | measured |
| 8 | Car 4–8 | Mirror captures + environment map (views with mirrors) | −23…−37 % | measured |
| 8b | Car 4–8 | Shadows | −13…−26 % | measured |
| 9 | Desert | Pixel cost (already at ×1.0) | very low resolution → 60 fps (−39…−46 %); shadows −12…−14 % | measured |
| 10 | Load | Car geometry built on the main thread | 8–10 s | measured |
| 11 | Car | Phones ask for a higher pixel ratio (1.6) than desktop (1.5) | code | measured |

## 7. Priority matrix

Impact is for the vivo. Visual risk: **none** = identical output; **owner** = needs a visual sign-off.

| Candidate | Fixes | Expected impact | Engineering risk | Visual risk |
|---|---|---|---|---|
| A. Never draw a hidden renderer except in a scheduled warm-up; run warm-ups only under covers or at rest | #7 | removes stutter in Earth and horse | low | none |
| B. Shader preparation behind the loader and covers, in small slices; compile the mirror variants with the rest | #5, #6 | removes multi-second freezes | medium | none |
| C. Hand-off: show a still of the last desert frame during the cross-fade instead of drawing both | #4 | 7 → car-scene rate at the hand-off | low | none, if the still is pixel-identical; to verify |
| D. Device-tier pixel budget: governor picks pixel ratio, MSAA or a cheaper AA, and a 60 or locked-30 target | #1, #9, #11 | about 2× in the car, desert to 60 | medium | owner (edge softness) |
| E. Spatial cells for the instanced city (derived bounds data, built from the approved GLB, stored separately) + per-shot visibility | #3, #2 | far fewer triangles and draw calls per view | medium | none |
| F. Merge static meshes per material (derived runtime asset) | #2 | draw calls from 540–870 down to an estimated 100–200 | medium | none |
| G. Static shadows as derived textures; live shadows only for moving cars and people | #8b | −13…−26 % | medium–high | owner |
| I. Mirror reflections captured once (loading or covers) instead of re-captured | #6, #8 | −23…−37 % in mirror views, no freeze mid-scene | low–medium | owner, if the reflected scene moves |
| H. Car geometry built in a worker, or a pre-built binary layout | #10 | shorter load, no main-thread freeze | medium | none |

## 8. Roadmap (replaces the phase order in master plan §30 only where noted)

1. **Phase 1, no visual change:** A, B, C, H (and I where the reflected scene is static).
   - Exit test: on the vivo, no frame over 100 ms in normal and fast passes, outside covered loading.
2. **Phase 2, quality governor:** D, with a per-device preset and an owner visual sign-off per tier.
   - Exit test: desert ≥ 55 fps; car scenes at a stable 30 on the vivo once Phase 3 lands.
3. **Phase 3, derived runtime data:** E, F, then G.
   - Each item is built from the approved GLBs into separate, reversible files, measured before and after, and keeps Ultra on capable devices.
   - Blender sources stay untouched.
4. **Unchanged and still deferred:** Lite mode; renderer consolidation.

The 30 fps vivo target for the car scenes depends on Phase 3: Phase 2 alone is expected to reach about 18 fps (from the very-low-resolution test).

## 9. Owner decisions

1. **MSAA on weak GPUs:** off, with a cheaper edge filter? This is a visible edge change and needs a side-by-side review.
2. **Frame-rate target on vivo-class phones:** lock at 30 fps, with a pixel-ratio floor around 1.0?
3. **Derived runtime data:** approve the specific list (city cells and visibility, merged meshes, baked static shadows).
4. **Mirror reflection:** is a capture made once during loading acceptable if the reflected scene is static? Reflections of moving cars would then be fixed.
5. **Tooling fix:** `REFERENCE_FRAMES` to scene-local values. No visual change.
6. **design-drift plugin:** have the path-quoting fix made upstream or by reinstall (see `HOOK_INVESTIGATION.md`).
