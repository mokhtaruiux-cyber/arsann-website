# Phase 1 report: shader stalls, hidden rendering, hand-off, geometry worker, persistent parking world (ARS-120)

Date: 2026-12-10. Branch `perf/2026-12-10-phase1` (from Phase 0 `3bf0a75`). Local commits only: nothing pushed or deployed.

Related documents:

- [ARCHITECTURE_MAP.md](ARCHITECTURE_MAP.md): current vs proposed car and parking world;
- [ROLLBACK.md](ROLLBACK.md): switches and reverts;
- [INTEGRITY_LOG.md](INTEGRITY_LOG.md): asset checks;
- [PHONE_STEPS_PHASE1.md](PHONE_STEPS_PHASE1.md): vivo runs.

## 1. Status

| # | Change (authorised Phase 1 item) | Switch (default) | Mac result | vivo V23e |
|---|---|---|---|---|
| 1 | Shader programs compiled one per task, pipelined, on devices without `KHR_parallel_shader_compile` | `serialcompile` (**off** since vivo run A) | longest wait 91–115 → 67–73 ms; total waits +0.25 s (emulated, §3.1) | **worse**: total shader waits 3.6–4.4 → 10.8–23 s (§3.5) |
| 2 | No car GPU work while the Earth is on screen (warm-up, build, compiles, mirror capture pause) | `earthgate` (**off** since vivo run B) | 0 car frames and 0 links at the Earth (was 55 and 37) | **deadlock** with the scroll gate: car ready at 101 s instead of 13 s (§3.5) |
| 3 | Desert keeps its last frame during the 8 % car cross-fade | `handoff` (on) | hand-off view 47 → 60 fps, p95 23.5 → 17.3 ms | hand-off 7.5–8.2 → 10.3–11.8 fps; desert frames ≈30 → 0 (§3.5) |
| 4 | Car merged batches built in the decode worker (byte-identical) | `workerbuild` (on) | main-thread placing 393 → 28 ms; first car view 1.49 → 1.09 s; byte-identical | placing ≈2.0 → 0.15 s; car build ≈5.9 → 2.5 s; first car view 13–16 → 10.8 s (§3.5) |
| 5 | Persistent world: investigated; precomputed visibility (PVS) proof of concept | `pvs` (**off**) | car views pixel-identical; draw calls −23…−79 %, triangles −16…−62 %; see §4.1 | **car views 1.4–3.6× faster** (garage 7 → 20 fps, EV 7–8 → 24 fps); pixel-identical in portrait (§3.5 Run D2) |

Switches: `?p1=off` turns everything off, `?p1=-name` one change, `?p1=+pvs` the experiment ([ROLLBACK.md](ROLLBACK.md)).

## 2. Method

Measurement:

- Same diagnostics build for both sides of every comparison. Only the `?p1=` switch differs.
- Mac: MacBook Pro, Chrome, Metal, 1512×982 at 2×. Each run is a fresh browser profile, so it is cold for files and shaders.
- Phase 0 procedures and checkpoints (`scripts/perf/phase0-desktop.mjs`).
- Mac runs with `?perf=noparallelext` hide `KHR_parallel_shader_compile`. Chrome then compiles shaders the way the vivo does, synchronously at first use.
  - This reproduces the mechanism, not the vivo's speed: the Mac links a program in about 5–20 ms, the vivo in tens to hundreds.

Visual equivalence:

- Items 2 to 4 change no pixel by construction:
  - items 2 and 4 change when work happens or where it runs;
  - item 4's output is byte-identical (digest).
- Item 3 holds a frame the desert has already drawn.
- Item 5 is off by default. It is checked against frozen-ambient golden frames (§5).

## 3. Results on the Mac

Raw files: `perf-results/phase1/b2…b5/` (not committed; summaries here).

### 3.1 Item 1: shader programs one per task (Mac with `KHR_parallel_shader_compile` hidden)

Two cold runs each, test build 3, quick checkpoints:

