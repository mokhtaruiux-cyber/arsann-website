# Draw-call and CPU milestone plan: car world at a sustained 30 fps on vivo-class phones (2026-12-11, proposal)

Phase 3 of the device-adaptive rendering plan (master plan §30.4). Issue: ARS-122. **Status (2026-12-11):** W0, W1, W2, W5, W6, W7 and part of W3 (W3a) are built on `perf/2026-12-11-phase3-drawcalls` (local). Results: `docs/audit/2026-12-11-phase3/PHASE3_REPORT.md` and master plan §30.5. W3 texture arrays, W4 and W8 are not started. The text below is the original plan. Every figure marked **measured** comes from the Phase 2 runs; every figure marked **projected** is an estimate to be confirmed by the ABBA runs of the item that claims it.

## 1. Why this milestone

On the vivo V23e (Mali-G57 MC2, Chrome 158), the Phase 2 candidate improves the car views:
- 14.5 → 21.9 fps;
- p95 145 → 61 ms;
- desert → car hand-off 9.6 → 18.8 fps.

But no preset brings a car chapter to 30 fps. On the vivo the car chapters run at 16–29 fps, whatever the resolution or anti-aliasing.

**The limit is the main thread, not pixels** (measured: 12 vivo runs, 72 car samples):

- car CPU submission per frame ≈ **14.0 ms fixed + 47 µs per draw call** (least-squares fit, r = 0.83);
- the rest of the page (scroll, story, HTML) adds 7–9 ms per frame;
- at the current draw counts this gives 21–46 ms of car CPU per frame, whatever the resolution or MSAA.

**Target:** each car chapter holds 30 fps on the vivo, with a p95 frame time of at most 40 ms (1.2× the budget), in normal, fast and reverse scrolling. Nothing in the look may change unless the owner approves it.

## 2. What the car world already does (audit, `src/lib/scene04/carScene.ts`)

Extend these; do not add parallel systems.

| Technique | Where | State |
|---|---|---|
| Static batching | `build()`: small or rarely repeated pieces are merged per group, material and spatial cell (`mergeSliced`, ARS-112); built in the decode worker (ARS-120 item 4) | on; static merged batches are 36–213 draws per chapter |
| Material consolidation | `shared()`: plain untextured materials fold into a "palette" material keyed by roughness and metalness, with the colour in vertex colours | on; textured families (`T wall 0–4`, `T window …`, `T roof …`, `T water …`, `FC …`) are not consolidated |
| GPU instancing | repeated pieces become `InstancedMesh`; sets over 90 k triangles are split into 250 m cells (`byCell`) | on; 20–298 instanced draws per chapter, median 14 instances per draw, 16 % with ≤ 2 instances |
| Spatial partitioning | 250 m cells for split instance sets; cells for merged static batches | on, one fixed cell size |
| Precomputed visibility | `pvs.ts` + `public/data/pvs-car.json` (ARS-120 item 5): per film frame, which of 2,346 pieces can be seen | live since `fc277ec`; per piece, not per instance |
| Shadow casters | only moving pieces cast (`casts()`); static shadows are baked into materials (`bakeShadows`) | on; the sun shadow is still redrawn every frame |
| Traffic | instanced fleet, near and far copies, driven along lanes (ARS-106) | on; instance matrices re-uploaded every frame while live |
| Labels | page text, not 3D | on |
| Shader warm-up | batched `compileAsync` plus stand-ins for shadow and instancing variants | on; 87 programs |
| Reflections | two cube captures (12 faces) once after loading (ARS-112) | on |
| Scene graph | `matrixAutoUpdate = false` on the world groups | on; 2,559 objects in the graph, about 1,600 visible meshes frustum-tested every frame |

## 3. Per-chapter baseline

Draw audit on the Mac (phone portrait, one forced frame per chapter, every `renderBufferDirect` recorded), plus vivo CPU from the Phase 2 runs.

