# Phase 2 report: quality governor: device profile, presets, 30 fps lock (ARS-121)

Date: 2026-12-11. Branch `perf/2026-12-11-phase2-governor` (from production `fc277ec`). Local commits only: nothing pushed or deployed.

Related documents:

- [INTEGRITY_LOG.md](INTEGRITY_LOG.md): asset checks;
- plan: `docs/reports/DEVICE_ADAPTIVE_RENDERING_PLAN_2026-12-10.md` §3;
- master plan §30.3.

## 1. Status

Nothing changes unless the address bar asks for it. The default `?quality=legacy` computes today's values exactly, so production behaviour is unchanged.

| Part | Switch | Result |
|---|---|---|
| Presets Ultra / High / Medium / Low for the car, desert and Earth renderers: pixel ratio, MSAA, adaptive floor, shadow map, Earth composer samples | `?quality=ultra\|high\|medium\|low` | Ultra = today's desktop and High = today's phone: pixel-identical in every car and Earth view, AR and EN (§3.1) |
| Device profile: a fence-timed GPU benchmark, best of three blended batches, cached per device and screen for 7 days | `?quality=auto`, `?profile=fresh` | Mac M2 Pro 0.15–0.18 → Ultra; vivo V23e 20–22 → Low (§4.1) |
| Locked 30 fps: the 3D draws every second refresh; scroll, story and HTML still update every refresh | Low's `fps: 30`; `?qfps=60\|30` | Mac: exactly 30 drawn with page ticks at 60. vivo: no gain in the car, and it halves the Earth and the desert, so **not recommended** (§4.2) |
| MSAA override for reviews | `?qaa=1\|0` | used for the vivo split below |
| Diagnostics: preset in the HUD and result files, drawn fps per renderer | PERF builds only | page ticks stay at 60 under the lock, so drawn fps is the real figure |

**vivo V23e, car views, mean of six views:**

| Variant | fps | p95 frame |
|---|---|---|
| Today | 14.6 | 123 ms |
| Low | 19.0 | 64 ms |
| Low without the lock | 18.4 | 77 ms |

Without the lock, the Earth runs at 55 fps (today 50, locked 27) and the desert at 38–40 fps (today 25–27). Full table in §4.2.

## 2. Method

- **Same build per comparison:** only the address bar differs.
  - Mac: `p2-perf` and `p2-visual` (diagnostics, and Studio for frozen golden frames).
  - vivo: `lan-phase2` served over the LAN.
- **Mac:** MacBook Pro M2 Pro, Chrome, Metal, Playwright. Desktop view is 1512×982 at 2×; phone view is a portrait phone shape with touch.
- **vivo V23e:**
  - Chrome 158, Mali-G57 MC2, screen 393×873 at 2.75.
  - Driven remotely from the Mac over Android wireless debugging (adb and the DevTools protocol), in the ARSANN tab only.
  - Quick checkpoints were run after the car world had fully loaded.
  - Order: today/Low in ABBA order (4 runs), then Low / Low+MSAA / Low without the lock / Medium in ABCDDCBA order (8 runs).
  - The phone was on its charger (99 %) at the start and off it by the screenshots. The ABBA order balances this.
- **Golden frames:** 16 views frozen through Studio, compared with `scripts/perf/pixel-diff.mjs`. The desert and the Earth hero are animated, so their noise floor was measured by comparing today's code with itself across two runs (§3.1).

## 3. Results on the Mac

Raw files: `perf-results/phase2/m1`, `m2` (git-ignored).

### 3.1 Golden frames: today vs the presets meant to equal it

| Comparison | Identical | Differing | Same views, today vs today (two runs) |
|---|---|---|---|
| Desktop EN, today vs Ultra | 10 of 16 (every car and Earth view except the hero) | desert ×5: 0.7–18.8 %; Earth hero: 99 px | desert ×5: 1.1–38.7 %; Earth hero: 120 px |
| Desktop AR, today vs Ultra | 10 of 16 | desert ×5: 1.2–16.6 %; Earth hero: 112 px | (as EN) |
| Phone EN, today vs High | 11 of 16 (every car and Earth view) | desert ×5: 0.9–18.9 % | desert ×5: 0.3–9.1 % |
| Phone AR, today vs High | 11 of 16 | desert ×5: 0.1–12.3 % | (as EN) |

The differing views are the animated ones: the horse, the rider and the hand-off pose. They differ just as much between two runs of today's code, so the noise floor covers them.

