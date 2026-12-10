# Phase 1: car and parking world architecture map (ARS-120)

Date: 2026-12-10. Branch `perf/2026-12-10-phase1`. Evidence:

- static reading of `src/lib/scene04/carScene.ts`, `carFiles.ts`, `Scene04CarLive.tsx` and `Scene03BlenderCanvas.tsx`;
- the exported car files under `public/models/scene04` to `scene08`;
- Phase 0 device runs (`docs/audit/2026-12-10-phase0/PHASE0_REPORT.md`);
- the Phase 1 visibility audit: `window.__perfVis.carAudit()` at each car view, MacBook Pro, Chrome, 1512×982 at 2×. Results are in `perf-results/phase1/phase0_carworld_desk_baseline.json`, which is not committed.

## 1. Short answer

**The parking chapters are already one persistent level.**

- Scenes 04 to 08 are the drive, paid parking, hardware, ticketless and EV charging.
- They share one WebGL context, one `THREE.WebGLRenderer`, one `THREE.Scene` and one camera.
- They also share one set of materials, programs, textures, environment map and mirror captures.
- Each chapter is a range of frames on one continuous "car film". Scroll picks the frame.
- Nothing is disposed or rebuilt when the story moves from one chapter to the next.
- Phase 0 measured 0 shader programs linked at every chapter change inside the car world.

A new persistent-environment layer would therefore not remove any repeated loading, because none exists inside the car world. What remains to optimise:

1. **First-time costs** at warm-up:
   - shader compiles batched into multi-second stalls on devices without background compiling;
   - the first mirror capture.
2. **Drawing what cannot be seen.**
   - Frustum culling already works.
   - But 27 to 71 % of the triangles drawn at each car view are hidden behind nearer geometry, such as the city behind the garage walls.
   - This is the target of the precomputed-visibility proof of concept (§5).
3. **Work outside the car world:**
   - car warm-up while the Earth is on screen;
   - two 3D scenes drawn during the desert-to-car cross-fade.

## 2. Current architecture

```
Page (Scene01Experience)
├─ WebGL context 1 · Earth (R3F)             17 programs · 67 geometries · 12 textures   Scene 01
├─ WebGL context 2 · desert (Scene03Blender) 78 programs · 34 geometries · 36 textures   Scenes 02–03 (dive + walk share one renderer)
└─ WebGL context 3 · car world (carScene.ts) 90 programs · 853 geometries · 20 textures  Scenes 04–08 (+ 09–11 when live)
      one THREE.Scene, one camera on the film path, 2,539 objects after all stages
      ├─ scene04 export (the city, garage, our car): 278 materials · 3,590 geometries · 3,600 placements · 240 frames
      │     stages s1 9.9 MB → s2 3.2 MB → s3 0.6 MB, decoded in a worker (unpack.worker.ts), built in ≤6 ms slices
      ├─ scene05 paid       appended: 18 materials (7 identical to world ones) · 106 geometries · 35k triangles · 6 labels
      ├─ scene06 hardware   appended: 2 materials (both identical) · 0 geometries · frames + labels only
      ├─ scene07 ticketless appended: 2 materials (both identical) · 0 geometries
      ├─ scene08 EV         appended: 14 materials (2 identical) · 50 geometries · 32k triangles · 2 labels · charging cable track
      ├─ per-frame visibility tracks (data.vis): pieces that switch on/off along the film (barrier, cable …)
      ├─ shared: environment map, shadow map (one sun), 2 mirror cube captures (frame 40 and the last frame), fleet, trails, steam
      └─ HTML overlays (labels, Arabic/English copy) outside WebGL, driven by the same scroll progress
```

Counts come from `rendererInventory()` with every live stage loaded. The car's 2,539 objects are:

- merged batches;
- instanced pieces;
- far boxes;
- palms;
- junction patches;
- the fleet;
- our car.

### How a later chapter joins the level

`carScene.ts` concatenates each later scene's data into the scene04 data:

- materials;
- geometries, as stages `s + base`;
- instances;
- visibility tracks;
- frames;
- labels;
- steam points.

A later chapter adds only its new pieces: the paid-parking machines, the EV charger and cable. The city, garage and our car are never exported twice. Geometry duplication between chapters: **0**.

## 3. The nine questions in the Phase 1 brief