| | Phase 1 off (batched `compileAsync`) | Phase 1 on (one program per task, flushed, linked in the next task) |
|---|---|---|
| Longest single shader wait | 91 / 115 ms | **67 / 73 ms** |
| Car build steps over 30 ms | 2 (warm step 34–35 ms, first mirror face 32–33 ms) | **0** |
| Total time blocked on shader links | 0.61 / 0.63 s | 0.83 / 0.90 s |
| Car compile phase (wall time) | 0.23 s (issues only; the links happen later, in frames) | 1.90 / 1.94 s (spread over ~190 tasks) |
| Car first view ready | 1.52 / 1.56 s | 2.75 / 2.78 s |

Reading:

- The change trades one long wait for many short ones.
- The total blocked time is a little higher, because each link is waited for right away instead of overlapping other work.
- The first car view is ready later on this emulated path. It is prepared during the horse walk, before the reader reaches the car.
- The Mac links a program in about 5–20 ms, so the batched path only ever stalled about 0.1 s here. The vivo's batched path stalled 1–3 s (Phase 0: compile 1.05 s, first mirror face 2.9 s, longest wait 2.7 s). Item 1 is aimed at that.
- **The vivo result decides** (phone run A).

Two earlier versions were measured and rejected (test builds 1 and 2):

1. One program per task with an immediate link: total waits 1.35 s.
2. Pipelined, but without flushing: 1.29 s. Chrome held each compile in the page's command buffer until the next blocking query, so the GPU process never compiled ahead.

On the real Mac path (extension present) item 1 is inactive:

- links 185 vs 186;
- longest wait 81 vs 90 ms;
- the same compile timing.

### 3.2 Item 2: no car GPU work while the Earth is on screen

"Earth return" run: the car starts loading during the horse walk. The page jumps back to the Earth the moment the car scene is built and measures the Earth for 8 s.

| At the Earth | Phase 1 off | Phase 1 on |
|---|---|---|
| Car frames drawn behind the Earth | 55 | **0** |
| Shader programs linked | 37 | **0** |
| Worst frame | 37.5 ms | **20.3 ms** |

The car's remaining preparation continues as soon as the Earth scrolls away.

### 3.3 Item 3: the desert holds its frame during the car cross-fade

Hand-off checkpoint (car fading in over the desert), quick checkpoints, test builds 1–3:

| Hand-off view | Phase 1 off | Phase 1 on |
|---|---|---|
| Frame rate | 47–48 fps | **60 fps** |
| p95 frame time | 22.6–23.6 ms | **17.3–17.7 ms** |
| Desert frames drawn | 192–194 | **0** |
| Car GPU time p50 (no longer sharing the GPU) | 19.3 ms | 11.0 ms |

Bug found and fixed in the visual check:

- After a jump straight from the horse to the hand-off, the desert held the frame drawn at the horse view.
- The hold now starts only after the desert has drawn a frame at its current story position.
- Re-verified in §5.

### 3.4 Item 4: car geometry merged in the decode worker

| Test build 3, real Mac path | `?p1=-workerbuild` (main thread, as before) | worker |
|---|---|---|
| Main-thread time: placing copies | 393 ms | **28 ms** |
| Main-thread time: merging (includes bounding spheres) | 180 ms | **100 ms** |
| Stage-1 build, wall time | 0.90 s | **0.47 s** |
| Car first view ready | 1.49 s | **1.09 s** |
| All car stages and mirrors done | 2.94 s | **2.38 s** |
| Digest of every merged batch (`?perf=digest=1`) | `911fe5f2` | `911fe5f2` (identical bytes) |

On the vivo the same work was about 6 s of the build (Phase 0, Run 5: build 6.2 s) while the horse walk played at 32 fps. Phone run A measures what moving it off the main thread gives there.

### 3.5 vivo V23e results (Chrome 158, Android 13, Mali-G57 MC2, unplugged)

Raw files: `perf-results/device-runs/2026-12-10T20-*` (not committed).

**Run A: first visit in Incognito (cold), quick checkpoints, Phase 1 off / on / on / off.**

The two later runs were saved during their last checkpoint (the tab was closed early). They lack three car views; their load and shader figures are complete.