Two preset errors were caught here and fixed before the final run:
- High's Earth used the desktop values (pixel ratio 2, 2 samples). Every phone today gets 1.5 with no MSAA.
- Ultra's adaptive floor was 1.5. Today's is 1.

Phone-view side-by-side of today, Medium and Low: `screens/mac_phone_today_medium_low_car.jpg` and `screens/mac_phone_today_medium_low_desert_earth.jpg`. The Mac never drops to the floor, so these show Low at pixel ratio 1. The vivo sheet (§4.3) shows what the phone really draws.

### 3.2 Timing, desktop view

| Checkpoints | Today | Ultra | Low |
|---|---|---|---|
| Earth, desert, hand-offs, car ×6 | 60 drawn, p95 17–18 ms | 58–60 drawn, p95 17–19 ms | **30.0 drawn** with page ticks at 60, p95 34–35 ms |

On the Mac the lock is exact: every second refresh, steady.

### 3.3 Benchmark

| Run | Score (ms per MP per pass) | Tier |
|---|---|---|
| Playwright, desktop view ×3 | 0.150, 0.170, 0.152 | Ultra |
| Playwright, phone view | 0.151 | High (touch devices are never Ultra) |
| App browser pane | 0.181 | Ultra |

Before the fixes:
- The passes were opaque, so the Mac's hidden-surface removal skipped all but the last one. It scored 0.026, an artefact.
- Once, with the GPU busy loading the page in the browser pane, it scored 6.85 and fell to Low.

Two changes fixed both:
- passes are blended additively, so none can be skipped;
- the best of three equal batches counts.

## 4. Results on the vivo V23e

Raw files: `perf-results/device-runs/2026-12-10T22-47…T23-12*` (git-ignored).

### 4.1 Benchmark

| | Score | Tier |
|---|---|---|
| Opaque passes ×3 | 11.9, 16.3, 18.1 | Low |
| Blended passes, best of three ×3 | 20.0, 20.1, 21.8 | Low |

- The bench took 0.25–0.65 s on the phone, offscreen, once per 7 days.
- Thresholds: Ultra ≤ 0.5 (a 3× margin over the Mac), High ≤ 1.2, Medium ≤ 3.5, Low above that.
- High and Medium are provisional until an iPhone and a mid-range Android are measured.

### 4.2 Checkpoints

Mean drawn fps of the scene's own renderer · mean p95 draw interval (range of fps across runs):

| Checkpoint | Today (n=2) | Low (n=4) | Low + MSAA (n=2) | Low without lock (n=2) | Medium (n=2) |
|---|---|---|---|---|---|
| earth-cities | 49.7 · 29 ms (40–59) | 26.6 · 44 ms (25–29) | 27.3 · 44 ms | **54.5 · 22 ms** (49–60) | 54.1 · 25 ms |
| handoff-earth-desert | 14.4 · 162 ms | 13.3 · 94 ms | 12.6 · 103 ms | 18.1 · 105 ms (12–24) | 12.6 · 133 ms |
| landing-madinah | 27.2 · 52 ms | 25.9 · 47 ms | 26.7 · 51 ms | **39.8 · 41 ms** (25–54) | 25.7 · 43 ms |
| horse-close | 24.9 · 59 ms | 23.5 · 74 ms | 26.7 · 48 ms | **37.6 · 37 ms** (27–48) | 26.3 · 42 ms |
| handoff-desert-car | 10.0 · 173 ms | **15.9 · 81 ms** | 13.2 · 108 ms | 17.1 · 80 ms | 13.1 · 124 ms |
| car-drive | 12.7 · 133 ms | 17.6 · 64 ms | 15.5 · 117 ms | 16.1 · 112 ms | 18.0 · 64 ms |
| car-overview | 9.0 · 168 ms | 14.3 · 77 ms | 12.1 · 137 ms | 14.7 · 94 ms | 13.3 · 136 ms |
| car-garage | 15.8 · 111 ms | 24.2 · 51 ms | 16.0 · 116 ms | 22.4 · 55 ms | 22.3 · 73 ms |
| paid | 16.6 · 90 ms | 19.2 · 62 ms | 18.5 · 107 ms | 19.8 · 57 ms | 19.1 · 56 ms |
| ev | 23.3 · 65 ms | 22.8 · 50 ms | 24.8 · 63 ms | 20.3 · 63 ms | 23.7 · 54 ms |
| **car views (6), mean** | **14.6 · 123 ms** | **19.0 · 64 ms** | **16.7 · 108 ms** | **18.4 · 77 ms** | **18.2 · 85 ms** |