| Chapter | Draws per frame: main + sun shadow | Static merged / instanced | Hero car | Traffic | Effects | Transparent | Materials | Triangles: main + shadow | vivo car CPU p50 (measured) |
|---|---|---|---|---|---|---|---|---|---|
| hand-off desert → car | 404 (364 + 40) | 141 / 181 | 27 | 13 | 2 | 26 | 110 | 4.44 M + 0.92 M | 37.5 ms |
| drive | 413 (373 + 40) | 148 / 188 | 22 | 13 | 2 | 24 | 109 | 4.78 M + 0.92 M | 35.2 ms |
| city overview | 684 (643 + 41) | 213 / 298 | 52 | 13 | 67 | 99 | 149 | 5.74 M + 0.94 M | 46.1 ms |
| garage | 166 (138 + 28) | 36 / 33 | 51 | 0 | 18 | 50 | 76 | 2.31 M + 0.76 M | 22.8 ms |
| paid | 296 (268 + 28) | 102 / 164 | 0 | 0 | 2 | 14 | 90 | 4.14 M + 0.76 M | 28.1 ms |
| hardware | 238 (210 + 28) | 57 / 152 | 0 | 0 | 1 | 0 | 63 | 3.75 M + 0.76 M | (not in the quick set) |
| ticketless | 270 (242 + 28) | 98 / 83 | 52 | 0 | 9 | 40 | 140 | 4.31 M + 0.76 M | (not in the quick set) |
| EV | 135 (107 + 28) | 41 / 20 | 44 | 0 | 2 | 32 | 68 | 1.95 M + 0.76 M | 21.2 ms |

Notes:

- In paid and hardware the hero car is off screen, but its shadow is still drawn: 28 draws and 0.76 M triangles every frame.
- By material family, the static draws are dominated by `T wall`, `FC`, `palette`, `T window`, `T roof` and `T water`.

## 4. Budget per chapter (30 fps on the vivo)

The frame is 33.3 ms. The page outside the car takes about 8 ms, and about 3 ms is kept as headroom. That leaves the car render a **CPU budget of 20 ms p50 and 26 ms p95**.

From the measured model, 20 ms allows only about 128 draws while the fixed part stays at 14 ms. The plan therefore cuts both terms:

| Term | Now (measured) | Budget |
|---|---|---|
| Fixed CPU per car frame | 14 ms | **≤ 8 ms** |
| Draws per frame (main + shadow) | 135–684 | **≤ 250** (8 ms + 250 × 47 µs ≈ 19.7 ms, projected) |
| Triangles per frame (main + shadow) | 2.7–6.7 M | **≤ 3 M**, provisional: GPU time cannot be timed on Chrome for Android; this is checked through drawn fps and p95 at Medium |
| Shader links after the car world is ready | 0 (Phase 1) | 0 |

| Chapter | Draws now → budget | Triangles now → budget |
|---|---|---|
| hand-off desert → car | 404 → 250 | 5.4 M → 3 M |
| drive | 413 → 250 | 5.7 M → 3 M |
| city overview | 684 → 250 | 6.7 M → 3 M |
| garage | 166 → 166 (already inside) | 3.1 M → 3 M |
| paid | 296 → 250 | 4.9 M → 3 M |
| hardware | 238 → 238 | 4.5 M → 3 M |
| ticketless | 270 → 250 | 5.1 M → 3 M |
| EV | 135 → 135 | 2.7 M (inside) |

## 5. Work items (in order; each is one commit with a `?p3=` switch, measured ABBA on the vivo before the next)

