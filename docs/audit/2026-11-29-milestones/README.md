# Milestones A–C evidence (2026-11-29)

Results quoted in master plan §21. Produced with `scripts/perf/` against CI-identical static exports. Each build was made from one commit in a temporary worktree (sparse checkout without `*.blend`) and served by `scripts/perf/serve.mjs` (base path, gzip, `max-age=600`).

| Label | Commit | Content |
|---|---|---|
| B0 | `a14b712` | Production code + harness probe (reference "before") |
| B1 | `d9dff39` | + font preload base path (ARS-017) |
| B2 | `4d9c70a` | + progress kept as a fraction (ARS-009, first attempt, measured as failing) |
| B3 | `2e21953` | + hero entrance at loader release (ARS-010) |
| B4 | `71d1ac2` | + conditional KTX2 preloads (ARS-016) |
| B5 | `e4e11c1` | + imported shader warm-up WIP (ARS-002) |
| B6 | `1b16c4c` | + offline horse surface samples (ARS-003) |
| B7 | `5109b5f` | + render flags (ARS-005) |
| C1 | `5432fa3` | + fixed stage, spacer (ARS-008) |
| C2 | `26cad0e` | + lvh/svh, safe areas (ARS-007) |
| C3 | `77f06d4` | + one smoothing stage (ARS-011, measured with a jump-publish bug) |
| C4 | `f80effd` | + restore and jump fixes (final) |

| Folder | Contents |
|---|---|
| `checks/checks_<label>.jsonl` | Targeted checks (fonts, rotate, hero, preload, actors at 1× and 4× CPU, surface, step, shots) |
| `render/render_B7.json` | High-tier render-flag variants: vsync-off frame times, GPU estimates |
| `full/` | Cold and warm full-scenario runs for B0 and C4 (summaries + compressed raw data) |
| `recordings/` | Phone-emulation videos: opening → loader → hero → swipes → rotation, B0 vs C4 |
| `screens/` | Contact sheets and diff images (B0 vs C4) |

Machine: Apple M2 Pro, Chrome (Playwright 1.65.1, headless, ANGLE Metal). Phone = 390×844 emulation with 4× CPU throttle; the GPU is not throttled. None of this is real-device evidence.
