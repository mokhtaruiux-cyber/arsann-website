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
| 1 | Shader programs compiled one per task, pipelined, on devices without `KHR_parallel_shader_compile` | `serialcompile` (on) | longest wait 91–115 → 67–73 ms; total waits +0.25 s (emulated, §3.1) | pending phone run A |
| 2 | No car GPU work while the Earth is on screen (warm-up, build, compiles, mirror capture pause) | `earthgate` (on) | 0 car frames and 0 links at the Earth (was 55 and 37) | pending phone run B |
| 3 | Desert keeps its last frame during the 8 % car cross-fade | `handoff` (on) | hand-off view 47 → 60 fps, p95 23.5 → 17.3 ms | pending phone run A |
| 4 | Car merged batches built in the decode worker (byte-identical) | `workerbuild` (on) | main-thread placing 393 → 28 ms; first car view 1.49 → 1.09 s; byte-identical | pending phone run A |
| 5 | Persistent world: investigated; precomputed visibility (PVS) proof of concept | `pvs` (**off**) | car views pixel-identical; draw calls −23…−79 %, triangles −16…−62 %; see §4.1 | pending phone run D |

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

Each item's state was typechecked on its own (a scratch copy per commit: clean at HEAD and after each of items 1–5).

## 7. Owner decisions

Nothing here is merged or deployed. Each decision below is needed before a merge to `main`.

1. **Item 3, hand-off hold.** During the 8 % cross-fade the desert shows one held frame, so its idle motion pauses under the fading-in car: the horse's walk cycle, the drifting clouds and the footprints. Its scroll-driven motion is already complete at that point. Please check it on the page (scroll slowly from the horse to the car). If the pause shows, `?p1=-handoff` restores the old behaviour.
2. **Item 1, default on phones without background compiling.** On the Mac's emulated path it trades one long wait for many short ones and readies the first car view about 1.2 s later (still during the horse walk). Proposal: keep it on only if phone run A shows shorter or fewer stalls on the vivo; otherwise revert `7f78f05` (after items 2–5, which read its switch file).
3. **Items 2 and 4:** no visible change. Proposal: keep both if the vivo runs confirm them.
4. **Item 5, precomputed visibility (off).** Turning it on in production needs:
   - a measured gain on the vivo (phone run D);
   - your approval of a new derived runtime file (`pvs-car.json`, about 110 KB), generated from the approved GLBs by `scripts/perf/phase0-desktop.mjs … pvs`, never from Blender;
   - a rule that the file is regenerated whenever the car world changes. Until then the version check rejects a stale file and the car draws everything, as now.
5. **Persistent parking world:** no new architecture is proposed. Scenes 04–08 already run as one persistent level (§4). The next gain there is visibility (item 5) and fewer draws, which belong to the later "derived runtime data" phase.
6. **Still open from Phase 0:** the one-time mirror capture policy (§30.1 of the master plan).
