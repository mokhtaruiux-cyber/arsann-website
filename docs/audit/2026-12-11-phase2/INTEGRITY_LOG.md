# Phase 2 asset integrity log (ARS-121)

**Baseline:** the Phase 1 baseline `../2026-12-10-phase1/asset_integrity_baseline.tsv` (2,376 files, taken before any Phase 1 code change). Same script, scope and rule as [the Phase 1 log](../2026-12-10-phase1/INTEGRITY_LOG.md): any changed or missing file is a stop; new files are information only.

**Expected new file:** `website/public/data/pvs-car.json`, the Phase 1 visibility table, live since `fc277ec`. Phase 2 adds no asset.

## Verifications

### 2026-12-10T23:02:47.102Z · P2-M1 Phase 2 governor code committed (935ecc5, branch perf/2026-12-11-phase2-governor) · PASS
- re-hashed 2377 files in 3.5 s against asset_integrity_baseline.tsv (2376 files)
- unchanged 2376, changed 0, missing 0, same content with a new timestamp 0, new files 1
  - new [public] website/public/data/pvs-car.json (written 2026-12-10T22:22:50.447Z)

### 2026-12-10T23:29:06.337Z · P2-M2 before the Phase 2 candidate and the draw-call milestone (61f41f5) · PASS
- re-hashed 2380 files in 3.5 s against asset_integrity_baseline.tsv (2376 files)
- unchanged 2376, changed 0, missing 0, same content with a new timestamp 0, new files 4
  - new [media] website/docs/audit/2026-12-11-phase2/screens/mac_phone_today_medium_low_car.jpg (written 2026-12-10T23:23:50.533Z)
  - new [media] website/docs/audit/2026-12-11-phase2/screens/mac_phone_today_medium_low_desert_earth.jpg (written 2026-12-10T23:23:50.570Z)
  - new [media] website/docs/audit/2026-12-11-phase2/screens/vivo_today_vs_low.jpg (written 2026-12-10T23:23:50.489Z)
  - new [public] website/public/data/pvs-car.json (written 2026-12-10T22:22:50.447Z)

### 2026-12-11T00:56:56.296Z · P2-M3 final Phase 2 candidate (ec66c9e, before the draw-call milestone) · PASS
- re-hashed 2382 files in 3.6 s against asset_integrity_baseline.tsv (2376 files)
- unchanged 2376, changed 0, missing 0, same content with a new timestamp 0, new files 6
  - new [media] website/docs/audit/2026-12-11-phase2/screens/mac_phone_aa_today_msaa_none_fxaa.jpg (written 2026-12-10T23:57:24.201Z)
  - new [media] website/docs/audit/2026-12-11-phase2/screens/mac_phone_today_medium_low_car.jpg (written 2026-12-10T23:23:50.533Z)
  - new [media] website/docs/audit/2026-12-11-phase2/screens/mac_phone_today_medium_low_desert_earth.jpg (written 2026-12-10T23:23:50.570Z)
  - new [media] website/docs/audit/2026-12-11-phase2/screens/vivo_final_today_vs_candidate.jpg (written 2026-12-11T00:56:03.977Z)
  - new [media] website/docs/audit/2026-12-11-phase2/screens/vivo_today_vs_low.jpg (written 2026-12-10T23:23:50.489Z)
  - new [public] website/public/data/pvs-car.json (written 2026-12-10T22:22:50.447Z)

- Blender cross-check: the 68 Blender files outside `_backups/` re-hashed with `shasum -a 256 -c` against `../2026-12-10-phase0/blender_checksums_after_phase0.sha256`: 68 of 68 OK. Tracked blob `export/scene01_export_copy.blend` = `cb07717d`, unchanged.
