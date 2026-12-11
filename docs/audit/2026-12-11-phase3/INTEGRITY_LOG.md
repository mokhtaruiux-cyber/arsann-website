# Phase 3 asset integrity log (ARS-122)

**Baseline:** the Phase 1 baseline `../2026-12-10-phase1/asset_integrity_baseline.tsv` (2,376 files, taken before any Phase 1 code change). Same script, scope and rule as [the Phase 1 log](../2026-12-10-phase1/INTEGRITY_LOG.md) and [the Phase 2 log](../2026-12-11-phase2/INTEGRITY_LOG.md): any changed or missing file is a stop; new files are information only.

**Expected changed file:** `website/public/data/pvs-car.json`. Phase 3 (`7fd6def`) replaces the Phase 1 visibility table with the table merged for both car-world variants: a derived file, generated from already exported runtime assets, never from a Blender file. Its sources and checksums are in [DERIVATIVES.md](DERIVATIVES.md). The Phase 1 baseline does not list this file (it was added after the baseline), so it shows as a new file, not as a change.

**Blender cross-check:** the 68 Blender files outside `_backups/` are re-hashed with `shasum -a 256 -c` against `../2026-12-10-phase0/blender_checksums_after_phase0.sha256`, and the tracked blob of `export/scene01_export_copy.blend` must stay `cb07717d`.

## Verifications
### 2026-12-11T08:37:46.557Z · P3-M1 Phase 3 code complete (18c2538, branch perf/2026-12-11-phase3-drawcalls) · PASS
- re-hashed 2382 files in 3.5 s against asset_integrity_baseline.tsv (2376 files)
- unchanged 2376, changed 0, missing 0, same content with a new timestamp 0, new files 6
  - new [media] website/docs/audit/2026-12-11-phase2/screens/mac_phone_aa_today_msaa_none_fxaa.jpg (written 2026-12-10T23:57:24.201Z)
  - new [media] website/docs/audit/2026-12-11-phase2/screens/mac_phone_today_medium_low_car.jpg (written 2026-12-10T23:23:50.533Z)
  - new [media] website/docs/audit/2026-12-11-phase2/screens/mac_phone_today_medium_low_desert_earth.jpg (written 2026-12-10T23:23:50.570Z)
  - new [media] website/docs/audit/2026-12-11-phase2/screens/vivo_final_today_vs_candidate.jpg (written 2026-12-11T00:56:03.977Z)
  - new [media] website/docs/audit/2026-12-11-phase2/screens/vivo_today_vs_low.jpg (written 2026-12-10T23:23:50.489Z)
  - new [public] website/public/data/pvs-car.json (written 2026-12-11T02:54:29.016Z)


- Blender cross-check: the 68 Blender files outside `_backups/` re-hashed with `shasum -a 256 -c` against `../2026-12-10-phase0/blender_checksums_after_phase0.sha256`: 68 of 68 OK. Tracked blob `export/scene01_export_copy.blend` = `cb07717d` in HEAD and in the working tree, unchanged.
- `pvs-car.json` is the expected derived file (Phase 3 merged table, `7fd6def`, sha256 in [DERIVATIVES.md](DERIVATIVES.md)); the other five new files are the Phase 2 report's screenshots.
### 2026-12-11T12:55:33.818Z · P3-M2 (end of Phase 3, HEAD 6c1e8bf + working-tree docs) · PASS
- re-hashed 2382 files in 3.6 s against asset_integrity_baseline.tsv (2376 files)
- unchanged 2376, changed 0, missing 0, same content with a new timestamp 0, new files 6
  - new [media] website/docs/audit/2026-12-11-phase2/screens/mac_phone_aa_today_msaa_none_fxaa.jpg (written 2026-12-10T23:57:24.201Z)
  - new [media] website/docs/audit/2026-12-11-phase2/screens/mac_phone_today_medium_low_car.jpg (written 2026-12-10T23:23:50.533Z)
  - new [media] website/docs/audit/2026-12-11-phase2/screens/mac_phone_today_medium_low_desert_earth.jpg (written 2026-12-10T23:23:50.570Z)
  - new [media] website/docs/audit/2026-12-11-phase2/screens/vivo_final_today_vs_candidate.jpg (written 2026-12-11T00:56:03.977Z)
  - new [media] website/docs/audit/2026-12-11-phase2/screens/vivo_today_vs_low.jpg (written 2026-12-10T23:23:50.489Z)
  - new [public] website/public/data/pvs-car.json (written 2026-12-11T02:54:29.016Z)

