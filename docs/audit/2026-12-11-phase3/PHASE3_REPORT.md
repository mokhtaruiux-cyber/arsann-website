# Phase 3 report: draw calls, CPU and stalls in the car world (ARS-122)

Date: 2026-12-11.
- **Branch:** `perf/2026-12-11-phase3-drawcalls`, from the Phase 2 candidate `candidate/2026-12-11-phase2` (`e6fc4c8`).
- **State:** local only. Nothing pushed, merged or deployed.

Related documents:
- plan and W0 result: `docs/reports/DRAWCALL_MILESTONE_PLAN_2026-12-11.md`;
- [ROLLBACK.md](ROLLBACK.md): switches, defaults, reverts;
- [DERIVATIVES.md](DERIVATIVES.md): the merged visibility table;
- [INTEGRITY_LOG.md](INTEGRITY_LOG.md): asset and Blender checks;
- master plan §30.4 and §30.5.

Every number in this report is **measured**, unless it is marked *projected*. "vivo" is the vivo V23e (Mali-G57 MC2, Chrome 158, no parallel shader compile, `WEBGL_multi_draw` present), on the Phase 2 Medium preset, ARSANN tab only.

## 1. Outcome

**Rendering overhead in the car world fell by a third on the vivo; the 30 fps target is not reached yet.**

Against the Phase 2 candidate (vivo, A B B A, §5):

| Measure | Phase 2 | Phase 3 |
|---|---|---|
| car CPU per frame, fixed film frame | 33.6 ms | **22.4 ms (−33 %)** |
| car draws (checkpoints) | 356 | **237** |
| car checkpoints | 19.4 fps | **24.3 fps** |
| whole story, normal pass | 23.5 fps, p95 72 ms | **26.0 fps, p95 55 ms** |
| car chapter, normal pass | 16.3 fps | **21.6 fps** |
| frames over 50 / 100 ms | 778 / 15 | **313 / 8** |
| long animation frames (blocking) | 500 (3.9 s) | **208 (1.2 s)** |
| scroll sync | 0 ms | 0 ms |

**Same build, Phase 3 on against all off** (§5.2): 23.7 → 27.8 fps for the whole story, 16.4 → 21.0 fps in the car chapter.

**Not reached.**
- **30 fps in the car chapters:** EV 31 fps; garage and paid 26 fps; city overview 19 fps (§5).
- **No frame over 100 ms at the two transitions:**
  - **Landing:** the ~0.5 s GPU-bound first frame remains. Its 17 shader waits are gone (§4.1).
  - **Hand-off dwell:** worst frame 1.0–1.5 s → 0.7–1.05 s. The sky's render-target program (0.45 s) remains (§4.2).

**No regression at the cross-fade; the cause was found (§5.4).** The ~1.5 s desert → car cross-fade runs at 15–30 fps depending on which kind of CPU core Android gives Chrome's page thread: the same frame costs ~15 ms on the vivo's two fast cores and ~36 ms on its six slow ones. Traces on the vivo show this in both phases. Before the boundary, a frame costs the same with Phase 3 as with Phase 2 behaviour (14–15 ms fast, 35–37 ms slow); from the boundary on, Phase 3 is cheaper. No switch is involved, so none was changed or deferred.

**One more fix from that profile, W9 `audiogate` (`63f5f3b`, §5.5).** Until the visitor's first tap, the sound loops queued ~15 audio events per frame that the browser never drops, each call slower than the last (8.4 ms per frame after 3,000 frames on the vivo). They now wait for the sound to run. vivo ABBA: whole story 30.9 → 32.1 fps, car chapter 21.1 → 22.4 fps; nothing audible changes.

**Final consolidated check** (§5.5, build of `63f5f3b` against the Phase 2 candidate, vivo, A B B A): whole story 29.7 → 31.2 fps, frames over 50 ms 483 → 354, car-world draws −20 to −36 % per chapter.

**Two decisions on the items.**
- **Kept after vivo measurement:** W2 (no cost; mirror captures fixed in `6c1e8bf`) and `onepalette` (+2 fps in the car chapters; owner decision on its look, §9).
- **Dropped after vivo measurement:** `rtwarm` and `cellcull`. They helped on the Mac and not on the phone.

**Look, text and integrity.**
- **Look:** pixel-identical to Phase 2, with two exceptions (§6.3):
  - `onepalette` on phones: at most 0.49 % of a frame;
  - 6 desktop pixels from the merged visibility table.
- **English and Arabic** agree. Layouts are unchanged.
- **Asset integrity:** PASS (2,376 of 2,376 assets, 68 of 68 Blender files).
- **Not pushed, merged or deployed.**

## 2. What changed

Each change is one commit with its own switch (`?p3=-name` turns it off; [ROLLBACK.md](ROLLBACK.md)).

| Item | Switch | Commit | What it does | Measured effect (vivo unless marked) |
|---|---|---|---|---|
| W5 | `freeze` | `02904d4` | static car-world pieces keep their placed matrix; the scene root no longer forces a world-matrix walk of 2,559 objects | with W1 shadowidle and pvsmemo, ABBA: car frame 35.3 → 31.7 ms mean; matrices 6.0 → 3.9 ms |
| W1 | `shadowidle` | `88b9ffa` | the sun's shadow map is redrawn only when the sun or a caster moved, appeared or disappeared | same ABBA: shadow pass 2.0–2.7 ms → 0 in the parked chapters (garage, paid, hardware, ticketless, EV) |
| W5 | `pvsmemo` | `9aa6785` | the visibility table's leave-out list is kept while the film stays within the same samples | same ABBA: walk + sort 11.4 → 9.5 ms (all three together) |
| W3a | `onepalette` | `7fd6def` | phone presets only: one palette material per group (roughness and metalness per vertex); distance-limited street materials folded into a second palette | ABBA: car frame 28.5 → 26.3 ms mean; overview 45.5 → 41.4 ms; program switches −15 to −20 %. Normal pass ABBA: car chapter 19.1 → 21.3 fps, frames over 50 ms 372 → 243 (§9). **Not pixel-identical on phones** (§6.3) |
| W1 | `shadowwalk` | `47f6a03` | the street (which casts no shadow) sits in its own group that the shadow pass skips | ABBA: overview 42.5 → 34.5 ms; car mean 25.1 → 24.4 ms |
| W5 | `cellcull` | `47f6a03`, **off** since `3bc52cd` | the street in 250 m cells, culled whole | dropped: costs walk time in every chapter (§3.2) |
| W7 | `ktenv` | `1dc7ab8` | the Kingdom Centre's glass uses the scene's prefiltered sky instead of a second conversion of `sky.webp` | the 0.65–0.80 s sky conversion inside the car's first frames is gone (§4.2) |
| W7 | `shadowdepth` | `1dc7ab8` | the shadow pass's programs compile with the rest of the car's shaders | programs linked in the first shadow pass at the hand-off: 4 (108 ms) → 0 |
| W6 | `trailmerge` | `9ef2c56` | each gold light trail of the city overview is one draw | overview: draws 418 → 362; car frame 33.7 → 32.7 ms (at the noise floor) |
| W7 | `desertwarm` | `72623f6`, `affd816` | the desert pre-warm compiles and uses every program its first frames need (shadow type, transmission pass, meshes out of view, the dive's arcs, the cloud deck) | programs first used at the landing 17 → 0 (their wait 237–281 ms → 0); desert programs 82 → 59 (§4.1) |
| W2 | `instmerge` | `08d7295`, `6c1e8bf` | the street's instanced cells draw as one instanced draw per geometry, material and stage | draws −21 to −136 per street chapter (overview 498 → 362); car frame unchanged within noise; mirror captures 5,781 → 3,337 draws at equal triangles (Mac) (§3.1) |
| W7 | `rtwarm` | `18c2538`, **off** since `d27f82d` | the car's warm-up also uses each material's render-target program, and the sky's, before the mirror captures | dropped: Mac 28 → 0 programs first used inside a capture, but the vivo waited longer (first-use waits 0.9–1.2 → 2.3 s, worst frame 0.7–1.05 → 1.8–1.9 s; §4.2) |
| W9 | `audiogate` | `63f5f3b` | the sound loops set volumes and filter frequencies only while the audio context runs (until the first tap it is suspended and the browser keeps every queued event) | vivo, suspended page: 1,860 → 0 calls in 5 s; normal pass ABBA: whole story 30.9 → 32.1 fps, car chapter 21.1 → 22.4 fps (§5.5). Nothing audible changes |

Not done in this phase: W3 texture arrays, W4 visibility per item, W8 GPU-side culling (§8).

## 3. W2 and W5: draw calls and the scene walk

### 3.1 W2: one instanced draw per geometry and material

**The 320 distant-building draws.** The street's instanced pieces are cut into cells (250 m; the far city's boxes 900 m), so that what is far or off screen is skipped. But every cell of every geometry was a draw of its own. At the city overview (Mac, phone Medium), the far city had 1,900 instanced static meshes holding 90,658 instances:

| Material | Cell meshes | Geometries | Instances |
|---|---|---|---|
| `T window dark` | 298 | 14 | 7,349 (668 k triangles) |
| `T roof metal` | 245 | 15 | 7,358 |
| `T water tank` | 155 | 14 | — |
| `T far 0/1/2` | about 97 each | 1 | about 7,900 each |
| far boxes (`MeshStandardMaterial`) | 160 | 4 | 15,628 |
| `T wall 0–4` | 43–80 | 5–17 | — |

**Why not `BatchedMesh` / `WEBGL_multi_draw`.** three.js `BatchedMesh` draws each *instance* as a sub-draw. Here that is about 90,000 sub-draws, and on a device without native multi-draw three.js loops over them in JavaScript. Instances of one geometry need no multi-draw at all: one instanced draw holds them.

**What W2 does.**
- **Stand-ins stay.** Each cell's `InstancedMesh` stays in the scene as a stand-in the camera does not draw (layer 0 off). The visibility table, the distance limits and the warm-up set and read its visibility exactly as before. The merged meshes have no visibility-table id, so the table's version is unchanged.
- **One merged mesh per group.** Before each draw of the scene, the instances of the stand-ins three.js would have drawn are copied into one `InstancedMesh` per (geometry, material, stage). "Would have drawn" means a visible chain of parents and the same bounding-sphere frustum test, for whichever camera draws: the film camera or one face of a mirror capture (since `6c1e8bf`).
- **Copies only on change.** The copy is made again only when that set changes, and an empty merged mesh is hidden.
- **Same pixels.** Same triangles, matrices, material and shader program. Plain instancing works on every WebGL2 device, so **no fallback is needed**. `?p3=-instmerge` restores the per-cell draws.

**Draw calls** (Mac, phone Medium, main pass, 76 merged meshes):

| View | `-instmerge` | default |
|---|---|---|
| city overview | 518 | **385** |
| hand-off | 336 | **288** |
| drive | 345 | **294** |
| paid | 227 | **194** |
| hardware | 187 | **166** |
| ticketless | 208 | **206** |
| garage | 111 | 111 |
| EV | 88 | 88 |

A merged buffer is refilled in 31 % of the frames of a scroll through the car chapters (181 of 588 scene draws).

**vivo ABBA** (C = `?p3=-instmerge`, B = default; legs C1, B1, B2, C2 of one ABCCBA run, lan build, fixed film frame, 60 frames per chapter):

| Chapter | draws C → B | car frame ms C → B | main draws ms C → B | walk + sort ms C → B |
|---|---|---|---|---|
| hand-off | 314 → **264** | 25.5 → 25.1 | 16.5 → 15.8 | 5.4 → 5.6 |
| drive | 322 → **270** | 29.7 → 28.0 | 18.9 → 17.6 | 6.7 → 6.4 |
| city overview | 498 → **362** | 29.9 → 32.7 | 19.9 → 21.6 | 7.0 → 7.3 |
| garage | 112 → 112 | 15.4 → 18.8 | 11.6 → 13.7 | 2.5 → 3.3 |
| paid | 232 → **196** | 19.9 → 20.2 | 13.2 → 12.8 | 5.3 → 5.7 |
| hardware | 188 → **167** | 16.9 → 15.8 | 9.5 → 8.7 | 5.5 → 5.4 |
| ticketless | 211 → **209** | 20.9 → 19.2 | 15.7 → 14.8 | 4.0 → 3.6 |
| EV | 93 → 93 | 15.1 → 15.7 | 10.3 → 10.7 | 3.1 → 3.5 |
| **mean** | | **21.7 → 21.9** | 14.5 → 14.5 | 4.9 → 5.1 |

**Reading.**
- **The draws fall as on the Mac.** The frame time does not move beyond the run-to-run noise. The garage, whose draws do not change, moved by 3.4 ms between legs, and one `-instmerge` leg ran its overview at 23.9 ms against 31.4–35.9 ms in the other three.
- **This agrees with W0.** The removed draws were the cheap kind: another draw of the same material costs 21–28 µs on the vivo, so 50–136 of them are worth 1–3 ms at most. The stand-ins also stay in the scene walk (walk + sort unchanged).
- **The far city's draw count is no longer the limit.** What remains is the number of distinct materials in view and the scene walk (§8).
- **Scrolling:** refilling the merged buffers while the film moves costs nothing measurable.
  - **Setup:** normal pass from a fresh load, final build `d27f82d`, one run with the order A B C C B A (C = `?p3=-instmerge`, B = defaults).
  - **Whole story:** 28.5 / 26.9 fps with W2 against 26.2 / 26.6 fps without.
  - **Car chapter:** 20.8 / 21.6 fps against 20.8 / 20.9 fps.
  - **Frames over 50 ms:** 277 / 288 against 353 / 297.

- **Mirror captures: one cost found and fixed (`6c1e8bf`).** Until then the merged meshes took every shown stand-in for the cube faces of the two mirror captures, where three.js culls each face by its own frustum. The captures drew fewer draws but more triangles. Each face now culls with its own frustum (Mac, phone Medium, 12 faces):

  | Captures | draws | triangles |
  |---|---|---|
  | `-instmerge` | 5,781 | 65.9 M |
  | W2 before `6c1e8bf` | 3,416 | 81.5 M (+24 %) |
  | **W2 now** | **3,337** | **65.9 M** (equal face by face) |

  Pixels: the 12 faces were read back raw (half-float) and checksummed. They are bit-identical with and without W2, two runs each, at phone Medium and at desktop Ultra; the 8 car checkpoint frames differ by 0 pixels. The captures run once per visit, so this was not timed on the vivo.

  So W2 is kept: fewer draws, the same pixels, no remaining cost found.

