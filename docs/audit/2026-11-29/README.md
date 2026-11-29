# Audit evidence — 2026-11-29

Baseline for `docs/ARSANN_CINEMATIC_WEBGL_MASTER_PLAN.md`. Target: deployed site, commit `34e56c4`.
Machine: Apple M2 Pro, Chrome via Playwright 1.65.1 (headless, ANGLE Metal).

| Folder | Contents |
|---|---|
| `results/*.summary.json` | Per profile (`prod_desk2x`, `prod_desk2x_high`, `prod_phone`): load marks, waterfall, per-phase frame-time percentiles (overall and per scene band), long tasks, LoAF attribution, shader stalls, draws/triangles per WebGL context, GPU allocation estimate, heap, React commits, rAF callbacks |
| `results/*.raw.json.gz` | Every sampled frame and response for those runs |
| `results/city_v11_*.json` | Read-only Blender statistics for `ARSANN_City_v11_Kingdom_Centre.blend` |
| `screens/P*.jpg`, `screens/desk_sheet.jpg` | Visual baseline at 14 progress points, 1728×1117 @2× |
| `screens/layout/*`, `screens/mobile_sheet.jpg` | 360×740, 430×932, 844×390, 768×1024, 1024×1366 (EN/AR) |
| `harness/` | The scripts that produced all of the above (see master plan §16) |

Run the scripts from the `website/` folder so `@playwright/test` resolves. Results are written to `harness/results/`.