The car's pixel ratio settles at each preset's floor on the vivo:
- today 1.0 (floor);
- Low 0.75;
- Medium 0.85.

What the table shows:

1. **Low helps the car and the hand-off.** Car views gain 30 % (14.6 → 19.0 fps) and their worst frames halve (p95 123 → 64 ms). The desert → car hand-off goes from 10 → 16 fps, with p95 173 → 81 ms.
2. **Most of the p95 gain comes from MSAA off.** With MSAA kept at the same resolution, car p95 is 108 ms; without it, 64 ms. MSAA is the visible cost (§4.3).
3. **The 30 fps lock is not worth it on the vivo today:**
   - The car views never reach 30, so the lock never acts there.
   - It caps the Earth at about 27 fps, against 50–55 unlocked, and the desert at 24–27, against 38–40 unlocked.
   - On the vivo the paced Earth lands at 26–28, not 30. The page's own ticks there take about 19 ms, so every second tick is 38 ms.
4. **No preset gets the car to 30.** The car's CPU submission on the phone's main thread stays at the same level in every variant: 22–46 ms per frame (p50 per view) in Today and Low, and 12–54 ms across all 12 runs. Pixels and MSAA no longer limit the car views at the median; draw calls (140–694 per view) do.

### 4.3 Side-by-side on the phone itself

`screens/vivo_today_vs_low.jpg`: screenshots taken on the vivo at five story positions, today vs Low. Each row has a 1:1 crop of the phone's own pixels.

- Low is softer and its edges are stair-stepped:
  - the horse's mane and the dune line;
  - the tail lights;
  - the EV wheel spokes;
  - distant palms.
- The HTML text and labels are identical; they are never scaled.
- At normal viewing distance the difference shows on high-contrast edges.

## 5. Recommendations (for the owner; nothing is switched on)

1. **Low without the lock** for vivo-class phones (MSAA off, pixel ratio 1 with floor 0.75, 60 fps target), picked by `auto`. On the vivo:
   - car 14.6 → 18.4 fps, p95 123 → 77 ms;
   - hand-off 10 → 17 fps;
   - desert 25–27 → 38–40 fps;
   - Earth unchanged or better (50 → 55).

   The cost is the visible edge aliasing in §4.3.
2. If the edges are not acceptable, use **Medium** (MSAA kept, floor 0.85, no lock):
   - car 18.2 fps, p95 85 ms;
   - Earth 54;
   - desert unchanged (26).
3. **Keep the 30 fps lock in code but off** until a scene can hold 30 on the device. It costs nothing at 60.
4. **Next lever for the car on the vivo: CPU draw submission, not pixels.** Options:
   - fewer draw calls through more runtime merging or instancing of the exported car world (website side, no Blender);
   - the Lite tier (D3).

## 6. Owner decisions

These replace decisions 1 and 2 of the Phase 0 report §9 with measured data.

1. **MSAA off on vivo-class phones?** See `screens/vivo_today_vs_low.jpg`: visible aliasing, and about half of the car's p95 gain.
2. **30 fps lock?** The data says no for now (§4.2 point 3).
3. **Switch the default from `legacy` to `auto`?** Only after decisions 1 and 2. Until then `auto` exists for testing.

## 7. Commits

| Commit | Content |
|---|---|
| `d45e965` | `quality.ts` presets and overrides, `deviceProfile.ts` benchmark and cache |
| `538a440` | car, desert and Earth renderers read the presets |
| `4498ffc` | scheduler 30 fps pacing; `adaptiveDpr` thresholds follow the target |
| `935ecc5` | diagnostics: preset in HUD and results, drawn fps per renderer; runner `--quality`, `--profile`, `profile` task |
| `e9c79f6` | Ultra threshold 0.25 → 0.5 from the blended Mac score |

## 8. Asset integrity

- P2-M1 PASS: 2,376 of 2,376 asset files unchanged. The only new file is `public/data/pvs-car.json` (Phase 1, live).
- Blender blob `cb07717d` unchanged.
- No Blender file opened, and no asset written.

## 9. Rollback

- **Today:** nothing to roll back. Without `?quality=`, every renderer gets today's values. The Low/Medium overrides only apply when asked for.
- **If a preset is later made the default:** set the URL default in `requestedMode()` (`src/lib/perf/quality.ts`) back to `'legacy'`. To remove the governor entirely, `git revert e9c79f6 935ecc5 4498ffc 538a440 d45e965`.
- **Visitors with a cached profile** (`localStorage['arsann.profile.v1']`): the profile is only read when `?quality=auto` is in effect, and it expires after 7 days.
