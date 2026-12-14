# Remaining scenes: inventory and engine-compatibility matrix (2026-12-11)

- **Milestone:** ARS-124, remaining scene integration and engine compatibility.
- **Branch:** `feature/remaining-scenes-engine-integration`, cut from the released `main` `fdb71aa` (tag `release-2026-12-11-rc1`).
- **Boundary:** development and testing on this branch only. Nothing is merged or deployed before engineering validation and the owner's final approval.

**Sources:**
- story order and lengths: `src/lib/story/scenes.ts`;
- publication roadmap: master plan §29;
- scene plan and placement: `docs/reports/SCENES_5_TO_15_PLAN_AND_21_DEC_SCHEDULE_2026-12-06.md` §3, §9, §12;
- service beats and Figma nodes: master plan §27;
- build history: the working branch `services/2026-12-07-batch-a` (ARS-077…118).

No scene is invented and no approved narrative is changed. Order, places and lengths are the ones in `scenes.ts` and the plan.

**Asset baseline for this milestone** (taken from the released `main`, before any work): `asset_integrity_baseline_rc1.tsv`.
- **Files:** 2,382 — 72 Blender, 76 models, 362 shipped runtime and 1,872 media.
- **Blender checksums:** `blender_checksums_rc1.sha256`, 68 files, paths relative to `~/ARSANN`; equal to the Phase 0 baseline. Verify with `cd ~/ARSANN && shasum -a 256 -c website/docs/audit/2026-12-11-scenes/blender_checksums_rc1.sha256`.
- **Copies** in `~/ARSANN/_backups/2026-12-11-rc1-release/`.

## 1. Inventory

| # | Scene (`scenes.ts` id) | State | Where it lives |
|---|---|---|---|
| 01–04 | Earth, landing, horse, car | **published** | `main` |
| 05–08 | Paid parking, hardware, ticketless, EV | **published** | `main` (Phases 1–3 measured on them) |
| 09 | Valet (`valet`, 900 vh, batch B) | **built, not published** (ARS-098, 099) | code in `main` (`live: false`); export `public/models/scene09` only on the working branch |
| 10 | On-street (`onstreet`, 850 vh, batch B) | **built, not published** (ARS-100, 101) | as 09; `public/models/scene10` |
| 11 | Steam wash (`wash`, 800 vh, batch B) | **built, not published** (ARS-109, 110) | as 09; `public/models/scene11`; Arabic copy awaits owner/PM review (master plan §29) |
| 12 | Digital layer and panels (`digital`, 400 vh, batch C) | **built, not published** (ARS-143) | night as a lighting state, data layer (route lines, rings), 4 cards × 2 faces; `public/models/scene12`; Arabic copy awaits owner/PM review (master plan §38) |
| 13 | App (`app`, 350 vh, batch C) | **built, not published** (ARS-144) | the app (page UI) picks Al Andalus Tower · P2, the camera flies down to its entrance at night; `public/models/scene13`; Arabic copy awaits owner/PM review (master plan §39) |
| 14 | Scale (`scale`, 300 vh, batch C) | **built, not published** (ARS-145) | Scene 13's garage fades to dark, our Scene 01 Earth comes up over the Kingdom at night (sun moved, city lights, gold border, labels, arcs) with four counters; no new asset; counter figures and Arabic await owner review (master plan §40) |
| 15 | Sectors (`sectors`, 500 vh, batch D) | **built, not published** (ARS-146) | through the dark from Scene 14's Earth to the city by day, seen from high above; a high three-quarter camera glides up the boulevard and pauses over one existing place per sector (route order, 8 labels, card 01 / 08 with a dash row); `public/models/scene15`; Arabic awaits owner/PM review (master plan §41) |
| 16 | Corridor (`corridor`, 300 vh, batch D) | **built, not published** (ARS-147) | through the dark from Scene 15's last view to a new four-lane desert road into our city at dusk (the filler houses cleared about 150 m either side from the cut); the camera moves north at driving height toward Kingdom Centre; heading "We don't just manage parking. We orchestrate arrival."; `public/models/scene16`; Arabic awaits owner/PM review (master plan §42) |
| 17 | Final card, menu, free exploring (`final`) | **not built** | web only |

