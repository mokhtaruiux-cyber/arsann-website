# Phase 3 measurement scripts (ARS-122)

These scripts produced the measurements in [PHASE3_REPORT.md](../PHASE3_REPORT.md). Each one reads a site served locally or on the LAN, and none of them changes any asset.

## Phone (vivo V23e over adb + Chrome DevTools Protocol)

- **Setup:**
  - Chrome for Android has one tab open on the ARSANN build;
  - DevTools is forwarded: `adb forward tcp:9333 localabstract:chrome_devtools_remote`;
  - `ADB` names the adb command, or a wrapper that runs `adb -P <server port> -s <device> "$@"`.
- **Scope:** each script drives only the tab whose URL contains `/arsann-website/`, and wakes the screen every 5 s (`phone-pass.mjs`; a leg with any frame over 5 s is a paused page and is run again).
- **Builds:** serve them with `PERF=1` and open them with `?hud=1&quality=medium` (the vivo's Phase 2 preset).

| Script | Measures |
|---|---|
| `w0phone.mjs` + `w0probe.js` | car frame cost per chapter at a fixed film frame (60 frames each): draws, program switches, walk + sort, matrices, shadow, main-pass time |
| `phone-pass.mjs` | one bench run through the HUD buttons: `cp` (checkpoints quick), `pn` (normal pass), `pf`, `pr`; writes the bench result JSON |
| `phone-links.mjs` | when each WebGL program is linked and first used, and every frame gap over 100 ms, while scrolling like the normal pass from 0 to `to` |
| `phone-carlinks.mjs` | the same, then holds at the hand-off until the car's mirrors are captured |
| `phone-trace.mjs <url> <out prefix>` | one normal pass with a Chrome trace of all processes around the desert → car boundary (window start, boundary and end marked), plus the CPU clocks and the core of Chrome's page and GPU main threads sampled from `/proc` (read only) |
| `audiogate-phone.mjs <site base>` | `setTargetAtTime` calls in 5 s on a page whose audio context is suspended (no tap), `audiogate` on and off |
| `handoff-bisect.sh` | the desert → car hand-off window per `?p3=` setting (normal passes in mirrored order; `BASE`, `OUT`, legs as `<leg>:<p3>`) |
| `phone-prof.mjs <url> <out.json> [from] [to]` | a JavaScript CPU profile and the long animation frames while scrolling like the normal pass, recorded between story positions `from` and `to` |

## Mac (headless Chrome, `--use-angle=metal`)

| Script | Measures |
|---|---|
| `linkprobe.mjs` | the same link and first-use record on the Mac; add `?perf=noparallelext` to compile like the vivo |
| `walksort-bench.mjs` + `walksort-page.js` | CPU cost of the car frame's scene walk + sort per checkpoint (mean of 2 × 400 frames) |
| `pxcmp.mjs` | golden-frame compare: differing pixels per PNG of two `scripts/perf/golden.mjs` output folders |
| `warmcount.mjs <url> [p3 ...]` | the car's warm-up per `?p3=` setting: steps until done, time inside them, meshes, programs |
| `hoframe.mjs <url> <P> [p3 ...]` | the car's draws and triangles in the film frame at story position P (and P ± 0.004), after the mirror captures, per `?p3=` setting |
| `capfaces.mjs <url> [p3 ...]` | draws and triangles of each of the 12 mirror-capture faces |
| `capident.mjs <url> [p3 ...]` | a checksum of each capture face's raw pixels (`DESK=1`: desktop view), to show two settings capture the same mirrors |
| `audiogate-mac.mjs <site base>` | `setTargetAtTime` calls per second and the last targets, `audiogate` on and off, audio context running |

Pixel identity per switch uses `scripts/perf/car-identity.mjs`; the golden frames use `scripts/perf/golden.mjs` (`--lang en|ar`, views `desk`, `desk1x`, `phone`, `phoneL`).

## Summaries (Python 3, standard library)

| Script | Input |
|---|---|
| `trcores.py <prefix>` | a `phone-trace.mjs` result: each frame's callback wall and CPU time next to the core its thread was on; window medians on fast and slow cores |
| `legtab.py <prefix> <legs...>` | `phone-pass.mjs` normal passes: fps per chapter, frames over 50 ms, main thread, hand-off window |
| `handoff-sum.py <folder> <legs...>` | `handoff-bisect.sh` outputs: the hand-off window per leg; flags paused legs |
| `abba.py A1 B1 B2 A2` | four `w0phone.mjs` outputs: per-chapter means and the per-leg car frame |
| `consab.py A1 B1 B2 A2` | four `phone-pass.mjs` outputs (`cp,pn`): the consolidated ABBA |
| `vstall.py`, `carstall.py` | `phone-links.mjs` / `phone-carlinks.mjs` outputs: program waits and frame gaps at the landing / hand-off |
| `pvsmerge.py` | builds the merged visibility table (see [DERIVATIVES.md](../DERIVATIVES.md)) |
| `legsum.py <prefix> L1,L2,…` | `phone-pass.mjs` normal-pass outputs `<prefix>_<leg>.json` side by side: overall, per chapter, and the desert → car hand-off window per renderer |
| `profdiff.py P0 P1 B1,B2 O1,O2`, `proftree.py P0 P1 B1,B2` | `phone-prof.mjs` outputs `hwp_<leg>.json` (+ `.log`): main-thread time per function between story positions P0 and P1, two settings compared / as a call tree |

`legsum.py`, `profdiff.py` and `proftree.py` read their inputs from the folder in `RUNS` (default: the current folder).
