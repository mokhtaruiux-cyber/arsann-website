# ARSANN website — rules for Claude Code and every other agent

Read this file and `docs/ARSANN_CINEMATIC_WEBGL_MASTER_PLAN.md` before changing anything. Also read `AGENTS.md` (Next.js 16 notes).

## 1. Canonical repository and working directory

- **Canonical working directory:** `~/ARSANN/website` (git remote `github.com/mokhtaruiux-cyber/arsann-website`). All website work happens here.
- **Production:** branch `main` on GitHub; every push to `main` deploys to GitHub Pages (`.github/workflows/pages.yml`).
- **Never** push to `main`, merge into `main`, or trigger a deployment without the owner's explicit approval in chat.
- **Branches:** one topic branch per milestone (`consolidation/…`, `stabilization/…`), one commit per fix, with the issue ID (`ARS-0xx`) in the message.
- **Legacy copies are frozen** and, since 2026-12-21 (ARS-197, owner-approved), archived in `~/ARSANN_legacy/` with every other unused file:
  - `~/ARSANN_legacy/website-merge`: git worktree, branch `main-merge`, which was the deploy source until 2026-11-29.
  - `~/ARSANN_legacy/arsann-website`: older separate clone.
  - What moved and why: `docs/audit/2026-12-21-inventory/INVENTORY.md`; undo with its `harness/move-legacy.mjs restore ~/ARSANN_legacy`.

  Do not edit, build, install into, or run state-changing git commands in them. Read-only diffing is fine.
- **Backups** of the consolidation: `~/ARSANN/_backups/2026-11-29-consolidation/` (git bundles, patches, untracked tarballs, checksums). Never delete them.
- **Single source of truth for engineering decisions:** `docs/ARSANN_CINEMATIC_WEBGL_MASTER_PLAN.md`. Extend it; never start a parallel plan.

## 2. Blender file protection (NON-NEGOTIABLE, no exceptions)

All existing Blender files (`*.blend`, `*.blend1`, …) are **read-only** for website engineering. That includes:

- everything under `~/ARSANN/scenes/` and `~/ARSANN_legacy/` (which holds the former `~/ARSANN/archive/`);
- this repo's tracked `export/scene01_export_copy.blend`;
- `ARSANN_City_v11_Kingdom_Centre.blend` and every later version.

**Prohibited:**

- modifying or saving any Blender file;
- overwriting, deleting, renaming or moving one;
- changing geometry, materials, lighting, cameras, collections or modifiers;
- running optimization, baking or export scripts that modify or save Blender files (this includes `scripts/export_glb*.py`, which is suspended);
- creating new Blender derivatives without explicit owner approval;
- automatically applying Blender-related recommendations from the master plan;
- git operations that would rewrite a tracked `.blend` (`checkout`/`switch`/`reset`/`clean`/`stash` across commits where its blob differs). Check `git ls-tree` first.

**Permitted:** read-only inspection that writes nothing to the source file, e.g. `Blender -b <file> --python <stats script>` where the script never saves.

If a website optimization needs Blender work, document the requirement, the affected objects, the expected benefit and the recommended procedure in the master plan, and leave it **pending for the Blender production team** (the owner and GPT). Website-side preparation may only use already exported assets (`public/`, `scenes/GLB/`). If that is impossible, report it as blocked.

**Verification:** record SHA-256 checksums of all ARSANN Blender files before and after every implementation milestone. The baseline is `~/ARSANN/_backups/2026-11-29-consolidation/blender_checksums_before.sha256`. Any changed Blender file is an immediate NO-GO, whatever the performance gain.

## 3. Engineering rules

- **Measure before claiming.** Use `docs/audit/<date>/harness/`, run before and after on the same machine, profile and URL, and record cold and warm runs. A successful build is not proof of quality or performance.
- **No creative changes** beyond the agreed edits (`../docs/ARSANN_PROJECT_STATUS_AND_SCENE_NUMBERING_2026-11-22.md` §4). Timing, look, copy and camera changes need owner approval.
- **Build hygiene:** a local `next build` with a custom `NEXT_DIST_DIR` edits `tsconfig.json`; revert that edit. Never commit `out/`, `.next*`, or audit run outputs bigger than summaries.
- **Deployment check:** `node scripts/verify-deploy.mjs` compares the live site's build SHA with `origin/main`.

## 4. Materials: one folder for every scene (owner, 2026-12-21)

- Every material any scene uses lives in `~/ARSANN/materials/` (one copy, with its source and licence in `library.json`). Full rule,
  layout and steps: `docs/MATERIALS_LIBRARY.md`.
- New materials go into the library first, then into a scene. Blender files link them by relative path; no scene folder keeps its own
  copy, and no library texture is packed into a `.blend`.
- The website ships each material once, from the library, through the encoder (`public/materials/`), shared by every scene and fetched
  in the background before the first scene that needs it.
- Moving or relinking existing Blender files for this rule follows §2: the owner's approval, checksums before and after.
- Since 2026-12-21 (step M1) the city's materials, with the five paving `.blend` libraries, are in `~/ARSANN/materials/`. The city and
  services files reach them through two folder links, `~/ARSANN/scenes/scene-04-the-journey/arsann-city/materials` and
  `~/ARSANN/scenes/scene-05-our-services/blender/materials`: never remove or replace them, never move `~/ARSANN/materials`.

## 5. Reference documents

- `docs/ENGINE.md`: how the engine works (story, scheduler, A/B/C presentation, films, loading, stability, phone work).
- `docs/STUDIO.md`: ARSANN Studio, the development inspector.
- `docs/MATERIALS_LIBRARY.md`: the materials rule.