### 3.2 W5 cell culling: measured, then turned off

The user asked to keep cell culling where it helped (ticketless, hand-off) and to look again where it regressed (city overview, hardware). Per-chapter switching was the first idea. The measurements show that it cannot help.

**Mac** (phone Medium, scene walk + sort per car frame, mean of 2 × 400 frames, ms):

| Chapter | no cells | cells, culling on | cells, culling off |
|---|---|---|---|
| overview | **0.289** | 0.355 | 0.367 |
| hardware | **0.141** | 0.198 | 0.163 |
| hand-off | **0.214** | 0.236 | 0.242 |
| drive | **0.221** | 0.248 | 0.249 |
| ticketless | **0.146** | 0.157 | 0.156 |
| paid | 0.192 | 0.191 | 0.213 |
| EV | 0.071 | 0.079 | 0.089 |

Render time per frame, same three states: overview 3.18 / 3.57 / 3.67 ms; hardware 1.92 / 2.32 / 1.99 ms; ticketless 2.09 / 2.33 / 2.12 ms.

- **The cost is structural.** It comes from the 51 cell groups existing, not from culling them. A chapter that switches culling off still pays it.
- **The vivo "gains" were single legs.** In the cell-culling ABBA (A = off, B = on), the hand-off gain came from one cold first leg (A1 36.7 ms against 26.4–27.5 ms in the other three). The ticketless gain came from one fast leg (B2 15.4 ms against 25.2–28.1 ms). The overview (36.9–39.4 → 40.1–41.0 ms) and hardware (15.7–17.2 → 18.3–20.1 ms) were slower in both B legs.
- **Decision:** default off (`3bc52cd`); `?p3=+cellcull` turns it on. W2 took over the job of cutting the far city's draws.

### 3.3 W3a `onepalette` on the vivo

**Method:** normal pass from a fresh load, build `d27f82d`, legs B1 P1 P2 B2 (P = `?p3=-onepalette`, B = defaults), 12:15–12:24.

| Measure | with `onepalette` (B1 / B2) | without (P1 / P2) |
|---|---|---|
| fps, whole story | 27.2 / 29.3 | 26.1 / 28.5 |
| frames over 50 ms | **259 / 226** | 360 / 383 |
| car chapter | **21.0 / 21.7 fps** | 18.5 / 19.6 fps |
| paid | **25.4 / 29.5 fps** | 23.5 / 23.5 fps |
| ticketless | **22.3 / 23.3 fps** | 20.2 / 19.9 fps |
| hardware | 27.1 / 26.1 fps | 25.9 / 25.4 fps |
| EV | 26.6 / 33.0 fps | 27.1 / 27.5 fps |
| hand-off window | 17.0 / 18.2 fps | 16.9 / 16.7 fps |
| car's hand-off frame | 292 draws, 5.70 M triangles | 361 draws, 5.37 M triangles |

**Reading.**
- **A real gain on the phone:** about 2 fps in the car chapters and a third fewer frames over 50 ms.
- **The extra triangles cost nothing measurable.** Folding the distance-limited batches makes their bounds larger (§6.3), so the hand-off frame draws 0.34 M more triangles, and the window's frame rate is unchanged.

## 4. W7: stalls at the desert landing and the car hand-off

### 4.1 Desert landing

**Method:** vivo, the page scrolled like the bench's normal pass (P per 90 s) from 0 to 0.36. Every program link and first use is recorded, with every frame gap over 100 ms. ABBA: A = `?p3=-ktenv,-shadowdepth,-desertwarm`, B = default.

| | A1 | B1 | B2 | A2 |
|---|---|---|---|---|
| desert shader programs | 82 | **59** | **59** | 82 |
| programs first used at the landing (P 0.145–0.175) | 17 (281 ms waiting) | **0** | **0** | 17 (237 ms) |
| frame gaps over 100 ms at the landing | 4, max 517 ms | 4, max 450 ms | 3, max 584 ms | 2, max 500 ms |

**Result.**
- **Program waits:** every first use of a program at the landing is gone. All of them now happen inside the hidden pre-warm, and the fix links 23 fewer programs.
- **The landing frame remains:** one frame of about 0.5 s, the same with and without the fix. So the remaining landing stall is not a shader wait.
- **What the CPU profile shows** (vivo, default, long animation frames): the landing frame is 936 ms. Of that, 430 ms is main-thread idle while the frame is not yet presented, i.e. waiting for the GPU. The rest is 145 ms of native WebGL calls, 87 ms of the desert's own render, and 95 ms of fetch and Blob work (the car world's download starting).
- **Next step:** this is now a GPU-side first-frame cost (the first full-resolution frame of the desert, its render targets and the shadow map), not a CPU or shader one (§8).

**The pre-warm adds no visible stall.** The arcs, cloud deck and transmission programs are drawn once while the desert canvas is still hidden, and the next real frame draws over them. Desert golden frames (dive, landing, horse face and wide, rein), desktop and phone, on vs off: 0 differing pixels.

### 4.2 Car hand-off

**Method:** vivo, scrolled to the hand-off (P 0.32), then held there until the car's mirrors had been captured. Same A/B as §4.1.

| | A1 | B1 | B2 | A2 |
|---|---|---|---|---|
| total wait at programs' first use | 2,972 ms | **1,016 ms** | **1,117 ms** | 1,997 ms |
| sky conversion inside the car's frames | 798 ms | **none** | **none** | 652 ms |
| frame gaps over 100 ms (sum) | 22 (6,470 ms) | 11 (2,885 ms) | 16 (3,969 ms) | 14 (4,402 ms) |
| worst frame | 1,534 ms | **850 ms** | **950 ms** | 1,034 ms |
| frames over 250 ms | 7 | 3 | 5 | 7 |

