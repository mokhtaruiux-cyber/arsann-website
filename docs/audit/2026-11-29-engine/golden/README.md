# Deterministic visual regression (slice S0/VR) — results

Golden frames come from `scripts/perf/golden.mjs` running on a Studio build. For every frame:

- the Studio panel is hidden;
- the ambient clock is frozen at `AMBIENT_REF = 12`;
- the story is jumped (no smoothing) to the reference progress;
- a full-page screenshot is taken.

There are 14 reference frames (`src/lib/engine/referenceFrames.ts`), captured at two sizes: desk (1728×1117 @2) and phone (390×844 @3, touch).

Comparisons use `scripts/perf/compare.mjs`:

- **MAD:** mean absolute RGB difference, 0–255;
- **% > 24:** share of pixels whose largest channel differs by more than 24;
- **p99.9:** 99.9th-percentile difference.

## 1. Reproducibility (S0 build, two independent runs)

`golden_runA` vs `golden_runB`, same build: **28/28 frames bit-identical (MAD 0)**. That includes the drifting cloud layers, the arc pulses and the dive clouds.

## 2. E1 changes vs S0, with the original JPEG ground textures (`?deserttex=jpg`)

These changes are tested:

- the stepped dune terrain;
- the faster `finishOrganicGeometry`;
- per-mesh actor finishing;
- the PMREM in its own task;
- the shadow-depth program warm-up;
- the Earth compiling with its HDR target bound.

| Set | Frames | MAD | % > 24 | p99.9 |
|---|---|---|---|---|
| desk, all 14 reference frames | 14/14 | **0** | 0 | 0 |
| phone, all 14 reference frames | 14/14 | **0** | 0 | 0 |

The work was reordered and split, and none of it changes a pixel.

## 3. KTX2 ground textures vs the JPEG originals (same E1 build)

| Frame | View | RDO set (default) MAD / p99.9 | UASTC MAD / p99.9 | ETC1S colour MAD / p99.9 |
|---|---|---|---|---|
| dive | desk | 0.109 / 1 | 0.109 / 1 | 0.175 / 1 |
| dive-landing | desk | 0.507 / 3 | 0.26 / 2 | 0.541 / 3 |
| horse-wide | desk | 0.149 / 2 | 0.05 / 1 | 0.181 / 2 |
| horse-face | desk | 0.082 / 1 | 0.028 / 1 | 0.102 / 2 |
| rein-close | desk | 0.154 / 2 | 0.047 / 1 | 0.177 / 2 |
| dive | phone | 0.123 / 1 | 0.123 / 1 | 0.243 / 1 |
| dive-landing | phone | 0.351 / 2 | 0.25 / 1 | 0.408 / 2 |
| horse-wide | phone | 0.124 / 2 | 0.06 / 1 | 0.151 / 2 |
| horse-face | phone | 0.096 / 2 | 0.042 / 1 | 0.118 / 2 |
| rein-close | phone | 0.148 / 2 | 0.058 / 1 | 0.169 / 2 |

- **No pixel differs by more than 24 in any variant.**
- An ×32-amplified difference image of `rein-close` (desk, RDO vs JPEG) shows only fine noise in the sand. The horse, man, rope and sky are identical.
- Desk crops of the landing ground at 1:1 are indistinguishable by eye.
- **Default chosen:** the RDO set, 5.7 MB vs 9.6 MB of JPEG transfer and about 42 vs 92 MB of estimated GPU memory.
- **Comparison files:** the UASTC and ETC1S comparison files are not shipped. Regenerate them with `VARIANTS=uastc,etc1s node scripts/encode-desert-ktx2.mjs`.

## How to reproduce

```bash
STUDIO=1 scripts/perf/build.sh studio $TMPDIR/arsann-builds
```

```bash
node scripts/perf/serve.mjs $TMPDIR/arsann-builds/studio 3196
```

```bash
node scripts/perf/golden.mjs http://localhost:3196/arsann-website/ A
```

```bash
node scripts/perf/golden.mjs http://localhost:3196/arsann-website/ B --q "deserttex=jpg"
```

```bash
node scripts/perf/compare.mjs perf-results/golden_A/desk perf-results/golden_B/desk
```