| | Phase 1 off (×2) | Phase 1 on, item 1 included (×2) |
|---|---|---|
| Total shader link waits | 3.6 / 4.4 s | **23.0 / 10.8 s** |
| Longest single wait | 719 / 526 ms | 529 / 507 ms |
| Car compile phase | 0.85 / 1.1 s | 10.1 / 5.7 s |
| Car first view ready | 16.3 / 13.1 s | 19.8 / 16.2 s |
| Car build (wall) | 5.6 / 6.1 s | 2.6 / 2.5 s |
| Main thread: placing / merging | 2.09 / 1.96 s · 0.93 / 0.95 s | 0.17 / 0.14 s · 0.41 / 0.40 s |
| Hand-off checkpoint | 7.5 / 8.2 fps, desert drawn 29 / 32 frames | 10.3 / 11.8 fps, desert 0 frames |

**Item 1 is worse on the vivo.**

- Waiting for each link before issuing the next removed the overlap that the batched path had.
- On this GPU, Chrome links a program in 100–580 ms in the GPU process.
- The main thread then waited for every link in turn.
- Item 1 is off by default since `fa3fef5`. The code stays behind `?p1=+serialcompile`.

**Items 3 and 4 work as on the Mac.**

**Run B: going back to the Earth (pass reverse, normal tab), Phase 1 off vs on.**

The pass jumps to the end and waits for the car, then scrolls back to the Earth in 90 s.

- With item 2 on, the car was ready only at 101 s (off: 13.4 s), although the desert was ready at 12.5 s.
- Cause: the pass was started at about 5 s, before the desert was ready. The scroll gate (ARS-116) parked the story at the end of the Earth, where item 2 holds the car's whole preparation.
- Nothing scrolled again, so both waited until the benchmark's 90 s limit broke the hold.
- A reader who scrolls again would release it. Still, item 2 holds more than GPU work, so the car's preparation no longer overlaps the time spent on the Earth.
- Neither run A nor run B showed a better Earth frame rate with item 2.
- Item 2 is off by default since `8e991ee` (`?p1=+earthgate`).
- A narrower version would need its own measurement first: GPU work only, released while the scroll gate holds.

