# Phase 2 asset integrity log (ARS-121)

**Baseline:** the Phase 1 baseline `../2026-12-10-phase1/asset_integrity_baseline.tsv` (2,376 files, taken before any Phase 1 code change). Same script, scope and rule as [the Phase 1 log](../2026-12-10-phase1/INTEGRITY_LOG.md): any changed or missing file is a stop; new files are information only.

**Expected new file:** `website/public/data/pvs-car.json`, the Phase 1 visibility table, live since `fc277ec`. Phase 2 adds no asset.

## Verifications

### 2026-12-10T23:02:47.102Z · P2-M1 Phase 2 governor code committed (935ecc5, branch perf/2026-12-11-phase2-governor) · PASS
- re-hashed 2377 files in 3.5 s against asset_integrity_baseline.tsv (2376 files)
- unchanged 2376, changed 0, missing 0, same content with a new timestamp 0, new files 1
  - new [public] website/public/data/pvs-car.json (written 2026-12-10T22:22:50.447Z)

