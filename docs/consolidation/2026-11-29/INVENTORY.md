# Repository consolidation — inventory and verification (ARS-001)

Date: 2026-11-29. Branch: `consolidation/2026-11-29` in `~/ARSANN/website`, created from deployed production `34e56c4`. Nothing was pushed, nothing was merged into `main`, nothing was deployed.

## 1. Copies found

| Copy | Git | Branch / HEAD | Relation to production `34e56c4` | Uncommitted state at start |
|---|---|---|---|---|
| `~/ARSANN/website` | main repo (`.git` here), HTTPS remote | `reconstruction` @ `3810086` | **Ancestor.** Production = this + base-path `asset()` wrappers in 10 files (merge `a7f0dea`) and the Scene 3 assets commit | 443 untracked files, no tracked changes |
| `~/ARSANN/website-merge` | worktree of the same repo | `main-merge` @ `34e56c4` | **Is production** | 1 modified file: `Scene03HorseCanvas.tsx` (+8 lines: `yieldNow()` between actor steps + `compileAsync` before ready) |
| `~/ARSANN/arsann-website` | separate clone, SSH remote | `main` @ `c982c36` | **Ancestor** (16 commits behind) | 10 modified files + untracked loader/actor/texture files |

Other refs: local `main` = `b400a14` (stale, 16 behind `origin/main`; left untouched). Tag `baseline-glb-test` = `b400a14`. Remote has only `main` (`34e56c4`) and `reconstruction` (`3810086`). No stashes.

## 2. Decisions per item (nothing selected blindly)

| Item | Finding | Decision |
|---|---|---|
| `website` untracked `public/**`, 8 `scripts/*.mjs` (213 files) | Byte-identical to production (`git hash-object` = tree blob) | Moved to the backup quarantine, restored by checkout; re-verified identical (213/213) |
| `website` untracked `scripts/loader_qa.mjs` | Not in production | **Committed** (`ae996fb`) |
| `website` untracked `qa/` (166 files, 15 Nov Scene 1 POC QA screenshots) and `export/v3/` (`scene01_origin_v3.glb` 11 MB, legacy poster) | Historical artefacts, not used by the app | Kept untracked in place + in backup tar. Not committed (size, no runtime use) |
| `website-merge` WIP `Scene03HorseCanvas.tsx` | Unapproved, never deployed | Patch preserved; **imported and measured separately in Milestone B** (ARS-002) |
| `arsann-website` modified `scene03.ts`, `Scene03Content.tsx`, `Scene01Experience.tsx`, `Scene03HorseCanvas.tsx` (−220 lines), `Scene04Car.tsx`, `site.css` | Edited 22–23 Nov 13:15–15:37, i.e. before `3810086` (18:31) and `34e56c4` (18:51). Uses the retired `Scene02Dive` path and the "ORIGIN" eyebrows renamed on 22 Nov (status doc §3). Production holds the later version of the same work | **Superseded**, not imported (preserved in the patch) |
| `arsann-website` `Scene02Dive.tsx` (`setPriority('low')` on its loaders) | Unique, but the component is not used on `/en` | Not imported; noted for ARS-028 clean-up |
| `arsann-website` `next.config.ts` (`turbopack.root` for its symlinked `node_modules`) | Local workaround for that copy only | Not imported |
| `arsann-website` untracked loader JSON, `horse.glb`, `man.glb`, 2K ground textures, `ArsannLoader.tsx`, `lottie-light.d.ts`, `ScrollController.tsx` | Byte-identical to production | Nothing to do |
| `arsann-website` untracked `public/textures/scene03/mobile/Ground097_1K_*.jpg` | Exist nowhere else | **Committed to `asset-staging/`** (not shipped) |
| Blender file `export/scene01_export_copy.blend` (tracked) | Same blob in `3810086` and `34e56c4` | Branch switch did not touch it (verified by checksum) |

## 3. Verification that the consolidation branch reproduces production

- **Clean build from `git archive 34e56c4`** (static export, `NEXT_PUBLIC_BASE_PATH=/arsann-website`, same steps as CI): all JS chunks and the CSS are byte-identical to the live files, and `en/index.html` and `ar/index.html` differ only in Next's random build ID. That is 27 of 30 `_next` files identical; the other 3 are build-ID manifests.
- **Build hygiene found:** Tailwind v4 scans every non-ignored file, so untracked docs changed the CSS (an extra `.transition` utility). Fixed in `465e3d7` (`@source not "../../docs"`). After that and every later consolidation commit, JS/CSS chunk names are still identical to production.
- `npx tsc --noEmit` passes. ESLint is unchanged from production (1 error in a tool page, ARS-029).
- `npm run verify:deploy` → `MATCH (live 34e56c4 vs origin/main 34e56c4)`, via the GitHub deployments API because production predates the build-info mechanism (`230d098`).

## 4. Backups (`~/ARSANN/_backups/2026-11-29-consolidation/`)

| File | Contents |
|---|---|
| `git/website-repo-all-refs.bundle` | All refs of the main repo (`main`, `main-merge`, `reconstruction`, remote refs, tag). `git bundle verify` OK. Restore test: clone + WIP patch re-applies cleanly |
| `git/arsann-website-clone-all-refs.bundle` | All refs of the separate clone. Verify OK |
| `patches/website-merge_uncommitted_vs_34e56c4.patch`, `…working-copy` | The uncommitted WIP |
| `patches/arsann-website_uncommitted_vs_c982c36.patch` | The 10 modified files |
| `untracked/website_untracked.tar` (443 files), `untracked/arsann-website_untracked.tar` (13 files) | Every untracked file (build output and `node_modules` excluded) |
| `quarantine/website/…` | The 213 identical files moved before the branch switch |
| `blender_checksums_before.sha256`, `blender_mtimes_before.txt` | 71 ARSANN Blender files (`~/ARSANN`, `~/Documents/ChatGPT/ARSANN`) |
| `MANIFEST.sha256` | Checksums of the backup files |

## 5. Pending owner approval (not done)

1. Merge `consolidation/2026-11-29` (and later `stabilization/2026-11-29`) into `main`, which deploys.
2. Push the new branches to GitHub (local only so far).
3. Fast-forward the stale local `main` ref to `origin/main`.
4. Archive `~/ARSANN/website-merge` (worktree) and `~/ARSANN/arsann-website` once you accept this inventory.