| # | Item | Extends | Expected effect (projected) | Visual change |
|---|---|---|---|---|
| W0 | **CPU profile per chapter on the vivo** (DevTools protocol `Profiler`, ARSANN tab only): split the 14 ms fixed cost. Candidates: graph traversal, frustum tests on about 1,600 meshes, render-list sorting, PVS hide/restore of 2,346 pieces, traffic matrix upload, trails, steam | Phase 0 tooling | measurement only; decides the order of W2–W6 | none |
| W1 | **Sun shadow drawn only when a caster moved** (car parked, traffic off): keep the shadow map otherwise | `casts()`, shadow setup | −28 draws, −0.76 M triangles per frame in paid, hardware, ticketless and EV | none (identical by construction; golden frames must match) |
| W2 | **Multi-draw batches**: one three.js `BatchedMesh` per static material, covering its merged cells and instance sets, drawn with `WEBGL_multi_draw`. Visibility per item from the PVS and the frustum | static batching, instancing, `pvs.ts` | static draws in street views 322–511 → about the number of static materials in view (60–110); the fixed JS cost per draw falls too | none (same geometry, materials and order of opaque draws; golden frames must match) |
| W3 | **Texture-family consolidation**: one material per textured family (`T wall`, `T window`, `T roof`, `T water`, `FC`), with a `DataArrayTexture` built in memory at load from the existing textures, and a layer index per item | `shared()` palette idea | a further −30 to −40 % of static draws in street views; fewer programs | none if the sampling matches (array layers keep each texture's size and filtering); golden frames must match |
| W4 | **PVS per item**: visibility per `BatchedMesh` item instead of per piece; cell size retuned for CPU-bound devices; table regenerated as a new, versioned derived file | `pvs.ts`, `DERIVATIVES.md` | fewer triangles at the same draw count | none |
| W5 | **Smaller per-frame scene work**: keep only the current film segment's pieces in the traversed graph (2,559 objects traversed against 107–643 drawn); diff PVS visibility instead of hide/restore every frame; upload traffic matrices only for cars in view | render loop, `pvs.ts`, `drive()` | fixed cost 14 → ≤ 8 ms (to be confirmed by W0) | none |
| W6 | **Effects**: the city overview's 67 small gold trail and marker draws become one geometry per set; transparent sorting reduced | `lightTrails.ts` | overview −60 draws | none |
| W7 | **Shader, reflection and first-draw stalls**: fewer program variants (palette × baked × cut combinations); the 12 mirror faces spread over idle frames, at a lower resolution on Medium if the owner agrees. Also the two stalls measured in every vivo scroll pass, today and candidate alike: one frame of 1.0–1.6 s when the desert landing first draws, and about 0.5 s at the desert → car hand-off | warm-up, ARS-112 capture, desert pre-warm (E1) | 87 → fewer programs; no stall over 100 ms at the landing or the hand-off (to be measured) | mirrors only, and only with owner OK |
| W8 | **GPU side, after the CPU items**: per-item distance culling of small props through `BatchedMesh`; LODs for far city blocks go to the Blender production team's queue (§9.0) | W2 | triangles toward ≤ 3 M | distance culling of tiny far props: owner OK |

Rules:

- **Projections:** every number in the "Expected effect" column is a projection until its ABBA run.
- **No visual change** means pixel-identical car views, in AR and EN, on the desktop, phone portrait and phone landscape, against the item's own switch-off run.
- **Fallback:** W2 needs `WEBGL_multi_draw` on the vivo; check it first in W0. Without it, three.js emulates multi-draw in JavaScript, and W2's CPU gain shrinks to its culling gain.

### 5.1 W0 result: where the vivo's car frame goes (measured 2026-12-11)

**Method.** Phase 2 candidate default (Medium) on the vivo, ARSANN tab only, unplugged. The probe forces 60 car frames per chapter at the frame the page stands on and wraps three.js's own calls:
- `render`, `shadowMap.render`, `renderBufferDirect`, `updateMatrixWorld`;
- each draw is classed by what changed since the previous draw: a new shader program, a new material in the same program, or the same material.

The probe is `w0probe.js`, kept with the run outputs.

**Split of the car frame** (car ms per frame, rounded):

| chapter | car | draws | walk + sort | of which matrices | shadow pass | own JS |
|---|---|---|---|---|---|---|
| handoff | 42 | 24 (370 draws) | 13 | 6 | 3.7 | 2.1 |
| drive | 40 | 22 | 12 | 6 | 3.5 | 2.2 |
| overview | 41–54 | 26 (654 draws) | 11 | 1.4–6 | 2.9 | 1.4 |
| garage | 29–31 | 17 | 9 | 3 | 2.4 | 2.2 |
| paid | 27–35 | 18 | 12 | 7 | 2.6 | 2.3 |
| ticketless | 35–41 | 22 | 9 | 4 | 2.2 | 1.6 |
| EV | 13–26 | 8 | 3 | 6 | 1.2 | 0.9 |

**Cost per draw.** Of the vivo's draw time:

| draw kind | cost per draw | example: handoff |
|---|---|---|
| first draw of a material in a new shader program | 126–172 µs | 100 draws, 13.9 ms |
| first draw of a material in the same program | 60–75 µs | 43 draws, 3.2 ms |
| another draw of the same material | 21–28 µs | 227 draws, 4.9 ms |

**What decides the order of the work:**
- **Materials, not draws.** Each distinct material in view costs about 70–150 µs per frame (its uniforms are uploaded again), whatever the order. 64–154 materials are in view.
- **Plain draw count matters less.** It costs about 22 µs per extra draw.
- **Scene walk.** It costs 9–16 ms, of which three.js rebuilt the matrices of 2,552 objects that never move: 1.5–7 ms.
- **Multi-draw.** `WEBGL_multi_draw` is available on the vivo.
- **Draw order is not the lever.** Grouping the opaque draws by shader program (tried, W2a) turned 41–56 program changes per frame into material changes but saved nothing measurable. On drive and overview it was 1–2 ms slower, so it was dropped. Draw order also decides which of two exactly overlapping surfaces wins, so it changed 0.006–0.024 % of the pixels.

## 6. Quality changes inside a continuous sequence

- **Phase 2 candidate:** weak profiled phones (Medium, Low) hold one pixel ratio per renderer for the whole sequence. Desktops never step.
- **Still today's behaviour:** non-weak phones keep the pixel-ratio controller (`adaptiveDpr.ts`, ARS-072). It steps the resolution by 0.2 in the middle of a chapter whenever about 45 frames are slow.
- **Proposed** (owner OK needed, part of W5): for those phones too, settle the pixel ratio in the first seconds of a renderer or at a hand-off cross-fade, then hold it through the chapter.

## 7. Asset protection

- **Original files:** no Blender file, approved GLB, texture or source asset is modified.
- **Built in memory:** W3's texture arrays are made at load from the shipped textures and never written to disk.
- **Derived file:** W4 produces the only derived file, a new versioned visibility table with its source hashes in `DERIVATIVES.md`. The current table is kept, and the switch-off path reads it.
- **Integrity runs:** the asset integrity check (2,376 files) runs before W0 and after every item. Any changed file stops the milestone.

## 8. Validation per item

- **vivo:** ABBA quick checkpoints, unplugged where possible, ARSANN tab only. Each item is compared with its own switch off.
- **Scroll passes:** normal, fast and reverse, plus a 5-minute soak, on the vivo and the Mac.
- **Golden frames:** AR and EN on the desktop, phone portrait and phone landscape.
- **More hardware:** an iPhone and a mid-range Android when available. They also set the provisional Medium and Low limits of `?quality=auto`.

## 9. Order and size

| Order | Item | Size |
|---|---|---|
| 1 | W0 | 0.5 day |
| 2 | W1 | 0.5 day |
| 3 | W2 | 2–3 days |
| 4 | W5 | 1 day |
| 5 | W3 | 2 days |
| 6 | W4 | 1 day |
| 7 | W6, W7 | 1–2 days |
| later | W8 | — |

Each item can stop the milestone early if the vivo already holds 30 fps.
