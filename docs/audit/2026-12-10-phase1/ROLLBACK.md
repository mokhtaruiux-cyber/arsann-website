# Phase 1 rollback procedure (ARS-120)

Every Phase 1 change can be undone in three independent ways. Each way restores the approved Phase 0 behaviour.

## 1. In the browser, without a new build (every build, production included)

| Address-bar switch | Effect |
|---|---|
| `?p1=off` | all Phase 1 changes off (Phase 0 behaviour) |
| `?p1=+serialcompile` | item 1 on (off by default since `fa3fef5`: it lengthened shader waits on the vivo) |
| `?p1=+earthgate` | item 2 on (off by default since `8e991ee`: it deadlocked with the scroll gate on the vivo) |
| `?p1=-handoff` | item 3 off: the desert keeps drawing during the car cross-fade |
| `?p1=-workerbuild` | item 4 off: the car's merged batches are built on the main thread, as before |
| `?p1=+pvs` | experiment on: precomputed visibility (default off; not for production without owner approval) |

Switches combine: for example `?p1=-handoff,-earthgate`. They are read once per page load, in `src/lib/engine/features.ts`.

Diagnostics builds (`PERF=1`) record the active switches in every result file (`device.phase1`).

Test only, diagnostics builds: `?perf=noparallelext` hides `KHR_parallel_shader_compile`. The Mac then compiles shaders the way the vivo V23e does.

## 2. Change a default (one-line commit)

Set the value in `DEFAULTS` in `src/lib/engine/features.ts` to `false`. The code path stays in the build but is unused.

## 3. Revert the commits

Phase 1 commits are atomic, one change each, on `perf/2026-12-10-phase1` (branched from Phase 0's `3bf0a75`):

| Commit | Change | Revert |
|---|---|---|
| `d203b65` | asset integrity baseline + verification script (no runtime change) | keep |
| `424f0c8` | car-world visibility audit (diagnostics builds only) | `git revert 424f0c8` |
| `7f78f05` | item 1: one shader program per task where the GPU cannot compile in the background; the `?p1=` switches; `?perf=noparallelext` | `git revert 7f78f05` (items 2–5 read their switches from the file it adds: revert them first) |
| `d349ad2` | item 2: no car GPU work while the Earth is on screen | `git revert d349ad2` |
| `b5afcec` | item 3: the desert keeps its last frame during the car cross-fade | `git revert b5afcec` |
| `196f731` | item 4: the car's merged batches built in the decode worker | `git revert 196f731` |
| `7d2e4dd` | item 5 proof of concept (off by default): visibility table along the car film | `git revert 7d2e4dd` |
| `fa3fef5` | item 1 off by default (vivo run A) | `git revert fa3fef5` turns it back on |
| `8e991ee` | item 2 off by default (vivo pass reverse) | `git revert 8e991ee` turns it back on |

Notes:

- None of these commits touch a `.blend`, a GLB, a texture or any file under `public/`.
- So reverting them cannot change an asset. Check this with the integrity script (below).
- No Phase 1 change is on `main`. Nothing is deployed until the owner approves a merge.
- If a merged change has to be withdrawn, the same `git revert` on `main` restores the previous build. Before that, `?p1=off` disables it on the live site at once.

## 4. After any rollback

1. Integrity:

   ```
   node scripts/integrity/asset-manifest.mjs verify docs/audit/2026-12-10-phase1/asset_integrity_baseline.tsv --label "after rollback"
   ```

   This must pass: 0 changed, 0 missing.
2. Visual check against the Phase 0 golden frames:

   ```
   STUDIO=1 PERF=1 scripts/perf/build.sh <label>
   node scripts/perf/phase0-desktop.mjs <build> visual --lang en|ar
   ```
