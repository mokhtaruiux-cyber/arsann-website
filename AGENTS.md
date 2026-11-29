<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# ARSANN repository rules (all agents: Claude, GPT/Codex, others)

Full text: `CLAUDE.md` (same rules) and `docs/ARSANN_CINEMATIC_WEBGL_MASTER_PLAN.md` (the single engineering source of truth).

1. **Canonical working directory:** `~/ARSANN/website`. `~/ARSANN/website-merge` and `~/ARSANN/arsann-website` are frozen legacy copies: read-only until the owner approves archiving them.
2. **`main` is production** (push = GitHub Pages deploy). Never push or merge to `main`, and never deploy, without explicit owner approval. Work on topic branches, one commit per fix, with `ARS-0xx` IDs.
3. **Blender files are READ-ONLY for website engineering. No exceptions.** Do not modify, save, overwrite, delete, rename or move any `*.blend*` file (including `ARSANN_City_v11_Kingdom_Centre.blend`, every later version, and this repo's `export/scene01_export_copy.blend`). Do not run baking, optimization or export scripts that touch them, and do not create Blender derivatives without explicit owner approval. Read-only inspection that saves nothing is allowed. Blender-side work needed by the website is documented in the master plan and left pending for the Blender production team. Checksums are verified before and after each milestone; any change is an immediate NO-GO.
4. Measure before and after every performance change with the harness in `docs/audit/`. A build passing is not proof.