**What was left with every earlier fix on.** The CPU profile and link records show:
- `car:mirror face 0`: a 668 ms task. The sky background's render-target program waited 664–747 ms in it. That program has no tone mapping and linear output; no compile step covered it, so it linked inside the first capture, after the car was on screen.
- `car:compile cube`: a 297 ms task (the materials' render-target programs).
- `car:mirror face 5`: 319 ms. The last face makes the cube's mipmaps.

**W7 rtwarm (`18c2538`; off by default since `d27f82d`).** When mirrors are to be captured, the car's warm-up makes a second pass: the same chunks are drawn into a 1×1 target. Each render-target program is then linked, used and waited for in the small step that creates it, and the captures find them all ready.
- **Mac** (phone Medium, `?perf=noparallelext`, 2 runs each): car programs first used inside a mirror capture 28 → 0 (their wait 40–112 ms → 0); car programs 92 → 92.
- **Pixels:** car checkpoints, desktop and phone Medium: 0 differing pixels.

**On the vivo it made the hand-off worse.**

Hand-off dwell ABBA, `lan` build of `18c2538` (A = `?p3=-rtwarm`, B = `rtwarm` on):

| | A1 | B1 | B2 | A2 |
|---|---|---|---|---|
| total wait at programs' first use | 1,187 ms | 2,338 ms | 2,327 ms | 906 ms |
| frame gaps over 100 ms from P 0.29 | 16 (5,903 ms) | 29 (7,203 ms) | 34 (7,371 ms) | 17 (3,719 ms) |
| worst frame | 1,050 ms | 1,901 ms | 1,818 ms | 734 ms |
| desert frames over 100 ms while the car warms (P 0.17–0.29) | 7 (1,067 ms) | 5 (884 ms) | 6 (1,084 ms) | 5 (717 ms) |

**Why.** The link records give the reason.
- **Without the second pass:** the car's existing "compile cube" step links the render-target programs in the background, 1–4 s before the captures use them. Their first use then waits only 16–129 ms.
- **The exception is the sky's program,** which no compile step covers. It waits 453–480 ms inside the first capture face.
- **With the second pass:** it reaches each render-target program first. It links and uses it in the same step, 1–2 ms apart, so the phone waits out every link in full (62–207 ms each, 2.3 s in total, with one 1.9 s step).

The Mac compiles in parallel, so it never showed this.

**Decision:** off by default (`d27f82d`); `?p3=+rtwarm` turns it on. A fix that keeps only the useful part belongs to the next milestone (§8): link the sky's render-target program in the compile step, the one wait that remains (0.45–0.48 s).

## 5. Consolidated vivo ABBA: Phase 3 vs the Phase 2 candidate

**Method.**
- **Device and builds:** vivo V23e, Medium preset, ARSANN tab only. A = the Phase 2 candidate (`e6fc4c8`; its LAN build has identical `src/`). B = Phase 3 at `18c2538`, which still had `rtwarm` on. The final defaults (`rtwarm` off, `d27f82d`) were measured against it afterwards (§5.1). Both are diagnostics builds served from this Mac over Wi-Fi.
- **Order:** legs A1, B1, B2, A2, run back to back between 10:35 and 10:58.
- **Each leg:**
  1. the per-chapter CPU probe (fixed film frame, 60 frames per chapter);
  2. "checkpoints quick";
  3. a normal pass through the whole story from a fresh load.
- **GPU time:** not measurable on this phone. Chrome exposes no GPU timer query on the Mali-G57 (`gpuMs: unavailable`). The tables give CPU submit time and frame interval, and nothing about the GPU is claimed beyond that.

**Normal pass, whole story, fresh load** (mean of 2 legs each; per leg: fps A 22.5 / 24.5, B 26.3 / 25.7):

| Measure | Phase 2 | Phase 3 |
|---|---|---|
| fps, all frames | 23.5 | **26.0** |
| frame p50 / p95 / p99 | 41.9 / 72.2 / 89.5 ms | **40.0 / 55.4 / 75.7 ms** |
| frames over 50 ms | 778 | **313** |
| frames over 100 ms | 15 | **8** |
| long animation frames (blocking time) | 500 (3,890 ms) | **208 (1,156 ms)** |
| worst frame | 447 ms (the Earth → desert landing, both builds) | 459 ms (same frame) |
| main thread p50 | 23.2 ms | 22.0 ms |
| scroll sync: how far the story lagged the scroll | 0 ms | 0 ms |
| programs linked during the pass | 1 | **0** |
| Earth | 37.5 fps | 39.9 fps |
| desert landing | 19.6 fps | 20.4 fps |
| horse | 25.7 fps | 24.2 fps |
| car chapter | 16.3 fps, p95 77.5 ms | **21.6 fps, p95 58.0 ms** |
| paid / hardware / ticketless / EV | 20.8 / 17.4 / 22.7 / 28.0 fps | 24.2 / 24.5 / 23.3 / 26.3 fps |

**Checkpoints quick** (own renderer; car checkpoints per leg: A 19.1 / 19.8 fps, B 24.6 / 24.0 fps):

| Checkpoint | drawn fps | p95 frame interval | CPU submit p50 | draw calls |
|---|---|---|---|---|
| hand-off desert → car | 17.0 → **20.5** | 65.2 → 67.4 ms | 35.7 → **21.4** ms | 410 → **292** |
| drive | 21.8 → **22.8** | 77.7 → **52.5** ms | 20.9 → 22.4 ms | 417 → **298** |
| city overview | 14.5 → **19.0** | 73.3 → **68.3** ms | 47.2 → **25.7** ms | 695 → **391** |
| garage | 22.5 → **26.5** | 48.6 → **44.2** ms | 23.3 → **16.8** ms | 168 → **132** |
| paid | 18.0 → **26.0** | 62.7 → **42.2** ms | 30.6 → **16.6** ms | 304 → **197** |
| EV | 22.9 → **30.9** | 53.6 → **39.6** ms | 21.3 → **13.7** ms | 141 → **113** |
| **car mean** | **19.4 → 24.3** | **63.5 → 52.4** ms | **29.8 → 19.4** ms | **356 → 237** |

**Car CPU per frame at a fixed film frame** (per leg: A 30.9 / 36.2 ms, B 22.4 / 22.3 ms):

| Chapter | car frame | walk + sort | matrices | shadow | main-pass draws | program switches |
|---|---|---|---|---|---|---|
| hand-off | 41.4 → **25.2** ms | 13.3 → 5.5 | 6.6 → 0.7 | 3.4 → 2.2 | 22.3 → 16.0 | 100 → 81 |
| drive | 40.4 → **26.3** ms | 13.2 → 6.1 | 6.4 → 0.8 | 3.3 → 2.3 | 21.4 → 16.2 | 95 → 78 |
| city overview | 43.9 → **33.2** ms | 13.0 → 7.4 | 4.5 → 0.8 | 3.0 → 2.3 | 26.1 → 21.8 | 121 → 99 |
| garage | 27.4 → **18.9** ms | 9.2 → 3.4 | 6.4 → 0.8 | 2.1 → 0 | 13.8 → 13.6 | 76 → 75 |
| paid | 37.9 → **20.4** ms | 12.9 → 5.7 | 6.8 → 0.9 | 2.6 → 0 | 19.9 → 12.8 | 76 → 55 |
| hardware | 26.9 → **15.8** ms | 9.6 → 5.3 | 4.9 → 1.0 | 2.4 → 0 | 12.8 → 8.5 | 45 → 29 |
| ticketless | 28.5 → **25.0** ms | 8.0 → 5.4 | 4.0 → 0.9 | 1.8 → 0 | 16.9 → 17.9 | 110 → 97 |
| EV | 22.2 → **14.2** ms | 7.3 → 2.8 | 4.9 → 0.7 | 1.9 → 0 | 11.0 → 9.9 | 64 → 63 |
| **mean** | **33.6 → 22.4 ms (−33 %)** | 10.8 → 5.2 | 5.6 → 0.8 | 2.6 → 0.9 | 18.0 → 14.6 | |

**Against the 30 fps target.** Not reached in the car chapters.
- **Where Phase 3 stands:** car CPU per frame is 22.4 ms on average against a budget of 20 ms. The EV checkpoint reaches 30.9 fps; the garage and paid chapters reach 26 fps; the city overview reaches 19 fps.
- **What remains:** mostly the main pass's draw submission (14.6 ms; 55–99 program switches) and, judging by the frame interval left over after the CPU work, the GPU.
- **Next work:** W3 (texture arrays: fewer distinct materials and programs) and W8 (GPU-side culling) target exactly these (§8).

### 5.1 The final defaults (`d27f82d`)

**Method:** normal pass from a fresh load, one run with the order A1 B1 C1 C2 B2 A2:
- A = `?p3=+rtwarm`, the configuration of §5's B;
- B = the final defaults;
- C = `?p3=-instmerge`.

The phone drifted down by about 1.4 fps over the six legs (A1 → A2, B1 → B2); the order cancels that.

| | `+rtwarm` (A1 / A2) | **final defaults** (B1 / B2) | `-instmerge` (C1 / C2) |
|---|---|---|---|
| fps, whole story | 28.3 / 27.0 | **28.5 / 26.9** | 26.2 / 26.6 |
| frame p95 | 54.0 / 57.4 ms | 55.9 / 63.4 ms | 59.5 / 56.7 ms |
| frames over 50 ms | 262 / 349 | 277 / 288 | 353 / 297 |
| car chapter | 21.8 / 21.0 fps | 20.8 / 21.6 fps | 20.8 / 20.9 fps |
| desert → car hand-off window: fps, worst frame | 17.5 / 17.9; 301 / 188 ms | 17.0 / 14.1; 195 / 270 ms | 15.6 / 16.6; 253 / 205 ms |
| scroll sync (story behind scroll) | 0 ms | 0 ms | 0 ms |
| programs linked during the pass | 0 | 0 | 0 |

**Reading.**
- **`rtwarm`:** off or on makes no difference to the normal pass. The hand-off dwell (§4.2), where it doubled the waiting, decides: off.
- **W2:** helps slightly or not at all while scrolling, and costs nothing (§3.1).
- **Absolute fps:** the same configuration ran at 27.7 fps here and at 26.0 fps in §5, an hour earlier. Numbers from different runs are not comparable; only the legs within one run are.

**The desert pre-warm and the Earth** (checkpoints quick, D = `?p3=-desertwarm`, B = defaults, legs D1 B1 B2 D2):
- **Earth checkpoint:** 50.7 / 45.9 / 47.1 / 46.5 fps; CPU submit 2.5–2.7 ms in all four legs.
- **Earth → desert hand-off checkpoint:** 12.2 / 28.1 / 13.2 / 12.9 fps, a bimodal measure.
- **Landing:** 28.0 / 27.7 / 26.3 / 26.9 fps.
- **Reading:** no consistent effect. The pre-warm's extra draws while the desert is hidden do not slow the Earth beyond the noise, and add no stall.

### 5.2 Phase 3 on and off in the same build

**Method:** every Phase 3 switch on (B, the defaults) against all of them off (`?p3=off`, Phase 2 behaviour), normal pass from a fresh load, legs B1 and B2, O1 and O2 of one run (B1 O1 K1 W1 W2 K2 O2 B2, 11:29–11:48; K and W are in §5.3), the final build `d27f82d`. This removes build-to-build differences from the comparison.

| Measure | Phase 3 on (B1 / B2) | all off (O1 / O2) |
|---|---|---|
| fps, whole story | **28.4 / 27.2** | 23.7 / 23.8 |
| frames over 50 ms | **428 / 248** | 705 / 713 |
| Earth | 46.3 / 46.3 fps | 44.3 / 44.4 fps |
| car chapter | **21.1 / 20.8 fps** | 16.6 / 16.2 fps |
| paid / hardware / ticketless | **27.2 / 26.4 / 24.3** and **25.8 / 26.7 / 21.9** fps | 21.4 / 17.6 / 17.4 and 20.9 / 19.0 / 16.9 fps |
| EV | 33.4 / 27.3 fps | 26.3 / 26.4 fps |
| desert → car hand-off window | 15.3 / 15.9 fps | **24.7 / 21.0 fps** |

Phase 3 is faster everywhere except in the hand-off window (§5.3).

### 5.3 The desert → car hand-off window

**What it is.** About 1.5 s around the cross-fade from the desert to the car (P ≈ 0.309), 17–28 frames. The desert keeps drawing while the live car fades in over it; the car draws 5–6 frames.

**What differs.** The desert's own render time per frame:
- **Elsewhere:** 17–18 ms at the landing and the horse, in both configurations.
- **In the window, Phase 3 on:** it stays there (18.4–19.9 ms).
- **In the window, everything off:** it drops to 8.3–8.9 ms, and the desert draws more frames.

The worst frame in the window is lower with Phase 3: 214–224 ms against 260–285 ms. So the window loses frame rate, not smoothness.

**Single switches tested** (each in an ABBA against the defaults, same build; window fps, desert render ms per frame):

| Removed | Window fps | Desert render | Reading |
|---|---|---|---|
| none (defaults) | 15.3 / 15.9 | 19.9 / 18.4 | |
| all (`off`) | **24.7 / 21.0** | **8.3 / 8.9** | the whole difference |
| `ktenv`, `shadowdepth` | 16.8 / 17.6 | 16.7 / 16.0 | small part at most |
| `desertwarm` | 17.1 / 16.5 | 17.2 / 16.2 | small part at most |
| `instmerge` | 15.6 / 16.6 (§5.1) | — | no |
| `onepalette` | 16.9 / 16.7 against 17.0 / 18.2 | 15.5 / 16.0 against 15.8 / 16.4 | no |
| `rtwarm` turned on | 17.5 / 17.9 against 17.0 / 14.1 (§5.1) | — | no |

**What was ruled out.**
- **The car's extra triangles:** `onepalette` adds 0.34 M triangles (+7 %) to the car's hand-off frame; removing it changes nothing in the window (above).
- **A larger car warm-up:** Mac, phone Medium, count of the car's warm-up steps until done: 175 with Phase 3, 183 with everything off; programs 80 and 77.
- **The warm-up landing in the window:** a vivo CPU profile of a fresh scroll does show the car's warm-up steps (475 ms) and first frames inside the window with Phase 3, and the car still building there with everything off. The car is simply ready earlier with Phase 3. But in the normal pass the car is built and warmed before the pass starts, and the window is still slower, so this is not the cause either.

**The bisect of the five remaining switches** (vivo, build of `6c1e8bf`, normal pass from a fresh load, `harness/handoff-bisect.sh`; 16:38–17:18).
- **Order:** B1 F1 I1 S1 M1 T1 T2 M2 S2 I2 F2 B2, then X1 C1 C2 X2. B and C are the defaults; F, I, S, M and T turn off `freeze`, `shadowidle`, `shadowwalk`, `pvsmemo` and `trailmerge` one at a time; X turns off `freeze`, `shadowwalk` and `pvsmemo` together.
- **Three legs were paused, not slow:** S1, M1 and T1 each held one frameless gap of 16–51 s. The page was paused while Chrome stayed in front, at a 10-minute screen timeout. S1 and T1 are discarded; M1's gap came after the window, so its window is kept. After the harness's wake signal went from every 30 s to every 5 s, no later leg paused.

| setting | window fps | desert CPU p50 (ms) | window main thread p50 (ms) |
|---|---|---|---|
| defaults (B, C) | 16.2 / 18.3 / 23.1 / 21.9 | 16.2 / 16.0 / 8.0 / 11.8 | 30.9 / 27.0 / 13.3 / 26.4 |
| `freeze` off | 19.3 / 27.3 | 15.6 / 8.7 | 25.7 / 13.4 |
| `shadowidle` off | 16.7 / 16.9 | 16.3 / 16.6 | 26.7 / 29.3 |
| `shadowwalk` off | 25.2 (S1 paused) | 8.0 | 13.2 |
| `pvsmemo` off | 15.7 / 25.5 | 16.3 / 8.2 | 27.2 / 13.8 |
| `trailmerge` off | 18.4 (T1 paused) | 16.9 | 28.5 |
| `freeze`, `shadowwalk`, `pvsmemo` off | **25.3 / 27.6** | 9.0 / 9.3 | 14.1 / 19.8 |

**What the bisect shows.**
- **No single switch causes it:** the window has two states. In the slow one the desert costs its usual ~16 ms per frame and the main thread ~27–31 ms; in the fast one the desert costs ~8 ms and the main thread ~13 ms. A setting changes how often each state happens, not what each state costs.
- **The defaults** were slow in 8 of 10 runs across this report (§3.3, §5.1, §5.2 and this bisect): 17.7 fps mean.
- **Phase 2 behaviour** (`off`) and **`freeze` + `shadowwalk` + `pvsmemo` off** were fast in 4 of 4 runs: 24.7 fps mean. `shadowidle` and `trailmerge` off stayed slow.
- **The cost of turning the three off:** in the same run, the car chapter was 21.5 / 20.8 fps with X against 20.4 / 22.1 fps with the defaults (no difference within noise), and the whole story 30.8 / 29.7 against 30.5 / 30.8 fps. Their measured steady-state savings are at fixed film frames (§2): car frame 35.3 → 31.7 ms (with `shadowidle`), overview 42.5 → 34.5 ms.
- **Decision for this milestone:** the three switches stay on. The window lasts ~1.5 s, its worst frame is not worse than Phase 2's, and it changes nothing on screen. Why the desert's own frame halves in the fast state is not explained. The likely place to look is what the desert draws or waits on while the car canvas first appears, not the car's frame (its cost is similar in both states).

**The Earth checkpoint** (checkpoints quick, run right after the harness has built the car): 48.6 / 46.7 fps with Phase 3 against 59.7 / 56.3 fps with everything off (O B B O; Earth render 2.5 against 1.7–1.8 ms per frame). In the normal pass the Earth is the same or better with Phase 3 (46.3 / 46.3 against 44.3 / 44.4 fps). The checkpoint difference is measured and unexplained; it does not show while scrolling.

### 5.4 Root cause of the cross-fade: which CPU core Android gives the page

**Method** (vivo, 16:40–17:58): normal passes of the `6c1e8bf` build with a Chrome trace of all processes around the boundary (`harness/phone-trace.mjs`), the window's start, boundary and end marked in the trace, and the core that Chrome's page main thread and GPU main thread were on sampled about every 90 ms from `/proc` (read only). `harness/trcores.py` lines up each frame with its core.

**The vivo's CPU:** six Cortex-A55 cores (0–5) and two Cortex-A76 cores (6–7). Android moves Chrome's page thread between them on its own.

| Pass | Window fps (bench) | Window frames on a fast core | on a slow core |
|---|---|---|---|
| Phase 3, D6 | 29.6 | 32 | 0 |
| Phase 3, D5 | 19.0 | 8 | 13 |
| Phase 3, D7 | 15.4 | 2 | 15 |
| Phase 2 behaviour (`?p3=off`), O2 | 21.7 | 20 | 4 |
| Phase 2 behaviour (`?p3=off`), O1 | 15.6 | 2 | 15 |

Frame-callback CPU time per frame (thread time, so waiting is excluded):

| | before the boundary, fast core | before the boundary, slow core | from the boundary, fast core | from the boundary, slow core |
|---|---|---|---|---|
| Phase 3 | 14.8–15.3 ms | 35.0–35.6 ms | 18.3–25.4 ms | 45.3–46.4 ms |
| Phase 2 behaviour | 14.2 ms | 36.6–36.9 ms | 28.4–56.8 ms | 56.2 ms |

**What this establishes.**
- **The two states are the two kinds of core.** The desert submits the same 99 draw calls and 0.84 M triangles per frame in both states. The ~2.4× cost difference is the A55/A76 difference.
- **Phase 2 behaviour is slow too when it lands on the slow cores** (O1, 15.6 fps). The earlier "Phase 2 fast in 4 of 4" was too few runs to separate from where Android happened to put the thread.
- **Phase 3 does not add work before the boundary,** and it removes work from the boundary on.
- **Nothing on the page triggers the move.** The thread moved at −1.7, −1.5, −0.9 or −0.4 s, or not at all, and the GPU process's raster and WebGL load had the same shape in fast and slow passes. In D7 the page thread left fast core 6 when the GPU process's main thread was placed there. A web page cannot choose its core.
- **Why the bisect seemed to point at switches:** early in each session, frames ran on the slow cores more often. The bisect's later runs were in a fast period.

**Decision.** No transition-aware deferral of a Phase 3 optimization: none of them runs before the boundary, and from the boundary on they make the cross-fade cheaper. What a page can do is make each frame cheaper on any core; W9 below is the one item the profile found.

### 5.5 W9 `audiogate`, and the final consolidated check

**Found by** a JavaScript CPU profile of the cross-fade (`phone-prof` with the car pre-built): 106 ms of self time in `setTargetAtTime`, about as much as the car's shader-link wait.

**Cause.** The sound engine starts when the page is ready. Until the visitor's first tap (a swipe never counts), its AudioContext is suspended and its clock stays at 0. Chrome then keeps every queued `setTargetAtTime` event, and each new call scans the queue. The desert and car sound loops made ~15 calls per frame from page load.

| Events queued per parameter (vivo, suspended context, 16 parameters) | 0 | 500 | 1,000 | 2,000 | 3,000 |
|---|---|---|---|---|---|
| cost per frame | 0.08 ms | 0.58 ms | 2.0 ms | 5.3 ms | 8.4 ms |

**Change** (`63f5f3b`, `?p3=-audiogate` turns it off): the loops set volumes and filter frequencies only while the context runs.
- **Nothing audible changes.** Nothing plays while the context is suspended, and the first running frame sets every target from that moment, as before. The passing-car sound could not start while suspended anyway (its timer starts at the context clock + 2 s).
- **Checks:**
  - vivo, suspended page (no tap): 1,860 calls in 5 s with the switch off, 0 with it on;
  - Mac, context running: the same ~900 calls per second and the same targets with the switch on or off (`harness/audiogate-mac.mjs`).

**vivo ABBA** (normal pass, a build of the code committed as `63f5f3b`, A = `-audiogate`, 18:09–18:18):

| Measure | A1 / A2 | B1 / B2 (defaults) |
|---|---|---|
| whole story | 31.1 / 30.8 fps | **32.1 / 32.1 fps** |
| car chapter | 21.8 / 20.4 fps | **22.6 / 22.2 fps** |
| horse walk | 30.7 / 28.6 fps | **32.0 / 31.2 fps** |
| EV | 30.8 / 33.2 fps | **34.5 / 34.8 fps** |

The bench's main-thread figure does not include these loops (they run in their own animation-frame callbacks); the frame rates do. A visitor who reads longer without tapping gains more.

**Final consolidated check** (vivo, Medium, normal pass, P2a P3a P3b P2b, 18:18–18:27; Phase 2 candidate code `b339806` = `e6fc4c8` against the build of `63f5f3b`):

| Measure | Phase 2 (P2a / P2b) | Phase 3 final (P3a / P3b) |
|---|---|---|
| whole story | 29.5 / 29.9 fps | **30.5 / 32.0 fps** |
| frames over 50 ms | 497 / 469 | **395 / 312** |
| frame time p95 | 66.3 / 64.6 ms | 66.0 / 59.1 ms |
| car-world draws: car, paid, hardware, ticketless, EV | 410, 263, 238, 237, 152 | **296, 168, 160, 182, 122** |
| car renderer CPU: car, paid, hardware | 22.2–22.6, 16.3–18.0, 17.0–17.5 ms | **19.8–21.6, 11.2–12.7, 11.8–12.8 ms** |
| paid / hardware / ticketless | 22.7–25.4 / 24.5–25.0 / 26.8–27.4 fps | **26.6–29.1 / 27.2–27.8 / 29.2–29.8 fps** |
| car chapter | 20.7 / 20.4 fps | 20.3 / 22.6 fps |
| desert → car window | 17.4 / 24.4 fps | 14.7 / 20.2 fps (core placement, §5.4) |
| scroll sync | 0 ms | 0 ms |

Both builds ran faster today than in the §5 run (Phase 2 whole story 23.5 → 29.7 fps). On this phone, results from different sessions are not comparable; only the interleaved legs of one run are (§7).

## 6. Visual verification

### 6.1 Method

- **Golden frames** (`scripts/perf/golden.mjs`, Studio builds, ambient clock frozen): 14 frames from Earth to the car, in English and Arabic. Views:
  - desktop 1728 × 1117 @2x;
  - phone portrait 390 × 844 @3x, which resolves to the Low preset in headless Chrome;
  - desktop 1440 × 900 @1x;
  - phone landscape 844 × 390 @3x.
- **Pairs:** each build was captured twice. "Same build twice" gives the run-to-run noise; Phase 2 vs Phase 3 is checked in both pairs.
- **Car pixel identity** (`scripts/perf/car-identity.mjs`): 8 car checkpoints at a fixed film frame and clock.

### 6.2 Phase 3 against Phase 2

Differing pixels per frame (14 frames, Earth to car). "Noise" compares two runs of the *same* build. Phone frames are 1170 × 2532 pixels (2.96 M).

| View | Noise: same build, two runs | Phase 2 → Phase 3, English | Phase 2 → Phase 3, Arabic | Reading |
|---|---|---|---|---|
| desktop 1728 × 1117 @2x | Earth arcs, clouds, network 0.1–1.2 M; all else 0 | `dive` 6; `earth-start` 179; Earth as noise; all else 0 | `dive` 6; `earth-start` 176; `car-garage` 20,174; Earth as noise; all else 0 | `dive`: the merged table (§6.3). `earth-start`: scroll hint. `car-garage`: the EV label (below) |
| desktop 1440 × 900 @1x | Earth 10 k–194 k; 490–1,290 in 7 desert and car frames | `car-garage` 5,564; `earth-approach` 1,260; `earth-start` 58; all else 0 or Earth | `car-garage` 5,284; `rein-close` 1,267; `horse-face` 1,233; `car-cockpit` 1,067; `earth-approach` 382; `car-boulevard` 272; `earth-start` 52 | within the noise of this view (the English pair is 0 in the same frames); `car-garage`: the EV label |
| phone 390 × 844 @3x (Low) | Earth; one `car-garage` run 148,874 at most 4 levels | `earth-dive-handoff` 10,647; `dive` 5,594; `dive-landing` 2,439; `rein-close` 913; `car-cockpit` 437; `car-boulevard` 223; `horse-wide` 132; `car-garage` 14 (against the run without the garage outlier) | the same frames within 1 %, except `car-boulevard` 163 (`earth-start` 1,389: scroll hint) | `onepalette`: 0 in these frames with `?p3=-onepalette` (§6.3) |
| phone 844 × 390 @3x (Low) | Earth; `earth-start` 349; `horse-wide` 184 | `earth-dive-handoff` 14,450; `dive` 11,117; `dive-landing` 10,074; `rein-close` 2,336; `car-cockpit` 1,000; `horse-wide` 734; `car-boulevard` 160; `car-garage` 18 | the same frames within 1 %, except `horse-wide` 550 | `onepalette`: with `?p3=-onepalette`, every desert and car frame is 0. One exception: a uniform 1-level step over the whole hand-off frame, a fade one step apart |

**English and Arabic agree** in every view: each systematic difference appears in both languages at the same size, and no frame differs in only one language beyond the noise.

**The EV label.** The car world's page labels hide where they would overlap a text block. That overlap check is refreshed every fourth frame (`Scene04CarLive.tsx`), so whether the "EV bays" label shows in the garage frame depends on frame timing. At 1440 × 900 it showed in 3 of 4 Phase 2 runs and in 3 of 4 Phase 3 runs. At 1728 × 1117 it showed in one of the two Phase 2 Arabic runs. It is run-to-run noise in both builds, and it was not changed by Phase 3.

### 6.3 The two genuine differences

**1. `onepalette` on phone presets** (W3a, `7fd6def`, phones only; desktop Ultra keeps it off).
- **How it was isolated:** with only `?p3=-onepalette`, the phone frames equal Phase 2 exactly (0 differing pixels at the landing and the cockpit).
- **Window frames:** folding the palette changes which of two coplanar faces wins on some window frames. This was recorded at `7fd6def`: 0.1–0.4 % of a frame.
- **New in this check: palm leaves.** The folded distance-limited batches are culled by their combined bounds. So a few distance-limited pieces stay drawn a little beyond the distance Phase 2 drew them at. Example: the leaves of one palm near the desert landing (2,440 pixels, 0.08 % of the frame).
- **Scale:** largest effect 14,514 pixels, 0.49 % of a frame (earth-dive-handoff, phone landscape); 0.36 % in portrait. It adds pieces and never removes any. It is still a change from the approved phone look, so it is the owner's decision (§9).

**2. The merged visibility table, all devices** (`7fd6def`).
- **What:** 6 pixels (at most 10 of 255) at a distant street detail in one desktop frame, in AR and EN.
- **How it was isolated:** they remain with every Phase 3 switch off. They disappear when the same build serves the Phase 1 table.
- **Cause:** the merged table OR-s the visibility ranges of the 11 pieces whose ranges differ between the two variants. A piece is therefore drawn in a few more film samples than before. This can only add a piece that the Phase 1 table had left out; it never removes one.

**Noise, not regressions:**
- **Earth arcs, clouds and network:** 2 k–1.2 M differing pixels between two runs of the *same* build, in both phases; the Phase 2 → Phase 3 differences in these frames are of the same size.
- **Scroll hint on the first frame:** a CSS animation, outside WebGL. Its phase differs between runs (156–204 pixels), also within one build.
- **The EV label** in the garage frame (5,284–20,174 pixels): shown or hidden from run to run in both builds (above).
- **One phone garage capture** (148,874 pixels, at most 4 levels of 255, Phase 3 English run 1): a faint whole-frame shift, absent from the repeat run and from the Arabic pair.

**Layouts.** Phase 3 changes no DOM, CSS or copy: its files are WebGL code, the switch list, the quality helper `desktopUltra()` and the visibility table. The golden frames, which include the page's text and overlays, confirm it. Text, overlays and the Arabic right-to-left layout are identical in every view, the scroll-hint animation aside.

**Continuity.** No camera path, film timing or hand-off timing changed. The car pixel-identity frames at the hand-off (`handoff-desert-car`) and the desert golden frames are identical with every switch except `onepalette`.

### 6.4 Every switch is independent

At the head of the branch, each switch was turned off on its own (`+cellcull` and `+rtwarm`: on) and checked against the default, car checkpoints, desktop and phone Medium. Every one gave 0 differing pixels: `freeze`, `shadowidle`, `pvsmemo`, `shadowwalk`, `+cellcull`, `ktenv`, `shadowdepth`, `trailmerge`, `instmerge` (again at `6c1e8bf`, with the mirror faces: §3.1), `rtwarm` (checked at `18c2538`, where it was on by default), and `onepalette` on desktop.

`-onepalette` on phone Medium is the one expected difference: 0–674 differing pixels per checkpoint (hand-off 674, drive 600, overview 254, paid 30, others 0–8), at most 0.02 % of a frame.

## 7. Measurement notes

- **ABBA order:** legs drift with the phone's temperature (up to 5 ms over four legs); the A-B-B-A order cancels a linear drift. Single legs that stand out are reported as such and not used to decide (§3.2).
- **Mac timing:** headless Chrome rounds `performance.now()` to 0.1 ms. Mac numbers are means over 400–800 frames, never medians.
- **Diagnostics builds:** the frame collector calls `canvas.checkVisibility()` once per renderer per frame. On the vivo that forced a style recalculation of 53–87 ms in some desert frames. It runs on both builds alike, and production builds do not include the collector. Absolute vivo frame times in diagnostics builds are therefore slightly pessimistic; the A/B differences are not affected.
- **Phone shader compile on the Mac:** `?perf=noparallelext` hides `KHR_parallel_shader_compile`, so the Mac compiles shaders the way the vivo does.
- **Core placement (§5.4):** on the vivo the same frame costs about 2.4× more on a slow core than on a fast one, and Android chooses the core. Runs from different sessions differ by several fps for this reason; compare only interleaved legs of one run, and treat a short window (such as the 1.5 s cross-fade) as two-state, not as one number.

## 8. Not done, and what the measurements point to next

- **Landing frame (~0.5 s on the vivo):** GPU-bound (§4.1). Next: split the desert's first full-resolution frame (render-target allocation, shadow map, first texture sampling) across the hidden pre-warm, measured with a GPU timer where the phone offers one.
- **The sky's render-target program (0.45–0.48 s inside the first mirror face on the vivo):** the only render-target program that no compile step links in the background (§4.2). Linking it in the car's compile step, for example with a stand-in box using the same background shader, would remove it without the second warm pass that `rtwarm` made. It needs a check that three reuses the same program, and no change to the mirrors.
- **Mirror capture, last face (319 ms on the vivo):** the cube's mipmaps. Changing capture resolution or timing changes the mirrors, so it needs the owner's OK (plan W7).
- **A forced layout at P ≈ 0.21 (vivo):** one 1.0 s frame: GSAP ScrollTrigger reading the scroll position after a large DOM change (247 ms), plus 275 ms of garbage collection. It is outside WebGL and the same in both phases; it was not investigated further here.
- **W3 texture arrays, W4 visibility per item, W8 GPU-side culling:** not started. The plan's order stands.
- **`onepalette` on phones:** waits for the owner's decision (§9).
- **The desert → car cross-fade on a slow core (§5.4):** ~36 ms per frame before the boundary, about half of it the desert's own drawing (99 draws) and half DOM and script work. Making those cheaper is what helps there. The desert world has had none of the car's draw-call work (W2, W5); that is the next candidate. Phase 3 is not the cause.

## 9. Owner decisions

1. **`onepalette` on phone presets. Decided 2026-12-11: kept** (release candidate RC1, `../2026-12-11-rc1/RELEASE_CANDIDATE.md` §4).
   - **Keep:** the vivo gains about 2 ms per car frame, about 2 fps in the car chapters of a normal pass and a third fewer frames over 50 ms (§3.3). But the phone frames differ slightly from Phase 2 (window frames; some distance-limited pieces such as palm leaves are drawn a little further out).
   - **Switch off:** set its default to `false` (one line). Phone frames are then pixel-identical to Phase 2.
2. **The merged visibility table (6 desktop pixels).** Keep: it only adds pieces that the Phase 1 table had left out. The alternative is a per-variant table (two files, or one file with separate ranges).
3. **Mirror capture timing or resolution** (plan W7): not changed.

## 10. Commits

| Commit | Change |
|---|---|
| `06b61fb` | W0 measurement (plan only) |
| `adc8401` | `?p3=` switch group, car pixel-identity tool |
| `02904d4` | W5 freeze |
| `88b9ffa` | W1 shadowidle |
| `9aa6785` | W5 pvsmemo |
| `7fd6def` | W3a onepalette + merged visibility table |
| `47f6a03` | W1 shadowwalk + W5 cellcull |
| `1dc7ab8` | W7 ktenv + shadowdepth |
| `9ef2c56` | W6 trailmerge |
| `72623f6`, `affd816` | W7 desert pre-warm |
| `3bc52cd` | W5 cellcull off by default |
| `08d7295` | W2 instmerge |
| `18c2538` | W7 rtwarm |
| `d27f82d` | W7 rtwarm off by default |
| `6c1e8bf` | W2: mirror faces cull the merged stand-ins with their own frustum |
| the commit that adds this report | this report, rollback, integrity log, master plan §30.5, measurement scripts; `car-identity.mjs` waits for the mirror captures; `golden.mjs` `--lang` and phone landscape |
| `f7cd691` | the hand-off window bisect (§5.3) |
| `63f5f3b` | W9 audiogate |
| the commit that adds §5.4–5.5 | root cause of the cross-fade, W9 results, final consolidated check, P3-M3 integrity; harness `phone-trace.mjs`, `trcores.py`, `audiogate-phone.mjs`, `audiogate-mac.mjs`, `legtab.py` |

## 11. Asset integrity

**PASS** ([INTEGRITY_LOG.md](INTEGRITY_LOG.md): P3-M1 at `18c2538`, P3-M2 at `6c1e8bf` with this report in the working tree, and P3-M3 after W9 (`f7cd691` + the W9 change); the same result every time).
- **Protected assets:** every one of the 2,376 baseline files was hashed again: 72 Blender files (including those in `_backups/`), 76 3D models, 361 shipped runtime files and 1,867 textures and media. Result: unchanged 2,376, changed 0, missing 0.
- **New files:** six. One is `public/data/pvs-car.json`, the expected derived table; its sha256 `cc29cdd7…` matches [DERIVATIVES.md](DERIVATIVES.md). The other five are the Phase 2 report's screenshots.
- **Blender cross-check:** the 68 Blender files outside `_backups/` match the Phase 0 checksums (68 of 68 OK, at P3-M1 and at P3-M2). The tracked blob `export/scene01_export_copy.blend` = `cb07717d` in HEAD and in the working tree.
- **Process:** no Blender file was opened, saved or exported in Phase 3; no GLB, texture or other original asset was modified.