| Question | Finding | Evidence |
|---|---|---|
| Which sequences share renderer and scene graph? | All car chapters (04–08) share one. The Earth and the desert each have their own WebGL context. Scenes 02 and 03 share the desert renderer. | `carScene.ts` appends `LATER_SCENES`; `rendererInventory()` shows 3 contexts |
| What is reused? | City, garage, our car, materials, all 90 programs, 20 textures, environment map, shadow map, mirror captures, fleet, trails | inventory; 0 links at chapter switches (Phase 0) |
| What is loaded, compiled or allocated repeatedly? | Nothing inside the car world. Across contexts each renderer compiles its own programs (WebGL cannot share programs between contexts), which is the deferred single-renderer question, not Phase 1. | Phase 0 link counts per checkpoint |
| Duplicated vehicles, garage, textures, materials, programs? | Vehicles and garage: none. Geometry: 0 duplicates. Materials: 13 identical copies in the later exports; they get the same cached program, so the cost is a few uniform uploads. | material comparison of the exports (Phase 0 investigation) |
| Reflection regeneration? | None per chapter. The mirror cube is captured twice (frame 40 on the road, last frame in the garage), once each. The vivo's 2.9 s "first mirror face" was the queued shader compiles finishing, not the capture. | `capture(40)`, `capture(last)`; Phase 0 §4 |
| Disposal and recreation on transitions? | None inside the car world. The desert frees its drawing buffers on phones after 30 hidden frames and rebuilds them on return (by design, ARS-095). | `Scene03BlenderCanvas.tsx` `release()` |
| Inactive objects still consuming resources? | Memory: the whole world stays resident by design (car context ≈ 60 MB textures + 18 MB buffers on the Mac estimate). Drawing: frustum culling removes off-screen objects, but 27–71 % of drawn triangles are hidden behind nearer geometry (§4). | `carAudit()` |
| Does repeated initialisation cause stalls? | No repeated initialisation. The stalls are first-time compiles batched together on devices without `KHR_parallel_shader_compile`, which is Phase 1 item 1. | Phase 0 §4.2: vivo waits 9.9 s cold, biggest 2.7 s |
| Would a persistent environment reduce CPU, GPU or memory? | It already exists. The remaining gains are visibility (GPU vertex and tiling work, draw calls) and the item 1 to 3 fixes, not a new architecture. | this document |

## 4. Visibility audit: what is drawn and what can be seen

Method, per view:

1. Render the frame.
2. Take the objects three.js actually draws (same visible, layer and frustum tests).
3. Draw the safe occluders into a depth buffer at full drawing-buffer size (2268×1473).
4. For each drawn object, an occlusion query (`ANY_SAMPLES_PASSED_CONSERVATIVE`) tests whether any pixel of it passes the depth test.
5. Render again.

Safe occluders are opaque, with no cut-outs, not moving and not switched per frame. "Visible" is the count of objects with at least one passing pixel.

| View | Film frame | Objects drawn | Objects visible | Triangles drawn | Triangles visible | Hidden share |
|---|---|---|---|---|---|---|
| hand-off desert → car | 0 | 968 | 356 | 7.52 M | 4.91 M | 35 % |
| car drive | 40 | 910 | 385 | 7.25 M | 5.31 M | 27 % |
| car overview | 120 | 996 | 624 | 7.04 M | 5.17 M | 27 % |
| car garage | 215 | 761 | 88 | 7.35 M | 2.10 M | **71 %** |
| paid | 359 | 616 | 259 | 5.90 M | 3.84 M | 35 % |
| hardware | 599 | 493 | 184 | 5.08 M | 3.33 M | 35 % |
| ticketless | 839 | 810 | 196 | 7.62 M | 3.84 M | 50 % |
| EV | 1,079 | 694 | 102 | 6.89 M | 2.19 M | **68 %** |

Main hidden categories:

- Garage and EV: the city's instanced pieces and merged batches behind the garage walls (3.3 M and 1.4 M triangles hidden). Among them are the interiors of parked cars (alcantara 206k, black trim 152k, leather 90k triangles) and palms.
- Horizon boxes: 25–91 drawn, 0 visible at every view (small: ≤ 0.09 M triangles).

What this means for each device:

- **Mac:** the car draws at 60 fps in every view, so there is no visible gain on the Mac.
- **vivo V23e (Mali-G57 MC2, tile-based):**
  - Phase 0 showed the car is mostly limited by pixel work: dpr 0.5 −53…−60 %, no MSAA −49…−56 %.
  - The remaining share includes vertex shading and tiling, which scale with triangles submitted.
  - Phase 0's `cull=all` changed nothing, because three already frustum-culls. The hidden triangles are inside the frustum.
  - A precomputed visible set is the only way to stop submitting them.
  - The gain must be measured on the vivo before any claim (§5).