**Checkpoint pair, normal tab, new defaults (items 3 and 4 on) vs off**, one run each (the panel's checkpoint button was used by mistake for the first run B; kept as an extra comparison):

| | Phase 1 off | Phase 1 (items 3, 4) |
|---|---|---|
| Car first view / fully ready | 16.0 / 30.6 s | **10.8 / 23.3 s** |
| Car build (wall) | 5.6 s | **2.7 s** |
| Shader waits | 4.2 s | 4.3 s |
| Hand-off | 8.0 fps, waited 11.0 s for the car | **10.0 fps, waited 6.0 s** |
| Drive / garage / paid | 11.1 / 8.1 / 9.7 fps | 15.1 / 10.4 / 12.2 fps (single run) |

**Run C: scrolling the whole story, Phase 1 (items 3, 4) vs off.**

- Normal tab, remote-controlled over wireless debugging (`&rc=1` in the URL).
- Order on, off, off, on (ABBA).
- Pass normal is a calm 90 s read; pass fast is a 25 s flick-through.

| Pass normal | on (run 1) | off (run 2) | off (run 3) | on (run 4) |
|---|---|---|---|---|
| Story held behind the scroll | 6.6 s | 28.0 s | 14.4 s | 13.0 s |
| Car first view ready | 15.6 s | 29.7 s | 33.0 s | 22.5 s |
| Car fully ready | 28.3 s | 63.7 s | 55.0 s | 37.6 s |
| Car build (wall, sharing the main thread with the Earth and desert) | 3.7 s | 21.2 s | 24.3 s | 14.9 s |
| Shader link waits | 6.4 s | 10.4 s | 6.9 s | 6.3 s |

Reading:

- With items 3 and 4 the car is ready about twice as early during a calm read.
- On average the reader is held at the hand-off half as long: 9.8 s vs 21.2 s.
- Per-scene frame rates in the passes are not comparable between the arms. Without Phase 1 the story spent longer held at the hand-off, drawing only the desert (413–420 desert frames), which flatters its overall and "car" figures (16.6–18.4 vs 14.7–15.3 fps overall).
- Pass fast: the same on and off (16.1–17.4 fps overall, held 0.8–4.2 s). The car was already loaded from the preceding normal pass.

**Run D: precomputed visibility (item 5), quick checkpoints, order on, off, off, on.**

- The table is applied only once the car world has fully loaded.
- In these runs the first car views were often measured before that, so they compare loading states, not the table. In one default run the garage had 511 draw calls; in another, measured after the later chapters had joined, it had 1189.
- Views measured with the table active:
  - **EV:** 23.6 / 18.3 fps vs 11.8 / 9.7 fps without, with draw calls 140 vs 596 and main-thread submit 11–20 vs 45 ms;
  - **paid** (run 4): 16.8 fps, 303 calls, vs 9.7–10.2 fps and 539 calls.
- A clean comparison with the car fully loaded before measuring follows (Run D2).

**Run D2: precomputed visibility with the car world fully loaded.** Each run waits for the full load (25–29 s), then runs the quick checkpoints. Order off, on, on, off; the shader cache is warm, so there are 0 links during the car views.

| vivo car view | without table: fps (p95) | with table: fps (p95) | draw calls | triangles | main-thread submit p50 |
|---|---|---|---|---|---|
| hand-off | 7.0 / 6.5 (206 / 249 ms) | **10.1 / 9.6** (180 / 197 ms) | 743 → 409 | 7.0 → 5.4 M | 55 → 37 ms |
| drive | 8.3 / 8.4 (233 / 235) | **13.8 / 13.4** (130 / 154) | 741 → 415 | 7.2 → 5.7 M | 47 → 36 ms |
| overview | 6.8 / 6.8 (290 / 272) | **11.0 / 9.7** (106 / 127) | 865 → 694 | 7.7 → 6.6 M | 59 → 46 ms |
| garage | 6.7 / 7.1 (313 / 298) | **20.7 / 19.4** (85 / 100) | 687 → 167 | 7.9 → 3.1 M | 51 → 17–24 ms |
| paid | 8.4 / 8.9 (233 / 224) | **17.0 / 17.2** (104 / 95) | 539 → 302 | 6.3 → 4.9 M | 41 → 22–28 ms |
| EV | 6.6 / 8.1 (212 / 239) | **24.7 / 23.6** (45 / 64) | 595 → 140 | 7.1 → 2.8 M | 49–63 → 20 ms |

With the car fully loaded, the table raises every car view on the vivo:

- by 1.4–1.6× in the hand-off, drive and overview;
- by 2–3.6× in the garage, paid and EV.

p95 frame times fall by 30–80 %. This is the largest gain measured in Phase 1, and it changes no pixel. The views are still under the 30 fps target; the remaining cost is pixels and MSAA (Phase 0), for the quality-governor phase.

**Phone-shaped golden frames** (Mac, 393×851, pixel ratio 2.75, EN and AR, table on vs off):

- the 7 car views and the 4 Earth views are pixel-identical;
- only the desert views differ, as between any two runs (§5.1).

The 16:9 table therefore holds for portrait screens, as designed: a narrower screen keeps the height and sees a subset of the 16:9 view.

**Soak, 5 min on the city overview with the table on:** 9.4–11.6 fps in every 10 s window (first minute 10.5, last minute 11.3), JS heap 24.8 MB throughout. Phase 0 held 11 fps there without the table. On the Mac the table removes the fewest draws at the overview (−23 %).

**Arabic:** quick checkpoints, Phase 1 defaults. No errors. Frame rates match English:

- Earth to horse: 21–28 fps;
- hand-off, paid and EV: 11–12 fps.

The file was saved during the last checkpoint, so it lacks three car views. Arabic visual equivalence is covered on the Mac (§5.1).

## 4. Persistent parking world and PVS proof of concept

See [ARCHITECTURE_MAP.md](ARCHITECTURE_MAP.md).

**Finding:** the parking chapters (Scenes 04–08) are already one persistent level:

- one renderer, one scene graph, one camera;
- shared materials, programs, textures, environment and mirror captures;
- 0 shader links at chapter changes;
- 0 duplicated geometry.

A new persistent-world container would remove nothing. The measurable remaining waste is geometry hidden behind nearer geometry: 27–71 % of the triangles drawn at each car view.

### 4.1 Precomputed visibility (PVS) proof of concept (`?p1=+pvs`, off by default)

How the table is made:

- offline on the Mac, from the diagnostics build, with occlusion queries;
- one sample every half film frame: 2399 samples, 2457 objects;
- 16:9 frustum, 3840×2160 query target;
- `scripts/perf/phase0-desktop.mjs <build> pvs`, about 110 s.

What it holds and how it is used:

- 1334 objects are never visible along the film. The table stores, per object, the film ranges where it can be seen.
- At run time the car hides the objects marked hidden at the current frame (±1 sample). It never hides moving or switched pieces or anything that casts shadows.
- Size: 152 KB as JSON, 41 KB gzipped. It is a derived file kept outside the repository (`perf-results/phase1/b5/pvs/pvs-car.json`, SHA-256 `7c5090205bb8…`) and copied into the test builds only.

The first table (2560×1440 target, no depth bias) hid a few small details, 17–35 pixels in the drive, overview and ticketless views. The final table uses a finer target and pulls the queries slightly towards the camera, so a piece lying on a surface counts as seen. With it, every car view is pixel-identical (§5).

Mac, test build 4, same build with and without `?p1=+pvs`:

| Car view | Draw calls | Triangles | Main-thread submit p50 | GPU time p50 (timer query) |
|---|---|---|---|---|
| hand-off | 1021 → 472 | 8.45 → 6.37 M | 7.7 → 6.6 ms | 13.2 → 11.8 ms |
| drive | 963 → 503 | 8.19 → 6.72 M | 7.0 → 6.1 ms | 12.2 → 11.1 ms |
| overview | 1054 → 810 | 7.99 → 6.68 M | 7.1 → 6.5 ms | 12.4 → 11.7 ms |
| garage | 807 → 169 | 8.12 → 3.06 M | 6.9 → 1.7–4.6 ms | 12.5 → 8.6 ms |
| paid | 653 → 351 | 6.67 → 5.14 M | 5.7 → 1.8 ms | 10.0 → 8.7 ms |
| EV | 745 → 164 | 7.68 → 3.13 M | 6.4 → 1.5 ms | 11.7 → 7.7 ms |

Frame rate on the Mac:

- **At 60 Hz:** 60 fps both ways; the Mac already holds 60 in every car view.
- **Uncapped (vsync off), two runs each:**
  - hand-off 107 → 126 fps, drive 126 → 144, overview 123 → 133; p95 and p99 better in each;
  - garage 127 → 192 fps in one run.
- **Uncapped, the cheapest views** (garage in one run, paid and EV in both): the frames alternate between about 3 ms and 21 ms.
  - Frame-rate figures there are not valid.
  - The main thread then finishes in 2 ms, far ahead of the GPU, and Chrome without vsync throttles it in bursts.
  - Their GPU and main-thread costs are lower than without the table.

What decides: the vivo, where the car is limited by draw submission (23–43 ms per frame) and pixels (Phase 0). Phone run D measures it.

## 5. Visual and asset integrity

### 5.1 Golden frames, Arabic and English

Method:

- the diagnostics Studio build (test build 4), 16 story checkpoints at 1512×982, pixel ratio 2, ambient motion frozen;
- `scripts/perf/pixel-diff.mjs` compares every pixel;
- four runs per language: Phase 1 off; Phase 1 on, twice (to measure run-to-run noise); Phase 1 on + PVS.

Results:

| Views | Phase 1 off vs on | on vs on (noise) | on vs on + PVS |
|---|---|---|---|
| Car: drive, overview, garage, paid, hardware, ticketless, EV (7) | identical, except Arabic garage (below) | identical | **identical** (EN and AR) |
| Earth: hero, cities, clouds; Earth → desert hand-off | identical or ≤ 0.002 % (EN cities 0.18 % with PVS, which does not touch the Earth) | same noise | same noise |
| Landing, horse wide, close, rein | 0.3–19 % | 0.7–16 % | 1–18 % |
| Desert → car hand-off | 38–39 % | 15–29 % | 21–24 % |

How to read it:

- **Car views:** the PVS run equals the Phase 1 run in every pixel, in both languages. It hides nothing that can be seen.
- **Arabic garage, Phase 1 off vs on:**
  - 5.5 % of pixels differ by 1 level out of 255, invisible;
  - 1168 pixels differ by up to 19 levels, all inside the Arabic subtitle line (an HTML text overlay);
  - the two Phase 1 runs and the PVS run are identical to each other there.

  Test build 3 showed the same pattern in the Arabic ticketless view instead, so it is run noise in the Arabic text overlay, not a render change.
- **Desert views:** the desert's walk cycle and clouds are not frozen by the ambient freeze, so two identical runs already differ by up to 29 %. Item 3 can only be judged by eye there.
  - The four hand-off frames, Phase 1 off and on, show the same composition: the same desert pose and position under the same car frame.
  - Test build 3 had shown a desert frame from the wrong position (98 % different) after a jump from the horse. The fix in `b5afcec` removed it.

Screens: `perf-results/phase1/b5/visual/desk_{en,ar}{_p1off,_on1,,_p1_pvs}/` (not committed).

### 5.2 Asset integrity

[INTEGRITY_LOG.md](INTEGRITY_LOG.md), against the Phase 1 baseline of 2376 files: Blender files, GLB and KTX2, everything in `public/`, media.

| Check | When | Result |
|---|---|---|
| M0 | baseline, before any Phase 1 code | PASS |
| M1 | items 1–4 implemented, PVS written, before commit | PASS: 2376 unchanged |
| M2 | after all commits, Mac benchmarks, visual runs and the phone build | PASS: 2376 unchanged, 0 new timestamps |
| M3 | after the vivo runs, the default changes (`fa3fef5`, `8e991ee`), the parser fix and the portrait golden frames | PASS: 2376 unchanged, 0 new timestamps |
| M4 | merge candidate: items 1–2 removed, the visibility table added to `public/data/` | PASS: 2376 unchanged, 0 new timestamps; 1 new file, `public/data/pvs-car.json` (expected) |

No Phase 1 commit touches a `.blend`, a GLB, a texture or `public/`. The PVS table and every benchmark output live outside the asset folders.

## 6. Commits

Branch `perf/2026-12-10-phase1`, from Phase 0 `3bf0a75`. Local only. Each change is its own commit and can be reverted alone ([ROLLBACK.md](ROLLBACK.md) §3).

| Commit | Change | Runtime effect in a normal build |
|---|---|---|
| `d203b65` | asset integrity baseline (2376 files) and the verification script | none |
| `424f0c8` | car-world visibility audit: stable object ids, occlusion queries, runner task | none (diagnostics builds only) |
| `7f78f05` | item 1: one shader program per task without background compiling; the `?p1=` switches; `?perf=noparallelext` (diagnostics) | only on GPUs without `KHR_parallel_shader_compile` |
| `d349ad2` | item 2: car warm-up, build and mirror capture wait while the Earth is on screen | yes |
| `b5afcec` | item 3: the desert holds its frame during the car cross-fade | yes |
| `196f731` | item 4: car merged batches built in the decode worker | yes (byte-identical output) |
| `7d2e4dd` | item 5: precomputed visibility, proof of concept | none (off by default; the table is not in `public/`) |
| `eeae8af` | runner tasks, pixel diff, architecture map, rollback, phone steps, integrity M1 | none |
| `a9b32c9` | report, master plan §30.2, integrity M2 | none |
| `fa3fef5` | item 1 off by default (vivo run A) | item 1 inactive unless `?p1=+serialcompile` |
| `8e991ee` | item 2 off by default (vivo pass reverse) | item 2 inactive unless `?p1=+earthgate` |
| `af05533` | a `+` typed in the address bar works in `?p1=` | switches only |

Each item's state was typechecked on its own (a scratch copy per commit: clean at HEAD and after each of items 1–5).

## 7. Owner decisions

Nothing here is merged or deployed. Each decision below is needed before a merge to `main`.

**2026-12-11:** the owner asked for a merge candidate with items 3 and 4 and the visibility table on, and items 1 and 2 removed. It is prepared locally as `candidate/2026-12-10-phase1` (§8). Decision 1 (the hand-off idle pause) is still the owner's check on the page, and a merge to `main` still needs the owner's approval.

1. **Item 3, hand-off hold (on).** During the 8 % cross-fade the desert shows one held frame, so its idle motion pauses under the fading-in car: the horse's walk cycle, the drifting clouds and the footprints. Its scroll-driven motion is already complete at that point.
   - vivo: hand-off 7.5–8.2 → 10.3–11.8 fps.
   - Please check it on the page by scrolling slowly from the horse to the car. `?p1=-handoff` restores the old behaviour.
2. **Item 4, car geometry in the worker (on):** byte-identical output, nothing visible. On the vivo the car is ready about twice as early during a calm read. Proposal: keep it.
3. **Items 1 and 2: off by default after the vivo runs.**
   - Item 1 made shader waits 3–5× longer.
   - Item 2 deadlocked with the scroll gate, and no Earth gain was measured.
   - Their code stays behind switches. Proposal: remove both before a merge (revert `7f78f05`'s compile path and `d349ad2`) unless a narrower item 2 (GPU work only, released while the scroll gate holds) is wanted as a new measured item.
4. **Item 5, precomputed visibility (off): proposed for production.**
   - vivo: car views 1.4–3.6× faster, with every car pixel identical on the Mac at 16:9 and in portrait, Arabic and English.
   - It needs your approval of a new derived runtime file: `pvs-car.json`, 152 KB (41 KB gzipped).
     - It is generated from the approved GLBs with `scripts/perf/phase0-desktop.mjs <build> pvs`, never from Blender.
     - It would be served from `public/` once approved; today it is copied only into test builds.
   - It also needs a rule that the file is regenerated whenever the car world changes. Until then the version check rejects a stale file and the car draws everything, as now.
5. **Persistent parking world:** no new architecture is proposed. Scenes 04–08 already run as one persistent level (§4); visibility (item 5) is the gain found there.
6. **Still open from Phase 0:** the one-time mirror capture policy (§30.1 of the master plan), MSAA on weak GPUs and the 30 fps lock. These are for the governor phase.

## 8. Merge candidate `candidate/2026-12-10-phase1` (2026-12-11, local only)

The owner asked for a candidate with items 3, 4 and 5 on and items 1 and 2 removed. It is branched from `perf/2026-12-10-phase1` at `a45e8f6`, which is production `9474b5f` (`origin/main`, fetched 2026-12-11) plus Phase 0 and Phase 1. Nothing is pushed or merged.

| Commit | Change |
|---|---|
| `b7a33e7` | item 1 removed: the car and desert compile shaders exactly as in production; `lib/engine/programs.ts` and the `serialcompile` switch are gone |
| `041314c` | item 2 removed: the car prepares exactly as in production (ARS-103 still keeps it from starting at the Earth); the `earthgate` switch and `createCarScene`'s `hold` option are gone |
| `058be35` | item 5 on by default: `public/data/pvs-car.json` (155,384 bytes, 41,503 gzipped, SHA-256 `7c509020…`); source map and regeneration steps in `DERIVATIVES.md` |

Switches on the candidate: `?p1=-handoff`, `?p1=-workerbuild`, `?p1=-pvs`, `?p1=off`. These work in every build, production included.

### 8.1 Checks

- **Typecheck and lint** after each commit: clean (one pre-existing lint warning, unrelated).
- **The table regenerates** from the candidate's own diagnostics build with the same content in every field. Only `ms`, the time the generation took, differs.
- **Production build** (`scripts/perf/build.sh`, no diagnostics):
  - it fetches `data/pvs-car.json` once, after the car world has loaded, and logs `[pvs] on: 2346 pieces controlled`;
  - with `?p1=-pvs` it makes no request;
  - none of the diagnostics code is in it: no benchmark panel, no visibility tools.
- **Golden frames** (Studio build, candidate vs `?p1=off`; the latter is production behaviour):

  | View | English | Arabic |
  |---|---|---|
  | desktop 1512×982 | 10 of 10 car views identical | 10 of 10 |
  | phone 393×851, DPR 2.75 | 7 of 7 car views identical | 6 of 7, see below |

  - **Phone Arabic EV:** the candidate's frame (table on) is pixel-identical to the production-behaviour EV frame from the earlier run (b6, table off). The outlier is this run's `?p1=off` capture: 122,870 pixels off by 1 level spread over the whole frame, and 7 pixels by 10–31. That is run noise, not the table.
  - **Desert, landing and Earth frames** differ between any two runs, including two runs of the same production code (b4 vs this run's `?p1=off`, by similar amounts). The horse's walk cycle, the landing and the clouds are animated and not frozen in the captures.
  - **The hand-off frame** was checked by eye in English and Arabic: same car, text, layout and fade. Only the rider's pose under the fade differs; that is the idle motion item 3 holds (decision 1).
- **Mac timing** (Chrome, Metal; diagnostics build; production behaviour → candidate; two runs capped at 60 fps, one uncapped):

  | View | fps capped, r1 / r2 | fps uncapped | draw calls | triangles (M) |
  |---|---|---|---|---|
  | hand-off desert → car | 48.5 / 47.8 → 60 / 60 | 60.9 → 123.1 | 1021 → 472 | 8.45 → 6.37 |
  | drive | 60 → 60 | 120.6 → 138.6 | 963 → 503 | 8.19 → 6.72 |
  | overview | 60 → 60 | 119.4 → 128.7 | 1054 → 810 | 7.99 → 6.68 |
  | garage | 60 → 60 | 121.5 → 187.1 | 807 → 169 | 8.12 → 3.06 |
  | paid | 60 → 60 | 148.6 → 139.2 ¹ | 653 → 351 | 6.67 → 5.14 |
  | EV | 60 → 60 | 129.4 → 123.3 ¹ | 745 → 164 | 7.68 → 3.13 |
  | Earth, landing, horse | 60 → 60 | within ±10 % | unchanged | unchanged |

  - ¹ Uncapped, the two cheapest views alternate 3 ms and 21 ms frames: Chrome's throttling without vsync, as in §4.1. Their GPU time per frame still falls (paid 10.2 → 9.0 ms, EV 11.9 → 8.1 ms).
  - **Car loading (item 4):** main-thread placing 386–395 → 26–27 ms; build 911–923 → 444–489 ms; first car view 1.52–1.55 → 1.05–1.11 s capped; fully ready 2.93–3.00 → 2.31–2.41 s.
  - **Console:** the same three three.js deprecation warnings both ways; no errors.
- **Integrity M4:** PASS. All 2376 baseline files are unchanged, and the one new file is `public/data/pvs-car.json`. The tracked `export/scene01_export_copy.blend` blob is `cb07717d…`, unchanged.

### 8.2 Not re-measured on the vivo

The candidate's code paths are the Phase 1 branch's measured defaults with the two unused paths deleted. The vivo numbers in §3.5 therefore apply unchanged:
- items 3 and 4: Run A and Run C, on vs off;
- the table: Run D2, `+pvs` on the same defaults.

A confirming vivo pass on the candidate build is optional before the merge.

### 8.3 What a merge needs

1. **Owner check of item 3 on the page:** scroll slowly from the horse to the car (decision 1).
2. **Owner approval to merge** `candidate/2026-12-10-phase1` into `main`. A push to `main` deploys to GitHub Pages.
3. **After the merge:** `node scripts/verify-deploy.mjs`. On the live site:
   - the console line `[pvs] on: 2346 pieces controlled` appears once the car world has loaded;
   - `?p1=off` restores production behaviour at once if anything looks wrong.
