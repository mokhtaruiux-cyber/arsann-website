# Phase 1 asset integrity log (ARS-120)

**Baseline:** `asset_integrity_baseline.tsv`, created 2026-12-10 19:22 local time, before any Phase 1 code change.
- Root: `~/ARSANN`.
- Columns: group, SHA-256, size in bytes, last modification time (UTC), relative path.

**Script:** `scripts/integrity/asset-manifest.mjs`. It reads assets and never writes to them. Every verification re-hashes every file; sizes and timestamps are never trusted on their own.

**Scope** (2,376 files, about 4.35 GB):

| Group | What | Files | Size |
|---|---|---|---|
| `blender` | every `*.blend`, `*.blend1`…, anywhere, including `_backups/` and the legacy copies | 72 | 2,329 MB |
| `model3d` | `*.glb *.gltf *.bin *.ktx2 *.drc *.fbx *.obj *.usdz`, anywhere | 76 | 473 MB |
| `public` | every file under `website/public/` and `website/export/` (the shipped runtime assets) | 361 | 164 MB |
| `media` | textures, images, video and audio elsewhere (`scenes/`, `archive/`, `reference/`, legacy copies…) | 1,867 | 1,387 MB |

**Skipped (generated folders):** `node_modules`, `.git`, `.next*`, `out`, `perf-results`, `test-results`, `playwright-report`.

**Cross-check:** the 68 Blender files outside `_backups/` match the independent `shasum -a 256` record taken after Phase 0 (`../2026-12-10-phase0/blender_checksums_after_phase0.sha256`): 68 of 68 identical.

**Rule:**
- **FAIL:** any changed or missing file. Changed Blender files are named with their write time, so work by the Blender production team (the one services work copy they may save) can be told apart from this phase. A changed file is a stop, whoever wrote it, until it is explained.
- **Information only:** new files, such as derived assets in a separate folder or new audit images.

## Verifications

### 2026-12-10T17:22:44.802Z · M0 baseline self-check (before any Phase 1 code change) · PASS
- re-hashed 2376 files in 3.3 s against asset_integrity_baseline.tsv (2376 files)
- unchanged 2376, changed 0, missing 0, same content with a new timestamp 0, new files 0

### 2026-12-10T18:21:45.915Z · M1 after items 1-4 implemented and the visibility proof of concept written (before commit) · PASS
- re-hashed 2376 files in 3.6 s against asset_integrity_baseline.tsv (2376 files)
- unchanged 2376, changed 0, missing 0, same content with a new timestamp 0, new files 0

### 2026-12-10T18:41:44.267Z · M2 after all Phase 1 commits, Mac benchmarks, visual checks and the phone build · PASS
- re-hashed 2376 files in 3.4 s against asset_integrity_baseline.tsv (2376 files)
- unchanged 2376, changed 0, missing 0, same content with a new timestamp 0, new files 0

### 2026-12-10T21:54:00.172Z · M3 after the vivo runs, items 1-2 off by default, switch parser fix and phone-shaped golden frames · PASS
- re-hashed 2376 files in 3.5 s against asset_integrity_baseline.tsv (2376 files)
- unchanged 2376, changed 0, missing 0, same content with a new timestamp 0, new files 0

### 2026-12-10T22:19:08.149Z · M4 merge candidate (items 1-2 removed, visibility table added as public/data/pvs-car.json) · PASS
- re-hashed 2377 files in 3.7 s against asset_integrity_baseline.tsv (2376 files)
- unchanged 2376, changed 0, missing 0, same content with a new timestamp 0, new files 1
  - new [public] website/public/data/pvs-car.json (written 2026-12-10T21:58:54.171Z)

### 2026-12-10T22:24:10.968Z · M5 after the owner-approved merge (2cf0254 on release/daily-scenes and main) · PASS
- re-hashed 2377 files in 3.5 s against asset_integrity_baseline.tsv (2376 files)
- unchanged 2376, changed 0, missing 0, same content with a new timestamp 0, new files 1
  - new [public] website/public/data/pvs-car.json (written 2026-12-10T22:22:50.447Z)