## 5. Proposed architecture

Keep the persistent level as it is. Add only what the evidence supports, each behind a switch (`?p1=…`, see `ROLLBACK.md`):

| # | Change | Technique | Status |
|---|---|---|---|
| 1 | One shader program per task on devices without background compiling (car `show()`, stand-ins, mirrors, trails, fleet, desert prewarm, shadow-depth proxies) | progressive initialisation | committed `7f78f05`; **off by default** (`fa3fef5`): the vivo's total shader waits grew 3–5× (report §3.5); **removed** in the merge candidate (`b7a33e7`) |
| 2 | Car GPU warm-up and finishing paused while the Earth is on screen | selective activation | committed `d349ad2`; **off by default** (`8e991ee`): deadlocks with the scroll gate on the vivo (report §3.5); **removed** in the merge candidate (`041314c`) |
| 3 | Desert keeps its last frame during the 8 % car cross-fade | selective activation | committed `b5afcec`; Mac: hand-off 47 → 60 fps; on in the merge candidate |
| 4 | Batch building in the decode worker | off-main-thread preparation | committed `196f731`; byte-identical (digest); Mac main-thread placing 393 → 28 ms, first car view 1.49 → 1.09 s; on in the merge candidate |
| 5 | Precomputed visibility (PVS) along the fixed film path, proof of concept behind `?p1=+pvs` | precomputed visibility along fixed camera paths, spatial visibility management | committed `7d2e4dd`, off; car views pixel-identical (AR/EN, 16:9 and portrait); **vivo car views 1.4–3.6× faster** (report §3.5 Run D2); **on in the merge candidate** (`058be35`), table served as `public/data/pvs-car.json` (`DERIVATIVES.md`) |

Not recommended now, with reasons:

| Technique | Why not |
|---|---|
| A new persistent-world container | Already persistent. Moving the Earth and desert into the same context is the deferred single-renderer migration (out of Phase 1 scope). |
| Streaming the city in and out | The whole world is 13.7 MB of geometry data and the car context's textures are about 60 MB (Mac estimate). Unloading and reloading would bring back compile and upload stalls. Streaming only matters when scenes 09–11 join, and they already arrive as appended chapters. |
| Static batching | Already done: merged batches per material (`mergeSliced`). |
| Instancing | Already done for repeated pieces (instanced meshes). |
| Object pooling | Nothing is created per frame or per chapter. |
| Material de-duplication | 13 identical materials share programs already. The saving is negligible and the change touches every later chapter's material indices. |
| Selective reflection updates | Already selective: two captures in total. Phase 0 candidate I (capture once) remains an owner decision because the road and garage reflections differ. |
| Baked or static lighting textures | Would need Blender work (owner and GPT production) and new assets. Proposed only, not started. |

### Memory bound

The level is bounded by its content, not by time:

- no allocation per frame or per chapter;
- the Phase 0 soak held the Android heap at 26.3 MB for 5 minutes.

Rules for future chapters (09–11):

- append the chapter's new pieces only, as today;
- keep each chapter's geometry data under the scene05 or scene08 size (≤ 150 KB compressed) unless the owner approves more;
- add no per-chapter mirror capture or environment map.

A PVS table adds about 320 bytes per film frame (one bit per object), so under 0.5 MB for the whole film before compression. Measured: the run-length table for the whole film is 152 KB as JSON, 41 KB gzipped.

## 6. Proof-of-concept plan (item 5)

1. Compute, offline on the Mac (Playwright, the diagnostics build), the visible set of every film frame and half-frame, using the method in §4:
   - a 16:9 frustum, which contains every screen shape, because the film keeps the width on wider screens and the height on narrower ones;
   - the union with neighbouring frames.
2. Keep the data outside the repository's asset folders: in `perf-results/phase1/pvs/`, copied into the served test build only.
   - It is derived data, keyed by the car files' manifest.
   - It is not an asset change.
3. In the build, behind `?p1=+pvs` (default off), hide the objects that the current frame's set marks as hidden.
   - Never for moving or switched pieces (our car, wheels, barrier, fleet, toggled pieces, trails, steam).
   - Never during mirror captures.
4. Compare with the same build without the switch:
   - Mac, on frozen-ambient frames: pixels must be identical in Arabic and English;
   - the vivo: frame time, p95/p99, normal, fast and reverse scroll passes, soak.
5. Production use needs the measured gain and the owner's approval. The visibility data would be a new derived file, listed in the source-to-derivative map.
