# Phase 3 rollback procedure (ARS-122, draw-call milestone)

Branch `perf/2026-12-11-phase3-drawcalls`, local only, built on the Phase 2 candidate `candidate/2026-12-11-phase2` (`e6fc4c8`). Nothing in this phase is merged, pushed or deployed.

Every change has its own switch, read once per page load in `src/lib/engine/features.ts` (`PHASE3`). There are three ways back, from fastest to most permanent. Each one restores exactly the Phase 2 behaviour for that change.

## 1. In the browser, no build (every build, diagnostics or not)

| Address-bar switch | Turns off | Commit |
|---|---|---|
| `?p3=off` | every Phase 3 change at once (Phase 2 behaviour) | — |
| `?p3=-freeze` | W5: static car-world pieces keep their placed matrix; the scene root no longer forces a full world-matrix walk | `02904d4` |
| `?p3=-shadowidle` | W1: the sun's shadow map is drawn again only when the sun or a caster moved, appeared or disappeared | `88b9ffa` |
| `?p3=-pvsmemo` | W5: the visibility table's leave-out list is kept while the film stays within the same samples | `9aa6785` |
| `?p3=-onepalette` | W3a (phone presets only): one palette material per group, roughness and metalness per vertex; distance-limited street materials folded into a second palette | `7fd6def` |
| `?p3=-shadowwalk` | W1: the street sits in its own group that the sun's shadow pass skips | `47f6a03` |
| `?p3=+cellcull` | W5 cell culling, **off by default** since `3bc52cd` (`+` turns it on for tests) | `47f6a03`, `3bc52cd` |
| `?p3=-ktenv` | W7: the Kingdom Centre's glass uses the scene's prefiltered sky | `1dc7ab8` |
| `?p3=-shadowdepth` | W7: the shadow pass's programs compile with the rest of the car's shaders | `1dc7ab8` |
| `?p3=-trailmerge` | W6: each gold light trail of the city overview is one draw | `9ef2c56` |
| `?p3=-desertwarm` | W7: the desert pre-warm compiles and uses the programs its first frames need, arcs and cloud deck included | `72623f6`, `affd816` |
| `?p3=-instmerge` | W2: the street's instanced cells draw as one instanced draw per geometry and material (each camera, mirror faces included, culls with its own frustum) | `08d7295`, `6c1e8bf` |
| `?p3=+rtwarm` | W7: the car's warm-up also uses each material's render-target program (and the sky's) before the mirror captures. **Off by default** since `d27f82d`: it made the vivo wait longer at the hand-off (Phase 3 report §4.2); `+` turns it on for tests | `18c2538`, `d27f82d` |
| `?p3=-audiogate` | W9: the sound loops set volumes and filter frequencies only while the audio context runs | `63f5f3b` |

Switches combine, for example `?p3=-instmerge,-onepalette`. A `+` typed in the address bar arrives as a space; the parser treats ` name` as `+name`.

**Verified independent (2026-12-11, Mac):** at the head of the branch, each switch turned off on its own (`+cellcull` and `+rtwarm` turned on) against the default, car pixel-identity tool (`scripts/perf/car-identity.mjs`, 8 car checkpoints), desktop and phone Medium. Every switch gave 0 differing pixels, except `-onepalette` on the phone presets. That one is not pixel-identical by design; see the Phase 3 report §6.

Diagnostics builds (`PERF=1`) record the active switches in every result file.

## 2. Change a default (one line, no code removed)

Set the switch to `false` in `PHASE3` in `src/lib/engine/features.ts`. The code stays in the build but is unused. This is how `cellcull` (`3bc52cd`) and `rtwarm` (`d27f82d`) were turned off.

## 3. Remove the code (git revert)

The Phase 3 commits, oldest first, each with its switch:

| Commit | Change | `git revert` alone on the branch head |
|---|---|---|
| `06b61fb` | W0 measurement (docs only) | keep |
| `adc8401` | the `?p3=` switch group, car pixel-identity tool, `--p3` in the desktop runner | keep (the switches below depend on it) |
| `02904d4` | W5 freeze | conflicts in `carScene.ts`: revert the later commits first |
| `88b9ffa` | W1 shadowidle | conflicts in `carScene.ts`: revert the later commits first |
| `9aa6785` | W5 pvsmemo | applies cleanly, typechecks |
| `7fd6def` | W3a onepalette + merged visibility table `public/data/pvs-car.json` | applies cleanly, typechecks; restores the Phase 1 table |
| `47f6a03` | W1 shadowwalk + W5 cellcull | conflicts in `carScene.ts` and `features.ts`: revert the later commits first |
| `1dc7ab8` | W7 ktenv + shadowdepth | one conflict in `features.ts` (the neighbouring switch lines) |
| `9ef2c56` | W6 trailmerge | one conflict in `features.ts` (the neighbouring switch lines) |
| `72623f6` | W7 desert pre-warm | conflicts with `affd816` in `Scene03BlenderCanvas.tsx`, and one line in `features.ts` (the neighbouring `rtwarm` line): revert `d27f82d`, `18c2538` and `affd816` first |
| `affd816` | W7 desert pre-warm: arcs and cloud deck | applies cleanly, typechecks |
| `3bc52cd` | W5 cellcull default off | applies cleanly, typechecks |
| `08d7295` | W2 instmerge | one conflict in `carScene.ts` (`fillMerges`): revert `6c1e8bf` first |
| `18c2538` | W7 rtwarm | one conflict in `features.ts` (its own switch line): revert `d27f82d` first |
| `d27f82d` | W7 rtwarm default off | applies cleanly, typechecks (turns `rtwarm` back on) |
| `6c1e8bf` | W2: mirror faces cull merged stand-ins | applies cleanly, typechecks (the faces take every shown stand-in again: same pixels, 24 % more triangles in the captures) |
| `63f5f3b` | W9 audiogate | the newest code commit: reverts cleanly (touches `features.ts`, `carLayer.ts`, `Scene03Sound.tsx` only) |

How this was checked (at `6c1e8bf`): each commit was reverted alone onto the branch head with `git merge-tree` (git's object store only: the working tree, index and branches were not touched), then extracted and typechecked. The branch head itself gives the same two environment errors (Next.js route types that only exist after a build), so those count as a pass.

To remove all of Phase 3: revert the commits newest first, back to `e6fc4c8`. Reverting newest first never conflicts, because each revert undoes exactly the lines that commit wrote on top of the previous ones.

For a single change, switch it off (§1 or §2) instead of reverting. The switches are the independent path; reverts of the older commits need the newer ones reverted first.

## 4. Derived file

`public/data/pvs-car.json` holds both variants' visibility (`versions: ["72c997ed", "b4b1a92a"]`). Its source-to-derivative map and checksums are in `DERIVATIVES.md`. With `?p3=-onepalette` the site reads the `72c997ed` part, identical to the Phase 1 table. Deleting the file makes the car draw everything (`[pvs] no visibility table in this build`), as in Phase 1.

## 5. Assets

No original asset, Blender file, approved GLB or texture was changed by Phase 3. The integrity log is `INTEGRITY_LOG.md`.