- Blender cross-check (P3-M2): `shasum -a 256 -c ~/ARSANN/_backups/2026-12-10-phase0/blender_checksums_after_phase0.sha256`: 68 of 68 OK. Tracked blob `export/scene01_export_copy.blend` = `cb07717d` in HEAD (`6c1e8bf`) and in the working tree; no `*.blend*` file modified in git status.
- The six new files are the same six as at P3-M1: `public/data/pvs-car.json` (sha256 `cc29cdd760e6e381…`, as in DERIVATIVES.md) and five Phase 2 report screenshots. No GLB, texture or Blender file was opened for writing in Phase 3.
### 2026-12-11T16:28:46.404Z · P3-M3 (cross-fade root cause + W9 audiogate, HEAD f7cd691 + working tree) · PASS
- re-hashed 2382 files in 3.5 s against asset_integrity_baseline.tsv (2376 files)
- unchanged 2376, changed 0, missing 0, same content with a new timestamp 0, new files 6
  - new [media] website/docs/audit/2026-12-11-phase2/screens/mac_phone_aa_today_msaa_none_fxaa.jpg (written 2026-12-10T23:57:24.201Z)
  - new [media] website/docs/audit/2026-12-11-phase2/screens/mac_phone_today_medium_low_car.jpg (written 2026-12-10T23:23:50.533Z)
  - new [media] website/docs/audit/2026-12-11-phase2/screens/mac_phone_today_medium_low_desert_earth.jpg (written 2026-12-10T23:23:50.570Z)
  - new [media] website/docs/audit/2026-12-11-phase2/screens/vivo_final_today_vs_candidate.jpg (written 2026-12-11T00:56:03.977Z)
  - new [media] website/docs/audit/2026-12-11-phase2/screens/vivo_today_vs_low.jpg (written 2026-12-10T23:23:50.489Z)
  - new [public] website/public/data/pvs-car.json (written 2026-12-11T02:54:29.016Z)


- Blender cross-check (P3-M3): `shasum -a 256 -c ~/ARSANN/_backups/2026-12-10-phase0/blender_checksums_after_phase0.sha256`: 68 of 68 OK. Tracked blob `export/scene01_export_copy.blend` = `cb07717d` in HEAD (`f7cd691`) and in the working tree; no `*.blend*` file in git status.
- The six new files are the same six as at P3-M2. W9 (`audiogate`) changes two sound source files and the switch table only; no asset was opened for writing.
### 2026-12-11T17:34:47.656Z · RC1 final (candidate/2026-12-11-rc1 at a9e9376, clean preview build lan-rc1) · PASS
- re-hashed 2382 files in 3.5 s against asset_integrity_baseline.tsv (2376 files)
- unchanged 2376, changed 0, missing 0, same content with a new timestamp 0, new files 6
  - new [media] website/docs/audit/2026-12-11-phase2/screens/mac_phone_aa_today_msaa_none_fxaa.jpg (written 2026-12-10T23:57:24.201Z)
  - new [media] website/docs/audit/2026-12-11-phase2/screens/mac_phone_today_medium_low_car.jpg (written 2026-12-10T23:23:50.533Z)
  - new [media] website/docs/audit/2026-12-11-phase2/screens/mac_phone_today_medium_low_desert_earth.jpg (written 2026-12-10T23:23:50.570Z)
  - new [media] website/docs/audit/2026-12-11-phase2/screens/vivo_final_today_vs_candidate.jpg (written 2026-12-11T00:56:03.977Z)
  - new [media] website/docs/audit/2026-12-11-phase2/screens/vivo_today_vs_low.jpg (written 2026-12-10T23:23:50.489Z)
  - new [public] website/public/data/pvs-car.json (written 2026-12-11T02:54:29.016Z)


- Blender cross-check (RC1): 68 of 68 OK against `../2026-12-10-phase0/blender_checksums_after_phase0.sha256`. Tracked blob `export/scene01_export_copy.blend` = `cb07717d` in HEAD (`a9e9376`) and in the working tree; no `*.blend*` file in git status. Since production `fc277ec`, no GLB, Blender, model or texture file changed in git; the only changed file under `public/` is the derived `data/pvs-car.json` (DERIVATIVES.md).
### 2026-12-11T17:46:16.490Z · RELEASE pre-push (candidate/2026-12-11-rc1 at 809b1b3, final export rc1-final) · PASS
- re-hashed 2382 files in 3.6 s against asset_integrity_baseline.tsv (2376 files)
- unchanged 2376, changed 0, missing 0, same content with a new timestamp 0, new files 6
  - new [media] website/docs/audit/2026-12-11-phase2/screens/mac_phone_aa_today_msaa_none_fxaa.jpg (written 2026-12-11T17:45:29.034Z)
  - new [media] website/docs/audit/2026-12-11-phase2/screens/mac_phone_today_medium_low_car.jpg (written 2026-12-11T17:45:29.050Z)
  - new [media] website/docs/audit/2026-12-11-phase2/screens/mac_phone_today_medium_low_desert_earth.jpg (written 2026-12-11T17:45:29.060Z)
  - new [media] website/docs/audit/2026-12-11-phase2/screens/vivo_final_today_vs_candidate.jpg (written 2026-12-11T17:45:29.079Z)
  - new [media] website/docs/audit/2026-12-11-phase2/screens/vivo_today_vs_low.jpg (written 2026-12-11T17:45:29.095Z)
  - new [public] website/public/data/pvs-car.json (written 2026-12-11T17:45:29.105Z)


- Blender cross-check (RELEASE pre-push): 68 of 68 OK; blob `export/scene01_export_copy.blend` = `cb07717d` in HEAD (`809b1b3`) and in the working tree.