**Facts behind the matrix:**
- **Persistent world:** scenes 09–11 are not separate worlds. They are later stages of the one car world (`LATER_SCENES` in `src/lib/scene04/carFiles.ts`, loaded by `carScene.ts` only when `live`).
  - Each is a small packed stage: 09 = 62 KB, 10 = 583 KB, 11 = 98 KB.
  - They share the car renderer, the city, the materials, the lighting and the shader programs, and continue the same camera film: 09 = film frames 1201–1744, 10 = 1745–1984, 11 = from 1985.
- **Same base world:** the base car world (`public/models/scene04`–`scene08`) is byte-identical on `main` and on the working branch. The 09–11 stages were packed against the world that is live now.
- **Visibility table:** `public/data/pvs-car.json` covers film frames 0–1200, the end of EV. Its fingerprint hashes every piece id plus the film length (`pvs.ts`). Switching any of 09–11 on therefore makes the table not match. The site then falls back safely (the car draws everything, `[pvs] the table does not match this scene: off`), but the whole car world loses the Phase 1 speed-up until a new table is made.
- **Copy and sound:**
  - Copy for 09–11 is in `src/content/scene05.ts`, English and Arabic; the Arabic is drafted for owner/PM review.
  - No scene-specific sound exists for 09–11. The car sound layer and the W9 audio gate already cover them.

## 2. Engine compatibility: scenes 09–11 (built)

✓ = shared automatically through the car world's build path (to be confirmed by measurement on each scene); **work** = engineering needed; — = not relevant to the scene.

| System | 09 Valet | 10 On-street | 11 Steam wash |
|---|---|---|---|
| Renderer and scheduler (one car renderer, render order 30) | ✓ | ✓ | ✓ |
| GSAP/ScrollTrigger timeline, Lenis, scroll gate | ✓ `storyProgress('valet')` | ✓ | ✓ |
| Quality governor (Ultra desktop, Medium/Low weak phones, FXAA/MSAA policy) | ✓ per renderer, not per scene | ✓ | ✓ |
| Geometry worker (`workerbuild`), batching, instancing (`instmerge`) | ✓ same stage loader | ✓ (street cells: check `instmerge` counts) | ✓ |
| `onepalette` (phones), `freeze`, `shadowidle`, `shadowwalk`, `pvsmemo`, `trailmerge` | ✓, to confirm with draw counts | ✓, to confirm | ✓; steam is animated, so check `shadowidle`/`freeze` keep it moving |
| **Visibility table (PVS)** | **work:** new versioned table covering frames 0 to the end of 11; old table kept for rollback | **work** (same table) | **work** (same table) |
| Shader preparation (`desertwarm`/`shadowdepth`/car warm-up) | ✓ car warm-up covers stage materials; check first-use waits | ✓, check | **work?** check the steam material's first use |
| Readiness gate, controlled preloading | ✓ later stages download in the background during the car scene | ✓ | ✓ |
| Transitions | ✓ continuous film inside the car world | ✓ | ✓ |
| Audio and suspended-context protection | ✓ car layer, audio gate | ✓ | ✓ |
| Arabic/English | ✓ copy in `scene05.ts` (AR drafted) | ✓ (AR drafted) | **owner/PM Arabic review** |
| Deterministic capture and golden frames | **work:** new references for 09–11, without replacing the approved ones; check that the existing references keep their shots once the story is longer | **work** | **work** |
| Performance (vivo, Medium) | **work:** normal-pass measurement against the RC1 baseline | **work** | **work:** steam on weak phones |
| Figma | check against `72:850` (valet) | check against `72:878` (street) and `72:906` (EV) | check against `72:934` (car wash) |

## 3. Scenes 12–17 (not built)

| # | What engineering can do | Blocked on |
|---|---|---|
| 12 Digital layer, 13 App | plan the night variant inside the same car world (lighting state and selective visibility, no second renderer); page UI panels as HTML, like the labels | Blender batch C (night city); any Blender work needs the owner's explicit approval (`website/CLAUDE.md` §2) |
| 14 Scale | web only: Scene 01's Earth renderer at night with counters, no new renderer | Figma frame and copy for the scene |
| 15 Sectors | the car world (services work copy): a new camera rail and 8 label points, no new geometry | nothing: built as ARS-146 (master plan §41) |
| 16 Corridor | the car world (services work copy): a new corridor road (deck, markings, median barrier, 85 lamps) and a clearing box, switched on at the cut; new camera rail | nothing: built as ARS-147 (master plan §42) |
| 17 Final card, menu, free exploring | web only (menu exists; final card is page UI) | Figma frame and copy |

