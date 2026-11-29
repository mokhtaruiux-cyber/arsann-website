# Evidence: slices D, E1, S0 (master plan v1.2, §24–§25)

**Branch and builds:**

- Branch: `engine/2026-11-29`.
- BEFORE: `828ea37`.
- FINAL: `4513588`.
- All runs were on the same Mac in headless Chrome stable (ANGLE/Metal), served by `scripts/perf/serve.mjs`.

| Folder | Content |
|---|---|
| `d/` | Frame ownership: `ownership.mjs` output for the scheduler and for `?scheduler=legacy` |
| `e1/` | `checks prep` output at each E1 step (E1a baseline → E1c → E1d) |
| `e1/identity/` | Node scripts proving the stepped dune terrain and the new `finishOrganicGeometry` are bit-identical to the old code, plus the PMREM micro-benchmark. Run `node docs/audit/2026-11-29-engine/e1/identity/bench.mjs "$PWD"` and `node docs/audit/2026-11-29-engine/e1/identity/dunes.mjs` from the website folder |
| `s0/` | ARSANN Studio v0 on the final code: the Earth arcs, the horse face and the rein close-up, with the panel open (lossless WebP) |
| `golden/` | Deterministic visual regression results; KTX2 vs JPEG ground crops and a ×32 difference image |
| `quality/` | Rendering-quality comparison sheets (Earth and desert, desk and phone, 1:1 crops, lossless WebP), plus `metrics.md` / `metrics.json` |
| `bench/` | The final serial ABBA suite, BEFORE vs FINAL. Files: `report.md`; `full/*.json.gz` (raw `run.mjs` output, 2 reps × cold/warm × desk/phone × 2 builds); `prep/*.jsonl` (desert preparation check, 1× and 4× CPU); `shader_cache_state.log` (macOS Metal cache before and after every run) |
| `bench/suite1_9954a84/` | The first suite against `9954a84`: its report; render-variant cost (Earth and desert flags, desk and phone); Studio overhead (`overhead.json`). This suite found the duplicate KTX2 loader and the remaining 56–89 ms mount tasks, fixed in `4513588` |

**Reproduce:** see `scripts/perf/*.mjs`; every script's header documents its usage. Regenerate the report with:

```bash
node scripts/perf/bench-report.mjs <benchDir>
```