## 4. Order of work

1. **09 Valet:**
   - bring its export onto this branch, switch it on, generate the new versioned visibility table (old one kept);
   - check every row in §2, add golden references, measure, verify integrity;
   - commit it as its own reversible change.
2. **10 On-street:** the same steps; the table is regenerated again for the longer film.
3. **11 Steam wash:** the same steps; Arabic copy to the owner/PM.
4. **Local preview of 09–11** for the owner's review.
5. **12–17:** only after the Blender batches or Figma frames they depend on exist and are approved.

Each scene can be reverted alone: `live: false` in `scenes.ts`, or reverting its commit. The released table stays in the merged file's `versions` list, so the published scenes keep their visibility data.

## 5. Progress

### Scene 09 Valet: integrated on this branch (2026-12-11)

**Change.** The export `public/models/scene09` is added (byte-identical to the working branch), and `live: true` is set. The scene loads as a later stage of the one car world: no new renderer, and the same materials, programs, presets and switches.

**Visibility table.** A new versioned table is in place (`PVS_TABLES.md`). While making it, a fault in the generator was found and fixed: `instmerge` stand-ins were never queried. Production is not affected.

**Reference frames.** `src/lib/engine/referenceFrames.ts` now ties each approved reference to its scene and its place inside that scene. With only scenes 01–08 live, the approved positions are used exactly as before. When later scenes make the story longer, every reference keeps its shot: each reference lands on the same car film frame as in RC1. New references `valet-city` and `valet-podium` are added. References for 10 and 11 are listed and appear when those scenes go live.

**Pixel checks** (with and without the table):
- desktop: 7 of 10 identical;
- phone: 9 of 10 identical;
- the only differences are 1–22 isolated horizon pixels, the known limitation in `PVS_TABLES.md` §4.

**Golden frames**, Scene 09 build against the approved RC1 set (desktop EN, phone EN, desktop AR). Each line below is either noise seen between two production runs, a few pixels from that same limitation, or Scene 09's own street:

| Frames | Desktop EN | Phone EN | Desktop AR | Reading |
|---|---|---|---|---|
| earth-start, earth-approach, rein-close | identical | identical | earth-start 152 px ≤ 12/255 | — |
| horse-face | 391,542 px ≤ 6/255 | identical | identical | the same noise as production against production |
| earth-arcs, earth-network, earth-clouds | 0.8–15 % | 0.4–5 % | 0.4–16 % | Earth noise: production against production gave 1.6–17 % |
| car-cockpit, car-garage, dive, earth-dive-handoff, horse-wide | ≤ 61 px, ≤ 428 px, 695 px, 6,903 px | ≤ 610 px | same as desktop EN | single pixels and traffic edges; the `horse-wide` difference also appears in production subset runs |
| **dive-landing** (city overview, film frame 93) | 0.64 % | 2.2 % | 0.64 % | **Scene 09's new side street to the hotel** (ARS-099) is visible from above |
| **car-boulevard** (Scene 07 garage, film frame 875) | 0.12 % | 0.02 % | 0.12 % | the same street, seen through the garage opening on the left |

**For the owner's review.** Switching Scene 09 on adds its side street to the shared city. It therefore also appears in two earlier published shots: the city overview in Scene 04, and the view out of the garage in Scene 07. That is how the scene was built in Blender (ARS-099); it is not an engine change. The approved references are unchanged.

**Captures**, in the untracked `perf-results/golden/` (gitignored):
- `2026-12-11-rc1-approved/`: the approved RC1 and production sets, moved there so they are not lost;
- `2026-12-11-scene09-new/`: the new valet references in EN desktop, EN phone and AR desktop. The Arabic copy sits in the left column, like the published scenes.

**Integrity** after the disk clean-up:
- 2,381 of 2,382 baseline files unchanged;
- the only changes are the regenerated table and the 5 new Scene 09 export files;
- Blender 68 of 68 OK; tracked `.blend` blob `cb07717d` unchanged.

**Revert.** Set `live: false` for `valet` in `src/lib/story/scenes.ts`, or revert the scene's commits. See `PVS_TABLES.md` §5 for the table.
