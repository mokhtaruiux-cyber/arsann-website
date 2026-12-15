# ARSANN — Cinematic WebGL Master Plan

| | |
|---|---|
| Status | **v1.2 — slices D (application scheduler), E1 (desert preparation) and S0 (ARSANN Studio v0) implemented on a local branch; stopped at the architecture approval gate before slice F** |
| Date | 2026-11-29 |
| Production baseline | `34e56c4` (`main`, GitHub Pages run 45221263797). Unchanged: nothing was deployed or merged into `main` |
| Work branches | `consolidation/2026-11-29` (Milestone A) → `stabilization/2026-11-29` (Milestones B, C, ends `828ea37`) → `engine/2026-11-29` (slices D, E1, S0) in `~/ARSANN/website`. Local only, not pushed |
| Evidence | `docs/audit/2026-11-29/` (v1.0 baseline), `docs/audit/2026-11-29-milestones/` (v1.1 before/after), `docs/audit/2026-11-29-engine/` (v1.2: serial benchmarks, golden frames, quality sheets), `docs/consolidation/2026-11-29/INVENTORY.md` |
| Harness | `scripts/perf/` (maintained); `docs/audit/2026-11-29/harness/` (frozen v1.0 copy) |

**Rule for every agent and developer:** this is the single source of truth for ARSANN web engineering. Extend it; never write a parallel plan.

- Repository and Blender rules are in `CLAUDE.md` and `AGENTS.md` and are binding.
- Creative rules in `../../docs/ARSANN_PROJECT_STATUS_AND_SCENE_NUMBERING_2026-11-22.md` §4 override anything here that would change the look.

**Evidence labels:**

- **[V]** measured;
- **[C]** verified by reading code or files;
- **[H]** hypothesis needing a real device, Safari or missing assets;
- **[R]** recommendation;
- **[D]** owner decision (binding).

---

## 0. Owner decisions recorded in v1.1 [D]

These override any earlier wording in this document.

1. **Stack is kept.** Next.js, React, three.js, R3F, GSAP/ScrollTrigger, Lenis and Lottie are not replaced.
2. **Repository consolidation (ARS-001) comes first.** No production deployment and no merge into `main` without owner approval. No working copy is deleted or archived until consolidation is verified and approved.
3. **Unified cinematic engine** is the target: one authoritative application animation scheduler, one normalized story-progress model, one Scene Director, one persistent WebGL renderer, and one coordinated rendering and tone-mapping pipeline. Scenes stay modular, asset preparation and eviction are direction-aware, and rendering quality is adaptive.
   - **Acceptance is deterministic *application* frame ownership,** not a browser-wide rAF callback count. Third-party internal loops (e.g. ScrollTrigger's Chrome workaround) are not failures unless they cause measurable duplicate work or desynchronisation.
   - The React ref/subscription architecture is preserved.
   - Scenes migrate incrementally, each with visual regression tests and a rollback flag.
4. **Mobile is release-blocking.** Emulation supports development but never counts as mobile sign-off. Real-device gates stay open until `docs/qa/REAL_DEVICE_QA_CHECKLIST.md` is completed on physical devices.
5. **ARSANN City is a cinematic environment, not an open-world game:** one visually continuous city made of independently delivered **cinematic modules**, divided by approved scenes, camera paths, service areas and transitions. Spatial chunking happens inside a module only where it is measurably beneficial; there is no uniform grid as the primary architecture (§11).
6. **Posters are emergency fallbacks, not the normal transition mechanism.** Approved transitions conceal preparation, and fallbacks never move the camera or the story position (§12).
7. **Materials:** hybrid Blender + three.js. Standard glTF PBR is the default; custom shaders only for approved effects or with measured advantage. Parity is proven on representative assets before the pipeline is standardised. Budgets are provisional until validated against approved reference frames and real devices (§10, §15).
8. **ARSANN Studio**, a development-only engine inspector, is mandatory and is excluded from production (§20).
9. **Blender files are READ-ONLY. No exceptions** (§9.0). Any modification of a protected Blender file is an immediate NO-GO.
10. **Authorized now:** Milestones A, B and C (§21). The full single-renderer migration does **not** start before these results and the dependency graph (§17) are reviewed.
11. **v1.2 authorization (Milestones A–C review):**
    - **Authorized:** slices D, E1 and S0.
    - **Rendering defaults stay unchanged.** Deterministic quality comparison sheets are prepared for decision (§25).
    - **Measurement integrity:**
      - serial runs with no competing processes;
      - same hardware and flags for before and after;
      - repetitions;
      - cold and warm reported separately;
      - shader-cache state recorded;
      - measurement scopes reconciled (§24.4).
    - **Mobile:** ARS-007 and ARS-008 stay open. No iOS runtime is installed without approval. Logo animation and loader timing are unchanged. A LAN preview procedure is provided (`scripts/preview-lan.sh`).
    - **Not authorized:**
      - slice F;
      - any Blender work;
      - production deployment, push or merge to `main`;
      - deleting legacy copies;
      - hosting migration;
      - City or Services integration.
    - **Protected Blender files:** all 71 remain protected. Blender files are excluded from worktrees, archives and build scratch operations.

---

## 1. Executive status

### v1.2 — after slices D, E1, S0 (branch `engine/2026-11-29`, head `4513588` + this document)

- **D — one application scheduler: done.**
  - Fixed per-frame order: input → progress → scene → render → post.
  - Rendering on demand.
  - Application rAF callbacks per frame: 3–4 → 2.
  - The desert renders once while idle instead of every frame.
  - 0 duplicate renders.
  - `?scheduler=legacy` rollback (§24.1).
- **E1 — desert preparation without freezes: done; all first-frame gates met** (§24.2, §24.4). Serial benchmark, BEFORE `828ea37` → FINAL, two repetitions:
  - **Worst frame over the whole story:**
    - desktop: 272 → 53 ms cold, 250 → 37 ms warm;
    - phone at 4× CPU: 211 → 58 ms cold, 655 → 55 ms warm.
  - **First desert frame:** 20.6 ms desktop, 36.1 ms at 4× CPU.
  - **While the desert is visible:** 0 shader links and 0 blocking stall.
  - **While the Earth renders:** no task ≥ 50 ms at 1× CPU.
  - **Memory and transfer:** GPU estimate −51 MB; desert texture download 9.6 → 5.7 MB.
  - **Visuals:** unchanged (KTX2 vs JPEG MAD ≤ 0.51; everything else bit-identical).
- **S0 — ARSANN Studio v0: done.**
  - Dev-only inspector on the real engine.
  - Golden frames bit-identical across runs (clouds and arcs included).
  - Not in the production bundle.
  - Overhead −0.6% fps with the panel closed (§24.3).
- **Rendering quality:** comparison sheets are ready (§25). Defaults are unchanged.
  - Desktop canvas AA off is pixel-identical.
  - MSAA 4 → 2 is indistinguishable at 1:1.
  - DPR 1.5 visibly softens the arcs.
- **Open, new:**
  - ARS-040: desktop reverse-pass Earth resume frame, pre-existing, GPU-side.
  - ARS-041: phone-cold loader release +100 ms.
  - ARS-036 (mitigated), ARS-037, ARS-038.
  - ARS-007 and ARS-008 stay open until the real devices are tested (LAN preview ready: `scripts/preview-lan.sh`).
- **Blender:** 71/71 files unchanged (SHA-256 and mtime, §9.0).
- **GO / NO-GO for the unified renderer (F): NO-GO** until the first real-device baseline exists (§23).

### v1.1 — after Milestones A–C

- **A — consolidation: done, verified, pending your approval to merge.** One canonical working directory (`~/ARSANN/website`). Every copy is inventoried and backed up (git bundles, patches, tarballs, a restore test). A clean build of the deployed commit reproduces production byte-for-byte (all JS chunks and CSS; only Next's random build ID differs). `npm run verify:deploy` reports the live SHA. Details: `docs/consolidation/2026-11-29/INVENTORY.md`.
- **B — isolated fixes: 7 items, all measured before and after on the same machine and profile** (§21.2):
  - **Fonts:** font 404s 2 → 0 per page.
  - **Slow-link phones:** 1,463 → 265 KB of Earth texture downloads.
  - **Hero entrance:** never visible → plays at loader release.
  - **Actor-mount freeze:** 649 → 84 ms desktop, 2,733 → 147 ms at 4× CPU. Ray casts are replaced by samples derived offline from the exported `horse.glb`; in-browser check: 1,420/1,420 identical, max difference 0.
  - **Shader warm-up:** programs linked while the desert is visible 14 → 3.
  - **High tier:** render-flag experiments are ready for decision.
- **C — scroll and viewport: implemented, desktop and emulation verified, real-device gates open.**
  - **Rotation and resize** keep the story within 0.0001 (before: 20% → 43%, 50% → 100%, desktop resize → 0).
  - **Fixed stage** from the first paint, no pin.
  - **Full-bleed `100lvh` canvas,** with copy and UI inside `100svh` and safe areas.
  - **One smoothing stage for wheel input:** 50% of a wheel step in 192 ms instead of 296 ms, 95% in 645 ms instead of 784 ms.
  - Layout is unchanged on every tested viewport (EN/AR).
- **Remaining largest freeze:** the first visible desert frame still takes 224–246 ms on desktop and 606–647 ms at 4× CPU, because 2K JPEG ground textures are decoded and uploaded on the main thread (ARS-031). This is the top item of the next slice, E1.
- **Blender:** 71/71 ARSANN Blender files have identical SHA-256 before and after every milestone (§9.0).
- **GO / NO-GO for the unified-renderer migration: NO-GO now; conditional GO after slices D, E1 and Studio v0 pass their gates and the first real-device baseline exists** (§23).

---

## 2. Repository, branches, deployment [V]

| Item | State |
|---|---|
| Canonical working directory | `~/ARSANN/website` (owns the git repository) |
| Branches | `consolidation/2026-11-29` = `34e56c4` + 6 commits (docs, rules, deploy SHA, Tailwind docs exclusion, preserved files). `stabilization/2026-11-29` = consolidation + Milestone B/C commits (§21) |
| Frozen legacy copies | `~/ARSANN/website-merge` (worktree, branch `main-merge` = `34e56c4` + 1 WIP file, imported into B5); `~/ARSANN/arsann-website` (older clone; its edits are superseded, see inventory). Not modified; awaiting your approval to archive |
| Backups | `~/ARSANN/_backups/2026-11-29-consolidation/` with `RESTORE.md` |
| Deployment | Push to `main` → `.github/workflows/pages.yml` → static export → GitHub Pages. Now also writes `out/version.json`. Every page carries `<meta name="arsann-build">`. `npm run verify:deploy` compares live with `origin/main` |
| Build reproducibility | Clean build from `git archive` equals production (JS and CSS byte-identical) [V]. Note: Tailwind v4 scans untracked files, so **the CI build (clean checkout) is the reference build**; `docs/` is excluded from scanning (ARS-032) |

Pending owner approval: merge to `main` (deploys), pushing the branches, fast-forwarding the stale local `main` ref, archiving the two legacy copies.

---

## 3. Verified baseline (v1.0, production `34e56c4`) [V]

Full numbers: `docs/audit/2026-11-29/results/*.summary.json`.

Conditions:

- Apple M2 Pro, 16 GB.
- System Chrome in Playwright 1.65.1 (headless, ANGLE Metal, real GPU).
- Live site over the network (Fastly Frankfurt edge).
- Phone = 390×844 @3×, 4× CPU throttle; **the GPU is not throttled**.

| | desk 2× (low tier) | desk 2× high tier | phone emu |
|---|---|---|---|
| Loader gone (first interactive frame) | 3,794 ms | 3,853 ms | 4,585 ms |
| Forward pass p95 / p99 / worst | 18.3 / 19.2 / **2,029 ms** | 18.4 / 19.1 / 690 ms | 17.8 / 34.3 / **2,664 ms** |
| Shader link stalls (first visit) | 18 / 2,756 ms | — | 15 / 297 ms |
| GPU allocation estimate | ≈ 177 MB | **≈ 635 MB** (383 MB MSAA RBs) | ≈ 127 MB |
| Heap growth over 3 cycles | +0.2 MB | +0 | +0.1 MB |
| React commits per forward pass | 7 | 8 | 6 |
| CLS | 0 | 0 | 0 |

**City v11** (read-only statistics):

- 273.1 M evaluated triangles across 21,661 mesh instances, from only 4,318 unique meshes (50 shared).
- 80.8% of the triangles is 11,232 "Horizon olive" trees at about 19.6 k triangles each (§11).

---

## 4. Root causes — scrolling and animation (status v1.1)

| # | Finding | Status |
|---|---|---|
| A1 | No single **application** frame owner: GSAP ticker, R3F loop, desert loop and car rAF are independent | **Open → slice D.** Acceptance criterion per decision 3 |
| A2 | Two smoothing stages in series (Lenis + damper) | **Fixed (ARS-011):** wheel goes through Lenis only. Measured t50 296 → 192 ms, t95 784 → 645 ms (same build, `?smooth=legacy` vs default) |
| A3 | Scene preparation and shader compiles inside the scroll | **Partly fixed:** ray casts gone (ARS-003), shader links while visible 14 → 3 (ARS-002). **Texture decode/upload remains (ARS-031)** |
| A4 | Story position stored in pixels | **Fixed (ARS-009):** \|Δp\| ≤ 0.0001 on rotation and resize |
| A5 | Pin toggles `position:fixed` after scroll starts; no overscroll lock | **Fixed in code (ARS-008):** fixed stage + spacer + `overscroll-behavior-y:none`. **Device gate open** |
| A6 | Static frames rendered continuously | Open → slice D (render-on-demand per renderer) |
| A7 | Label layer reads layout in the ticker | Open (ARS-030, low) |
| A8 | React is not the problem | Confirmed (≤ 8 commits per full pass) |

## 5. Root causes — mobile viewport and initial state (status v1.1)

| # | Finding | Status |
|---|---|---|
| M1 | Stage `100svh` leaves a strip when toolbars hide | **Fixed in code (ARS-007):** canvas `100lvh`; copy/UI lifted by `--vh-gap = 100lvh − 100svh`; `viewport-fit=cover`; safe-area margins. **Device gate open:** Chromium emulation has no dynamic toolbar (svh = lvh), so it cannot show the gap |
| M2 | "Ordinary page scroll before the Earth" | **Fixed in code (ARS-008), hypothesis-level cause.** Not reproducible in Chromium (0 unpinned frames before and after). Requires an iPhone recording (checklist §2.2) |
| M3 | Hero entrance hidden under the loader | **Fixed (ARS-010):** entrance starts at loader fade, verified desktop and phone emulation |
| M4 | Safari scroll restoration on reload | Open, untested (needs Safari) |
| M6 | Desert renders at DPR 1 on phones | Open (ARS-013) → slice Q |
| M7 | Rotation teleports the story | **Fixed (ARS-009)** |
| M8 | Layout / RTL parity | Unchanged and verified at 360×740, 430×932, 844×390, 768×1024, 1024×1366 EN/AR (no overflow or overlap) |
| M9 | Slow-link duplicate download | **Fixed (ARS-016):** 1,463 → 265 KB |

## 6. Three.js rendering findings (v1.0, still valid)

1. Two persistent WebGL contexts (+1 boot probe), never released; no shared shader cache.
2. High-tier composer: half-float MSAA×4 at full DPR 2 plus canvas AA. Experiments are now behind flags (ARS-005, §21.2 B7).
3. Low-tier Earth textures are kept after the high-tier upgrade (ARS-027).
4. `frustumCulled = false` on all Earth layers and actors (fine for the globe, wrong for a city).
5. Context loss: the Earth switches to the static fallback without restore; the desert has no handler (ARS-020).
6. Two separate tone-mapping setups (Earth composer AgX; desert renderer AgX with altitude-driven exposure 1.15→1.55). The seam relies on clouds.

---

## 7. Target architecture: unified cinematic engine [D/R]

```mermaid
flowchart LR
  IN[Wheel / touch / keys] --> LENIS[Lenis: wheel smoothing only]
  TICK((Application scheduler<br/>gsap.ticker)) --> LENIS
  LENIS --> PM[ProgressModel<br/>normalized 0..1, kept on resize/rotation]
  TICK --> DIR[SceneDirector.update p, dt]
  PM --> DIR
  DIR --> MODS[Scene modules<br/>Earth · Desert/Heritage · Journey · City modules · Services]
  DIR --> DOM[DOM timelines: write-only refs/subscriptions]
  DIR --> REN[One WebGL2 renderer<br/>one tone-mapping pipeline<br/>render-on-demand + transition compositor]
  AM[AssetManager<br/>prefetch · decode · upload · warm · evict] --> MODS
  QG[QualityGovernor] --> REN
  STU[ARSANN Studio<br/>dev-only, same renderer] -.observes/controls.-> DIR
```

- **Frame-ownership acceptance (decision 3):** in every frame, the application scheduler runs these in a fixed order: input/Lenis → progress → scene state → DOM writes → render. The harness proves it by checking that the progress used by every renderer in a frame equals the progress published in that frame (no one-frame lag and no double update), and that no application loop renders a frame whose inputs have not changed. Browser-internal or library-internal rAF callbacks are counted but not gated.
- **Incremental migration:** each scene module moves to the shared renderer behind a flag (`?engine=legacy` keeps the old path), with a golden-frame comparison (§16) and a rollback commit. React keeps mounting the canvas and the HTML overlays; scene logic is framework-agnostic TypeScript.

## 8. Animation and scroll strategy (implemented parts marked)

1. **Fixed stage, no pin. ✓ (C1).** `.s01-stage{position:fixed}` from first paint. A `.s01-spacer` provides the length. ScrollTrigger only measures (`trigger: spacer`, `end` from the measured `100svh`).
2. **Progress is the state, not pixels. ✓ (B2 + C4).** Every ScrollTrigger refresh and every controller re-creation restores the same fraction. Note: ScrollTrigger does not maintain `st.progress` for a trigger without pin or animation, so the controller keeps the value from `onUpdate`.
3. **One smoothing stage. ✓ (C3).** Wheel: Lenis only. Touch: native momentum plus a 16/s follower. Jumps larger than 2% of the story (scrollbar, keyboard) are followed at 9/s so the camera never teleports. `?smooth=legacy` restores the old behaviour. Lenis `lerp` tuning is a creative decision (current 0.085).
4. **Determinism.** State is a function of progress; time drives ambient shimmer only. Note for testing: time-driven shaders (clouds, arcs) make screenshots depend on elapsed time, so Studio provides a time freeze (ARS-033).
5. **Loader hand-off. ✓ (B3).** The hero entrance starts at loader fade. Capping the Lottie loop wait (ARS-021) still needs owner approval.
6. **Overscroll. ✓ (C1).** `overscroll-behavior-y:none` on the live experience only (`html:has(.s01-root)`).

---

## 9. Blender → WebGL production pipeline

### 9.0 Blender file protection (NON-NEGOTIABLE) [D]

All existing Blender files are **read-only** for website engineering. This includes `ARSANN_City_v11_Kingdom_Centre.blend`, every later version, everything under `scenes/` and `archive/`, and the repo's `export/scene01_export_copy.blend`.

**Prohibited:**

- modifying or saving;
- overwriting, deleting, renaming or moving;
- changing geometry, materials, lighting, cameras, collections or modifiers;
- running optimization, baking or export scripts that modify Blender files;
- **creating Blender derivatives without explicit owner approval**;
- automatically applying any Blender recommendation in this plan;
- git operations that would rewrite a tracked `.blend`.

**Permitted:** read-only inspection that saves nothing.

Website-side preparation may use **exported assets only** (`public/`, `scenes/GLB/`). Where Blender work is needed, this plan documents the requirement, affected objects, expected benefit and procedure, and leaves it **pending for the Blender production team** (the owner and GPT).

**Verification:** SHA-256 of all 71 ARSANN Blender files is recorded before and after every milestone, at `~/ARSANN/_backups/2026-11-29-consolidation/blender_checksums_*.sha256`.

**Results:**

- Before Milestone A, after Milestone A, and after Milestones B/C: **71/71 identical** [V].
- Temporary build worktrees used sparse checkout without `*.blend`, so no Blender file was written.
- **One disclosure:** the clean-build verification in Milestone A extracted the deployed tree with `git archive`. That wrote a byte-identical copy of the tracked `export/scene01_export_copy.blend` into a scratch folder outside the project (`$TMPDIR/…/cleanbuild/export/`). No protected file was touched. The copy was left in place for your decision; later builds excluded `*.blend`.
- **v1.2 (start of D/E1/S0 vs end, `blender_checksums_start_DE1S0.sha256` → `blender_checksums_after_DE1S0.sha256`, plus `blender_mtimes_after_DE1S0.txt`):**
  - **71/71 identical** in SHA-256, modification time and size [V].
  - A full search of `~/ARSANN` and `~/Documents/ChatGPT/ARSANN` finds the same 71 paths and no new Blender file.
  - The BEFORE benchmark build (`828ea37`) was extracted with `git archive … ':(exclude)*.blend' ':(exclude)*.blend1'`; 0 Blender files were written.
- **Second disclosure (v1.2):** the Milestone-A restore test (a `git clone` from the bundle, 2026-11-29 01:54) also contains a byte-identical copy of the tracked `export/scene01_export_copy.blend`, at `$TMPDIR/…/restoretest/r/export/` (git blob `cb07717`, the same as the cleanbuild copy). It predates this phase. Like the first copy, it is untouched and left for your instruction.

### 9.1 Pipeline stages (each stage needs owner approval where it touches Blender)

The v1.0 stages are kept: approval MP4 → web derivative → geometry → UVs → materials → baking → naming → units → export → validation → visual regression.

From v1.1, stages 2–6 (derivative, geometry, UVs, materials, baking) are **Blender-team work, executed only with explicit owner approval, never by website agents**. Website agents own stages 8–11 on exported files:

- `gltf-transform` optimisation and compression;
- KTX2 encoding;
- validation;
- runtime-derived data (like `horse-surface-hits.v1.json`).

### 9.2 Budgets per asset class (provisional, §15)

Unchanged from v1.0:

| Class | Budget |
|---|---|
| Hero characters | ≤ 60 k triangles, 2K/1K textures |
| Hero vehicle | ≤ 80 k triangles |
| Traffic vehicle | LOD0 ≤ 8 k |
| Landmark | ≤ 150 k triangles |
| Generic building | ≤ 5 k triangles |
| Vegetation | LOD0 ≤ 4 k, LOD1 ≤ 400, plus impostor |
| Interior chunk | ≤ 300 k triangles |

**They never override approved visual quality:** where an approved shot needs more, the budget is renegotiated with measurements.

### 9.3 Compression decision method

Unchanged: measure transfer size, decode time (main thread and worker), GPU memory and visual difference per asset class. Default expectation, still to verify: meshopt for animated and instanced assets, Draco only with more than 25% transfer gain, KTX2 everywhere.

---

## 10. Material and shader responsibility matrix

The v1.0 matrix stays the single matrix. Codes: **B** baked · **P** glTF PBR · **X** PBR plus three.js extension or `onBeforeCompile` · **S** custom GLSL · **R** runtime procedural.

| Material | Code | Blender (owner/GPT, with approval) | Three.js | Maps | Desktop / Mobile | Cost | Acceptance |
|---|---|---|---|---|---|---|---|
| Earth surface day/night | S | UVs, sun dir, reference renders | terminator, twilight, night mask | day/night 4K KTX2, mask | 4K UASTC / 4K ETC1S | Low | Matches `cycles_reference_*` frames |
| Earth clouds | S→B | cloud map | lit alpha shell (move runtime RT bake to KTX2) | cloud alpha | 4K / 2K | Low | No banding |
| Atmosphere / ocean | S | reference only | Fresnel shell / GGX on mask | mask | full | Low | Limb ΔE ≤ 3 |
| Cloud cover hand-off | S→X | — | fbm → pre-baked tiling noise + 1 octave | noise atlas | 3 / 2 layers | Med–High | Billowing, never flat fog |
| Desert sand / dunes | P+X | (dune mesh bake = Blender task, pending) | detail normal, macro tint | KTX2 albedo/normal/rough (today 2K JPG, ARS-031) | 2K / 1K | Med | Matches approved landing |
| Sky / haze | S | reference | one sky + fog model for dive and heritage | — | full | Low | Seamless seam |
| Horse coat / hair | X | rig, normals, groom → cards (pending, needs approval) | rim/sheen | albedo, normal, ORM, cards | 2K / 1K | Med | Close-up P≈0.58 vs Figma 28:82 |
| Human skin / clothing | X / P | skin and fabric bakes (pending) | wrap diffuse, sheen | albedo, normal, ORM | 2K / 1K | Med / Low | No waxy look |
| Golden rope | B+X | braid model ≤ 15 k + normal (pending) | dissolve + gold rim via UV1 | albedo, normal, ORM | full | Low | Same dissolve timing |
| Leather halter | P | strap model (pending; today runtime ribbons on offline samples) | — | albedo, normal, ORM | 1K / 512 | Low | — |
| Automotive paint / glass | X | flake normal, tint | clearcoat; transmission hero-only | flake normal | clearcoat+flakes / clearcoat | Med / High | Matches EEVEE frames |
| Marble / Najdi limestone | B+P | bake procedurals to trim sheets (pending) | optional box-projected env | albedo, normal, ORM | 2K / 1K | Low | — |
| Architectural glass | X | mullion trim, interior atlas (pending) | env + Fresnel, interior parallax Ultra-only | — | Ultra/High / env | Med | KC V9 look at overview |
| Asphalt / markings | B+P | AO and decal bake (pending) | detail blend | — | 2K / 1K | Low | — |
| Vegetation | B+X | LODs + impostor bake (pending) | alpha-test, vertex wind, dithered LOD fade | atlas | 3 LODs+imp / 2+imp | Med | No pop; silhouette holds |
| Neon labels | S + HTML | anchors | emissive + bloom-lite; names stay HTML | — | bloom / bloom-lite | Low | Neon blue / gold per standing rule |
| EV charging FX | S | path anchors | UV-flow (arc family) | — | full | Low | — |
| Transitions | S | matching hand-off frames | compositor in the same context | noise atlas | full | Med | No black frame, pop or flash (§12) |

### 10.1 Material parity validation workflow (prove before standardising) [D/R]

1. **Reference frames, Blender team (read-only render of approved files, or renders supplied by the owner):**
   - render at fixed camera keys (the same progress points as the harness, §16), as linear EXR plus display PNG;
   - record the view transform (AgX/Filmic/Standard), look, exposure, gamma and world strength;
   - render one neutral grey-card and ColorChecker frame per lighting setup.
2. **Colour management check:**
   - the three.js output colour space is sRGB and textures are tagged correctly (albedo/emissive sRGB; normal, ORM and masks linear);
   - compare Blender display output with the browser frame on the ColorChecker patches (ΔE2000 per patch, target median ≤ 2, max ≤ 5);
   - Blender AgX and three.js `AgXToneMapping` are not identical (three implements the base AgX curve without Blender's looks), so the "Punchy"/"Base Contrast" choice in Blender is part of the reference;
   - any residual difference is fixed by an exposure/look adjustment recorded in the scene module, never per material.
3. **Environment lighting:** the same HDRI in both. Map Blender world strength to three.js `envMapIntensity` with the grey card, and record the mapping.
4. **Per category,** one representative asset each, judged against its reference frame. Categories: lightmapped wall, marble, car paint, glass, shadowed ground (shadow softness and contact), vegetation (alpha edges and wind), neon label (bloom radius), atmospheric transition (frame strip).
   - Pass: ΔE2000 median ≤ 3 on the frame, or written creative sign-off.
   - Studio's material inspector and time freeze make these comparisons deterministic.
5. **Only after the categories pass** is the City pipeline standardised (§11.4).

---

## 11. ARSANN City — cinematic modules [D]

### 11.1 What v11 is (read-only statistics, unchanged) [V]

| Measure | Value |
|---|---|
| File | 57.1 MB `.blend` |
| Objects | 8,064 |
| Unique meshes / shared | 4,318 / 50 |
| Mesh instances | 21,661 |
| Evaluated triangles | 273.1 M |
| Horizon olive trees | 11,232 × ≈ 19.6 k = 220.5 M |
| Horizon detail A + B | 38.3 M |
| Palms | ≈ 7.4 M |
| Traffic sedans | 38 × 93.6 k = 3.56 M |
| Residential towers | ≈ 2.8 M |
| Kingdom Centre | 258 parts, 0.05 M |
| Materials / images | 165 / 85 (mostly packed 2K) |
| Modifiers | 1,854 bevel + weighted-normal, 812 solidify |

### 11.2 Architecture: one continuous city, independently delivered cinematic modules

Modules follow the approved story, not a grid:

- City Overview
- City Descent
- Smart Parking Exterior
- Smart Parking Interior
- EV Charging
- each further approved service area
- transition corridors and intermediate shots

**Every module shares:**

- one authoritative Blender production source;
- one coordinate system (no per-module re-centring; a module carries the world transform of its contents);
- one shared material library;
- one shared asset/prototype library;
- the same daylight and environment lighting;
- exact camera continuity at module boundaries. The outgoing module's last camera key equals the incoming module's first key, and both are verified by the camera oracle.

Spatial chunking is used inside a module only when the PoC (§11.3) shows a measurable gain in visible triangles, transfer or memory.

### 11.3 Proof of concept (two shots) — **BLOCKED on owner approval** (Blender derivative needed)

**Scope:** one approved overview shot and one approved ground-level shot. A versioned web derivative (never the production file) with:

- shared vegetation prototypes;
- true GPU instancing;
- reduced-detail vegetation;
- distant impostors;
- vehicle LODs;
- material deduplication;
- baked static lighting where appropriate;
- camera-path visibility data.

**Report, per shot, original against PoC:**

- evaluated triangles;
- visible triangles;
- draw calls;
- compressed transfer;
- GPU allocation estimate;
- decode time;
- preparation time;
- frame-time distribution;
- visual difference against the original approved render.

**Instancing ≠ reduction.** Instancing reduces memory, transfer and draw calls; it does **not** reduce rendered triangles. The olive trees need *both*: instancing (1 prototype × 11,232 transforms) and geometry reduction or impostors for distance.

**Blocked because:** creating the derivative `.blend` (LOD meshes, impostor bakes, instancing conversion, material dedup, lightmap bakes) is Blender work. Pending for the Blender team:

| Requirement | Affected objects (v11) | Expected benefit | Recommended procedure (Blender team) |
|---|---|---|---|
| Vegetation prototypes + LODs + impostors | "Horizon olive" (11,232), "Horizon detail A/B" (3,744), palm parts (Fruit/Trunk/Dates/Leaves/Crown) | Removes the main share of the 228 M background triangles in view; draw calls collapse to a few instanced batches | Make one prototype collection per species with LOD0/LOD1 and an octahedral impostor bake; replace copies with collection instances; export with `EXT_mesh_gpu_instancing` |
| Vehicle LODs | 38 traffic sedans (93.6 k each) | ≈ 3.2 M triangles → < 0.3 M | Decimate/retopo LOD0 ≤ 8 k and LOD1 ≤ 1.5 k on a copy; instance by colour variant |
| Material dedup + bake | 165 materials, ≈ 10 procedural noise materials, 85 packed images | Fewer programs and texture memory; glTF-compatible | Merge near-duplicates (e.g. `.001` image copies), bake procedurals, unpack textures to files |
| Bevel bake | 1,854 bevel + weighted-normal objects | Fewer triangles off the hero path | Apply bevels only on hero objects; bake normals for the rest |
| Camera-path visibility | the two PoC shots' cameras | Exact streaming windows | Export camera keys; the website agent computes visibility from the exported GLB with a headless three.js ID-buffer pass (website side, exported files only) |

### 11.4 Runtime sharing across independently loaded GLBs [R]

Standard glTF instancing works only inside one file. The cross-file mechanism:

1. **`city-library.glb`** holds every shared prototype mesh and material once. Each node or material carries a stable ID in `extras.arsannId` (e.g. `veg/olive/lod1`, `mat/najdi-limestone`).
2. **Module GLBs** contain no copies. A placeholder node has `extras.arsannProto = "<id>"`; instance transforms go in that node's `EXT_mesh_gpu_instancing` (or a compact sidecar `<module>.instances.bin` with id + matrices). Module-specific meshes reference shared materials by `extras.arsannMat`.
3. **`PrototypeRegistry` and `MaterialRegistry`** (runtime, inside the AssetManager):
   - load the library once and resolve IDs to the shared `BufferGeometry` and `Material`;
   - build one `InstancedMesh` per prototype × module (or one per prototype across active modules when the transforms are merged);
   - **reference-count** every prototype and material, so evicting a module never disposes something another active module uses; GPU disposal happens only at refcount 0 after the eviction delay;
   - share program compilation, so a material compiles once per variant (warm-up per module checks the registry first).
4. **Versioning:** the library and the modules carry a library version. A module built against another library version is refused (logged) and its emergency poster is used, so mismatches never render wrongly.

---

## 12. Scene lifecycle, loading and fallback rules [D/R]

**Lifecycle** (unchanged): `UNLOADED → FETCHING → DECODING → GPU_PREP → WARMING → READY → ACTIVE ⇄ STANDBY → EVICTED`, plus `FAILED`.

**Normal case (supported devices, normal network):** every approved transition completes without:

- static-image flashes;
- black frames;
- missing objects;
- spinners;
- visible LOD popping;
- shader-compile freezes;
- sudden exposure changes.

Preparation is **concealed by the approved cinematic transitions** (cloud cover, dive veil, rein dissolve, garage darkness). Each transition declares a **cover window** in progress units during which the incoming module must reach READY.

**When a requested module is not ready:**

1. **Progress is never blocked, slowed or modified.** The story position the user scrolled to is authoritative.
2. **Hold the cover, not the camera.** The outgoing transition's covering element (e.g. the cloud layer at full density) extends past its nominal window and stays coherent with the current progress. Its own motion stays a function of progress and time; nothing freezes.
3. **Recovery:** when the module becomes READY, it renders **at the current progress** (camera from the current key, not from the module start), and the cover releases over a fixed short duration (≈ 400 ms). No camera reset and no jump.
4. **Reverse scrolling:** the same rules, mirrored; STANDBY modules are kept for the reverse window so going back never re-enters a cover.
5. **Rapid navigation and jumps:** intermediate modules are not prepared. The target module gets top priority, and the cover is held until it is READY.
6. **Emergency poster** (failed fetch after retries, context loss, a device below the Low tier): the module's poster for the **nearest reference frame to the current progress** cross-fades in under the cover. Progress stays live, and the live module replaces the poster at the current progress as soon as it recovers.

**Preparation stages are verified separately** (compileAsync and worker decoders do not make everything non-blocking). For each module, the harness measures:

- fetch (network);
- **decode** (GLB parse on the main thread, Draco/meshopt decode in a worker, KTX2 transcode in a worker, JPEG/PNG decode);
- **GPU upload** (`texImage2D`/`texSubImage2D`/`compressedTexImage2D`/`bufferData` time per call, now in `scripts/perf/instrument.js`);
- **shader warm-up** (`linkProgram` count while ACTIVE + blocking `getProgram*` time);
- main-thread long tasks attributed by LoAF.

Example of why: the B5 warm-up removed 11 of 14 visible-time links, but the visible frame is still 224–246 ms because of JPEG decode/upload (ARS-031).

---

## 13. Adaptive quality

**Superseded on 2026-12-10 by §30 (device-adaptive rendering plan).** The text below is kept only for the record.

Unchanged from v1.0: capability + micro-benchmark + runtime governor (2 s windows, step down if p90 > 1.15 × budget twice, step up after 10 s below 0.7 × budget, 8 s cooldown, never during a transition, DPR first).

The tier must not depend on network speed or user agent. Today it does (ARS-006): a headless "3g" estimate gives the low tier, Safari always gets high, phones always get low.

**ARS-005 data (B7)** for the High tier, from the M2 Pro with vsync off:

- **Production default (DPR 2, MSAA×4, canvas AA on):** arcs shot 15.5 / 33.9 ms median / p95.
- **Canvas AA off + DPR cap 1.5 + MSAA×2:** 2.9 / 7.9 ms, with about 70% less renderbuffer memory (383 → 116 MB).

Decision pending your visual review (§21.2 B7).

## 14. Deployment and infrastructure

Unchanged findings: GitHub Pages `max-age=600`, no immutable caching, gzip only, a soft bandwidth limit, KSA latency not measured, 100 MB export including tools and reference PNGs (ARS-018).

New: deployed-SHA verification (§2). **No hosting migration without approval.**

## 15. Performance budgets — **provisional** [D]

Proposed in v1.0; **provisional until validated against approved reference frames and real devices.** They never justify lowering approved visual quality.

| Metric | Desktop High | Mobile Balanced | v1.0 prod | v1.1 stabilization (this machine) |
|---|---|---|---|---|
| Frames > 50 ms per full pass | 0 | ≤ 2 | 3 (worst 2,029) / emu-phone 5 (2,664) | desk 1 (worst 275) / emu-phone 5 (worst 387), §21.4 |
| Boundary frame (S1→S2) | ≤ 50 ms | ≤ 100 ms | 2,029 ms cold, 311 ms warm | 246 ms (ARS-031 open) |
| Programs linked while ACTIVE | 0 | 0 | 14–18 | 3 |
| Main-thread task at desert mount | ≤ 50 ms | ≤ 100 ms | 649 ms / 2,733 ms (4× CPU) | 84 ms / 147 ms |
| Story position after rotation | \|Δp\| ≤ 0.005 | ≤ 0.005 | 0.23–0.70 | 0.0001 |
| Slow-link Earth texture bytes (phone) | — | ≤ 300 KB | 1,463 KB | 265 KB |
| WebGL contexts | 1 | 1 | 2 (+probe) | 2 (+probe), slice F |

The other v1.0 rows (draw calls, triangles, GPU memory, transfer, heap, CLS) are unchanged.

## 16. Testing methodology

- **Harness:** `scripts/perf/` contains:
  - `run.mjs`: full scenarios, cold/warm via `--user-data-dir`, NetInfo and network emulation;
  - `checks.mjs`: targeted checks (fonts, rotate, hero, preload, actors, surface, shots, step);
  - `render-variants.mjs`, `compare.mjs` (pixel diff with noise floor), `record.mjs` (video), `summarize.mjs`;
  - `serve.mjs`: a GitHub-Pages-like server;
  - `build.sh`: a CI-identical export.
- **Rules:**
  - before and after on the same machine, profile and URL;
  - cold and warm runs reported separately;
  - p50/p95/p99 plus the worst frame;
  - the macOS Metal shader cache is system-wide and cannot be reset here, so the cache-independent metric "programs linked while ACTIVE" is the gate, and stall milliseconds are informative.
- **Visual regression:**
  - 10 progress points × desktop EN/AR + phone EN;
  - the same-build noise floor is tiny (mean ≤ 0.35/255);
  - pass = mean ≤ 0.5 and pixels with a difference > 24 ≤ 0.05%, **except** shots with time-driven shaders (clouds/arcs), which need Studio's time freeze (ARS-033); until then those are reviewed by eye with the diff image.
- **Real devices:** `docs/qa/REAL_DEVICE_QA_CHECKLIST.md` (A: recent iPhone, B: small iPhone, C: mid Android, D: iPad). No iOS Simulator runtime is installed on this Mac (ARS-034). Installing one (about 8 GB through Xcode) would add WebKit/iOS Safari automation, including the dynamic toolbar; that is your decision.

## 17. Revised dependency graph and implementation slices [D/R]

Each slice is independently verifiable and has its own gate.

```mermaid
flowchart TD
  A[A Repo consolidation ✓] --> H[H Harness + baseline ✓]
  H --> B1[B1 Fonts ARS-017 ✓] & B2[B2 Progress model ARS-009 ✓] & B3[B3 Hero sync ARS-010 ✓] & B4[B4 Preloads ARS-016 ✓]
  H --> B5[B5 Per-renderer shader warm-up ARS-002 ✓ partial] & B6[B6 Offline horse samples ARS-003 ✓] & B7[B7 Render flags ARS-005 ✓ decision pending]
  H --> C1[C1 Fixed stage ARS-008 ✓ device gate open]
  C1 --> C2[C2 lvh/svh + safe areas ARS-007 ✓ device gate open]
  B2 --> C3[C3 One smoothing stage ARS-011 ✓]
  B5 --> E1[E1 Desert prep: KTX2 ground, budgeted uploads, depth-program warm-up, sliced mount ARS-031/035 ✓]
  B6 --> E2[E2 Remaining runtime-derived data from exported assets: dunes, rein, smoothing, leather maps]
  H --> S0[S0 Studio v0: scrub, time freeze, metrics ✓]
  S0 --> VR[VR Deterministic golden frames ✓]
  C3 --> D[D Application scheduler + render-on-demand, no renderer merge ✓]
  DEV[Real-device baseline - owner, LAN preview ready] --> F
  D --> F[F Unified renderer, scene by scene, flags + rollback]
  E1 --> F
  VR --> F
  F --> G[G Lifecycle, streaming, transition covers]
  G --> Q[Q Adaptive quality governor]
  BT[Blender team derivatives - owner approval] --> CITY[City PoC two shots]
  G --> CITY
  M[Material parity workflow §10.1] --> CITY
  VR --> M
```

**Circular dependencies resolved:**

- **"Shader warm-up needs asset-prep infrastructure":** a minimal **per-renderer** warm-up (B5 ✓, E1) works today without the lifecycle framework. G generalises it later.
- **"Unified frame ownership depends on renderer integration":** split into **D** (application scheduler and render-on-demand, which works with two renderers) and **F** (renderer unification, after D).
- **"Offline horse prep removes freezes":** B6 ✓ removed the ray casts using exported assets only. The other runtime-generated data becomes E2, still from exported assets. Anything needing Blender goes to the Blender team.
- **"Renderer migration must preserve visuals":** gated on VR (golden frames with time freeze) and a rollback flag per scene.

**Minimum enabling asset work (E1/E2) vs the full future pipeline (§9.1):** E1/E2 operate on files already in `public/` (KTX2 encoding with `ktx2-encoder`/`gltf-transform`, derived JSON/GLB from exported GLBs, decoding through `createImageBitmap` off the main thread). The full pipeline (derivatives, LODs, bakes) needs the Blender team and owner approval.

| Slice | Gate (all measured) |
|---|---|
| D | Same-frame progress consumed by every renderer (harness assertion); idle frames do not render when nothing changes; no regression in §21.4 numbers |
| E1 | First visible desert frame ≤ 50 ms desktop / ≤ 100 ms at 4× CPU; transfer ≤ v1.1; pixel diff within noise at heritage shots |
| E2 | Desert mount task ≤ 50 ms desktop; derived data deterministic; live-fallback check = 0 differences |
| S0 | Not in the production bundle (bundle grep); no second renderer; frame time with Studio closed equals without Studio (±2%) |
| VR | Golden frames reproducible to the noise floor with time frozen, including clouds/arcs |
| F (per scene) | Pixel diff within the VR threshold against the legacy path; contexts −1; GPU estimate not higher; rollback flag works |
| G | No black, flash or pop in forward, reverse, rapid and jump runs; cover-hold behaviour per §12 verified with throttled networks |
| Q | Each reference device within its tier budget; ≤ 1 tier change per minute |

## 18. Issue register (status v1.2)

Full v1.0 detail (root cause, evidence, risks) is kept in git history (`6844da5`). v1.2 changes are marked **v1.2**. Commits are on `engine/2026-11-29`.

| ID | Sev | Title | Status | Commit(s) | Verification |
|---|---|---|---|---|---|
| ARS-001 | Critical | Three diverging copies | **Resolved on branch, pending approval to merge/archive** | `465e3d7`…`5c0fd29` | Inventory; clean build = production |
| ARS-002 | Critical | Shader compile stalls at scene entry | **v1.2: resolved for the desert and the Earth.** Programs linked while the desert is visible 3 → **0**; blocking stall while visible **0 ms**; the Earth compiles its real (HDR-target) variants up front, so the cloud cover no longer links at P≈0.28 (see ARS-035) | `e4e11c1`, `c539e97` | `checks prep`, §24.4 |
| ARS-003 | Critical | Synchronous actor preparation | **Ray casts fixed** (649 → 84 ms; 4× CPU 2,733 → 147 ms). Remaining runtime generation → E2 | `1b16c4c` | `checks actors`, `checks surface` (1,420/1,420, Δ 0), heritage shots pixel-identical |
| ARS-004 | High | Two WebGL contexts | Open → F | — | — |
| ARS-005 | High | High-tier render-target cost | **Flags in place,** defaults unchanged, data in §21.2 | `5109b5f` | `render-variants.mjs` |
| ARS-006 | High | Tier depends on network/UA | Open → Q | — | — |
| ARS-007 | High | 100svh stage gap | **Implemented; real-device gate open** | `5432fa3`, `26cad0e` | Layout sweep; device checklist §2 |
| ARS-008 | High | Pin toggling / pre-scroll | **Implemented; real-device gate open** | `5432fa3` | Device checklist §2.2 |
| ARS-009 | High | Rotation/resize jumps | **Fixed** (\|Δp\| ≤ 0.0001) | `4d9c70a` + `f80effd` | `checks rotate` |
| ARS-010 | Medium | Hero hidden by loader | **Fixed** | `2e21953` | `checks hero` |
| ARS-011 | Medium | Double smoothing | **Fixed** (t50 −35%, t95 −18% vs legacy, same build) | `77f06d4` + `f80effd` | `checks step` |
| ARS-012 | Medium | Multiple app loops / render-always | **v1.2: resolved (slice D).** One application scheduler (input → progress → scene → render → post); render on demand; application rAF callbacks per frame 3.07–4.07 → 2.0–2.07; idle heritage 1 desert render per 181 frames; 0 duplicate renders; `?scheduler=legacy` rollback | `e6458bc`, `e0d16af` | `ownership.mjs`, `resume.mjs`, §24.1 |
| ARS-013 | Medium | Low phone DPR | Open → Q | — | — |
| ARS-014 | Medium | Uncompressed desert/actor textures | **v1.2: ground done** (KTX2, 9.6 → 5.7 MB, ≈ 92 → 42 MB GPU). Actor textures inside `horse.glb`/`man.glb` are still JPEG/PNG, but they are uploaded in idle slots before the desert is visible (no visible stall). Their KTX2 conversion (a website-side derivative of the exported GLBs) → E2 | `c539e97` | golden §24.5 |
| ARS-015 | Medium | Over-tessellated rein | Open → E2 (runtime) / Blender team (model) | — | — |
| ARS-016 | Medium | Slow-link duplicate preload | **Fixed** (1,463 → 265 KB) | `71d1ac2` | `checks preload` |
| ARS-017 | Low | Font preload 404 | **Fixed** | `d9dff39` | `checks fonts` |
| ARS-018 | Low | Tools and dead assets shipped | Open | — | — |
| ARS-019 | Medium | Weak caching | Open (hosting decision) | — | — |
| ARS-020 | Medium | No context-loss recovery | Open → F | — | — |
| ARS-021 | Low | Loader waits for Lottie loop | Open (approval) | — | — |
| ARS-024 | High | City not web-exportable as is | **Blocked:** derivative needs owner approval (§11.3) | — | — |
| ARS-025 | Medium | Characters not cinema-ready | Blender team (pending) | — | — |
| ARS-027…030 | Low | Low-tier textures kept; obsolete code; lint/tsconfig; label layout reads | Open | — | — |
| **ARS-031** | **High** | **First visible desert frame: 2K JPEG decode + upload on the main thread** (`texSubImage2D` 59–87 ms desktop, 169–241 ms at 4× CPU; worst visible frame 224–246 / 591–647 ms) | **v1.2: resolved.** Results are in §24.4. Every texture is uploaded before visibility, and no desert preparation task is ≥ 50 ms on desktop while the Earth is on screen | `c539e97` | `checks prep`, `bench-report` |
| **ARS-032** | Low | Local builds can differ from CI (Tailwind scans untracked files) | Mitigated (`docs/` excluded); CI is the reference build | `465e3d7` | clean-build comparison |
| **ARS-033** | Medium | Time-driven shaders prevent deterministic screenshots | **v1.2: resolved.** One freezable ambient clock; golden frames 28/28 bit-identical across runs, clouds and arcs included | `e6458bc`, `418af24` | `golden.mjs` |
| **ARS-034** | Medium | No WebKit/iOS automation on this Mac (no Simulator runtime, no Playwright WebKit) | New; owner decision | — | — |
| **ARS-035** | Low | Remaining 3 programs link on the first visible desert frame (not covered by `compileAsync`: depth/shadow variants) | **v1.2: resolved.** The shadow-depth variants are compiled through proxies with the shadow pass's state (no fog, a render target bound). The Earth compiles with its HDR target bound. Links while visible: **0** | `c539e97` | `linkLog` with shader names |
| **ARS-036** | Low | **v1.2 new.** The PMREM character environment was one main-thread task of 35–59 ms on desktop while the Earth renders: three programs linked synchronously at first use | **Mitigated:** async program warm-up, now about 22 ms desktop / 6 ms phone. Remaining: ANGLE/Metal finishes links on first use. Option: precompute the environment offline from the same gradient (a website derivative) | `4513588` | `checks prep` (`env-pmrem`) |
| **ARS-037** | Low | **v1.2 new.** One 58–66 ms task while the heritage scene is visible, at 4× CPU only (desktop 1×: none). It is not shader or upload work (0 links, 0 stall) | Open → profile in Studio (E2) | — | `checks prep` visible.longTasks |
| **ARS-038** | Low | **v1.2 new.** Hidden-tab suspension cannot be verified in automated Chrome: DevTools keeps the page visible, with tab switching or a minimised window. The resume path is verified separately (`resume.mjs`) | Open → device checklist 6.2 | — | — |
| **ARS-040** | Medium | **v1.2 new.** Desktop reverse pass: one 137–256 ms frame when the Earth resumes at P≈0.336 after the dive paused it. It occurs in BEFORE and FINAL alike (ranges overlap across two suites). The frame has 6–42 ms of script, no link and no upload, so the work is GPU/compositor (first high-tier Earth frame after the pause). Not on the phone | Open → Studio GPU trace; options: keep a cheap Earth frame warm during the dive, §25 MSAA/AA | — | `bench-report` revMax |
| **ARS-041** | Low | **v1.2 new.** Phone-cold profile (4× CPU): the loader releases about 100 ms later (4.41 → 4.51 s) in both suites. Earth-ready is unchanged, the loader code is unchanged, and desktop and phone-warm are unchanged | Open → bisect D/S0/E1 commits on the phone-cold profile | — | `bench-report` loaderGone |
| **ARS-039** | Low | **v1.2 new.** The build machine's data volume is 98% full (≈ 10 GB free). Builds and benchmarks failing for disk space would be environment noise | Owner/IT | — | `df -h` |

## 19. Risks and mitigation (additions in v1.1)

| Risk | Mitigation |
|---|---|
| Device behaviour differs from emulation for the fixed stage and toolbars | Device checklist before Phase F; `?smooth=legacy` and git revert per commit as rollback |
| Restore logic depends on ScrollTrigger internals (`st.progress` not maintained without pin) | Controller keeps its own progress from `onUpdate`; covered by `checks rotate` |
| Derived data drifts from assets | Fingerprint check (vertex/index count) plus per-query input match, with live fallback; `?surfacecheck=1` audit |
| Blender policy blocks City and character work | Pending-work table (§11.3); website-side slices continue on exported assets |

## 20. ARSANN Studio — development engine inspector (mandatory) [D]

**Status v1.2:** v0 delivered (slice S0). Delivered scope, usage, exclusion check and overhead are in §24.3. The items below that are not in v0 are listed there; they need the unified scene director (F/G).

**Delivery:**

- dev-only: `npm run dev:studio` (`NEXT_PUBLIC_STUDIO=1`), or a local build with the flag;
- loaded by a dynamic import behind a build-time constant, so the production bundle contains none of it (CI check: grep the exported JS for a Studio marker string);
- attaches to the **same renderer and scheduler** (never a second renderer);
- instrumentation hooks (WebGL wrappers, LoAF observers) are installed only while Studio is open;
- acceptance: frame time with Studio closed is within ±2% of production.

**Scene controls:**

- scene selection and isolation (other modules suspended);
- story-progress and scene-local progress scrubbing;
- pause/resume, and **time freeze with a settable time value** (deterministic screenshots, ARS-033);
- transition preview (loop a cover window);
- camera position, rotation, focal length, framing guides (thirds, safe areas, Figma frame overlay);
- camera keyframe list;
- jump to approved reference frames (the `docs/audit` progress points).

**Rendering controls:**

- tier override, DPR, exposure, tone mapping (AgX/ACES/Neutral/none), environment intensity;
- light and shadow settings, material inspector (all uniforms and maps of the picked object), shader toggles per module, post-processing;
- wireframe, LOD colouring, bounding boxes, visibility/culling debug.

**Performance monitoring:**

- FPS and frame times with rolling p50/p95/p99 and the worst frame;
- draw calls, visible triangles, WebGL context count, program count, shader-preparation stalls (link log while ACTIVE);
- estimated GPU memory (allocation-level, as the harness), JS heap where available;
- active and resident assets with their lifecycle state, fetch/decode/upload/warm timings per asset, context-loss events.

**Configuration:**

- reset to approved defaults; save/load dev presets (per device class: `config/studio/presets/desktop.json`, `mobile.json`);
- "export approved settings" writes a JSON diff for review in a commit;
- **nothing is ever persisted to production automatically.** Production reads only committed config.

## 21. Milestone results (v1.1)

### 21.1 Milestone A — consolidation (details: `docs/consolidation/2026-11-29/INVENTORY.md`)

| Check | Result |
|---|---|
| Copies inventoried | 3 copies, 3 branches + remote refs, 1 tag, 0 stashes |
| Backups | 2 verified git bundles, patches, 456 untracked files tarred, a restore test (clone + WIP patch re-applies) |
| Untracked files blocking the branch switch | 213, all byte-identical to production; quarantined, then restored identical (213/213) |
| Unique content preserved | `scripts/loader_qa.mjs`; 1K mobile ground textures (`asset-staging/`); website-merge WIP (imported as B5) |
| Superseded content | `arsann-website` edits (older drafts of production code), kept in the patch |
| Reproduction | Clean build = production (14/14 JS, CSS, HTML except build ID) |
| Rules | `CLAUDE.md`, `AGENTS.md` (repo) + `~/ARSANN/CLAUDE.md`: canonical directory, no main/deploy without approval, Blender policy |
| Deploy SHA | Meta tag + `version.json` + `npm run verify:deploy` → MATCH `34e56c4` |

### 21.2 Milestone B — targeted before/after (local GitHub-Pages-like server, same machine; per-fix builds from each commit)

| Fix | Measure | Before | After |
|---|---|---|---|
| B1 ARS-017 | Font 404s / unused-preload warnings per page (EN, AR) | 2 / 2 | **0 / 0** |
| B2 ARS-009 (+ fix `f80effd`) | Phone rotation \|Δp\| at 20/50/80%; desktop resize across 820 px | 0.23 / 0.50 / 0.48 (→100% clamp); 0.3 → **0** | **0.0000 / 0.0001 / 0.0000; 0.0001** |
| B3 ARS-010 | Hero words animating while the loader covers them; entrance visible after release | 28–30 samples; **no** | **0; yes** (starts with the fade) |
| B4 ARS-016 | Phone slow link: Earth texture/transcoder bytes; fast link | 1,463 KB (1,198 unused); 1,227 KB | **265 KB**; 1,227 KB (unchanged, no duplicates) |
| B5 ARS-002 (WIP import) | Programs linked while the desert is visible; blocking stall ms; worst visible frame (desktop / 4× CPU) | 14; 68–94; 311 / 775 ms | **3; 12–26; 249 / 670 ms** |
| B6 ARS-003 | Longest main-thread task at desert mount (desktop / phone / 4× CPU) | 649 / 647 / 2,733 ms | **84 / 54 / 147 ms** |
| B6 | Browser check (`?surfacecheck=1`) | — | 1,420 samples, 0 fallbacks, **max Δ 0**; heritage shots P050–P072 pixel-identical to B0 |
| B7 ARS-005 | High-tier Earth, vsync off, arcs shot median/p95; renderbuffer estimate | default 15.5/33.9 ms, 383 MB | aa=0: 16.7/29.9; aa=0+DPR1.5: 7.5/10.5, 215 MB; aa=0+MSAA2: 9.3/13.0, 206 MB; **aa=0+DPR1.5+MSAA2: 2.9/7.9, 116 MB** |

**B7 visual cost against the default** (mean abs difference / % pixels > 24):

- canvas AA off: 0.11–0.61 / ≤ 0.56%;
- DPR 1.5: up to 1.15 / 1.7% (softer edges);
- cloud shots cannot be compared until time is frozen (ARS-033).

**Defaults are unchanged.** Recommendation for your review: canvas AA off (no visual cost found on Earth-only shots), and DPR cap 1.75 or 1.5 on High after a Studio side-by-side.

### 21.3 Milestone C — scroll and viewport

| Check | Before (B0 = production code) | After (`f80effd`) |
|---|---|---|
| Stage | pinned, `position` switched at scroll start, `100svh` | fixed from first paint, `100lvh`; UI in `100svh` + safe areas |
| Rotation / resize story position | see B2 | \|Δp\| ≤ 0.0001 |
| Wheel step response (3 notches; t10 / t50 / t95 / t99 ms) | legacy on the same build: 97–117 / 296–300 / 784–797 / 1,101–1,113 | **34–44 / 192–193 / 645–646 / 976–977** |
| Layout (5 viewports, EN/AR) | — | identical copy positions, no overflow or overlap |
| Visual regression vs B0 (desktop EN/AR, phone EN; 10 points) | — | 0–0.05 mean on Earth and car shots; heritage P050 0.3–0.56 (sub-pixel camera offset from rounding of the jump target, same composition); cloud shots differ only along drifting cloud edges (time-driven) |
| Real-device gates (toolbar gap, pre-scroll, iOS restore, Safari compile) | — | **OPEN** (checklist) |

### 21.4 Full scenario runs, cold vs warm (B0 vs final `f80effd`)

Profiles: desk 2× with fast NetInfo (gives the **high** tier); phone emulation (4G, 4× CPU, low tier). Local server. Cold = fresh browser profile; warm = same profile again.

| run | loaderGone | earthReady | netKbToEarth | tier | fwdP95 | fwdP99 | fwdMax | fwdOver50 | fwdLongTasks | revMax | linksFwd | stallMsFwd | uploadWorstFwd | rapidMax | jumpMax | gpuMB | heapGrowthMB | commitsFwd | errors |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| B0_desk2x_cold | 2888 | 1174 | 2590 | high | 18.9 | 21.7 | 322 | 1 | 306 | 162 | 15 | 97 | 66 | 100 | 21 | 635 | 0 | 4 | 1 |
| C4_desk2x_cold | 2869 | 1139 | 2591 | high | 19 | 19.9 | 275 | 1 | 261 | 148 | 4 | 27 | 106 | 53 | 25 | 635 | 0.1 | 4 | 0 |
| B0_desk2x_warm | 2738 | 782 | 0 | high | 18.7 | 20.9 | 295 | 1 | 280 | 148 | 15 | 75 | 70 | 44 | 22 | 635 | 0.2 | 4 | 1 |
| C4_desk2x_warm | 2742 | 781 | 0 | high | 18.3 | 19.7 | 263 | 1 | 248 | 196 | 4 | 21 | 93 | 69 | 26 | 635 | 0.1 | 4 | 0 |
| B0_phone_cold | 4532 | 2677 | 2557 | low | 19.4 | 43.8 | 2855 | 3 | 2824/490/247 | 36 | 15 | 85 | 241 | 29 | 26 | 117 | 0.1 | 3 | 1 |
| C4_phone_cold | 4384 | 2673 | 2558 | low | 18.1 | 33.4 | 387 | 5 | 131/59/374/248 | 22 | 15 | 13 | 244 | 35 | 25 | 117 | 0.1 | 3 | 0 |
| B0_phone_warm | 3057 | 1184 | 0 | low | 18 | 19.1 | 710 | 1 | 697 | 28 | 15 | 68 | 234 | 33 | 24 | 117 | 0.1 | 3 | 1 |
| C4_phone_warm | 2991 | 1119 | 0 | low | 17.9 | 18.5 | 625 | 1 | 612 | 22 | 4 | 12 | 240 | 34 | 27 | 117 | 0.1 | 3 | 0 |

Columns:

- `loaderGone` / `earthReady`: ms after navigation.
- `netKbToEarth`: network bytes before Earth ready (0 = everything from HTTP cache).
- `fwd*`: frame times over the full forward pass (ms).
- `linksFwd`: programs linked during the forward pass, **including asynchronous `compileAsync` links**.
- `stallMsFwd`: the **blocking** part of shader preparation.
- `uploadWorstFwd`: the worst single texture upload call.
- `gpuMB`: allocation estimate.

Reading:

- **Phone, cold (4× CPU):** worst frame **2,855 → 387 ms**, p99 43.8 → 33.4 ms, longest task 2,824 → 374 ms. Blocking shader time 85 → 13 ms.
- **Phone, warm:** worst frame 710 → 625 ms.
- **Desktop high tier:** worst frame 322 → 275 ms (cold) and 295 → 263 ms (warm); p99 21.7 → 19.9 ms; blocking shader time 97 → 27 ms.
- The remaining worst frames sit at the Earth→Dive boundary (P≈0.33) and late in the heritage scene (P≈0.64). Both are texture decode/upload frames (`uploadWorstFwd` 93–244 ms), i.e. **ARS-031, slice E1**.
- Phone frames over 50 ms went 3 → 5: the single 2.8 s freeze is gone and the remaining cost is several shorter upload frames.
- Load times, transfer, GPU memory and heap are unchanged (no regression). Console errors 1 → 0 (font 404s gone).
- The desktop "cold" B0 run no longer shows the 2 s first-visit stall of v1.0, because the macOS Metal shader cache is warm from earlier runs on this machine (§16). The cache-independent metric is the blocking shader time.

Raw data: `docs/audit/2026-11-29-milestones/full/`.

## 22. Real-device tests still required

Complete `docs/qa/REAL_DEVICE_QA_CHECKLIST.md` on A (recent iPhone/Safari), B (small iPhone), C (mid Android/Chrome) and D (iPad).

**v1.2, LAN preview without deployment:** run `scripts/preview-lan.sh` on the Mac. It makes a production build (Studio excluded), serves it under `/arsann-website` and prints the English and Arabic URLs plus `version.json` for the phone. Steps and caveats are in the checklist, section "Local network preview".

The gates closed only by those results:

- ARS-007 (no strip when toolbars collapse/expand);
- ARS-008 (no ordinary scroll before the Earth; no rubber band);
- the first interactive frame after the loader on iOS (scroll-during-loader, M5);
- Safari scroll restoration (M4);
- Safari shader-compile and decode timings at the Earth→Dive seam;
- thermal behaviour over 5 full cycles;
- context-loss resistance on the oldest supported iPhone;
- EN/AR layout under real fonts and notches.
- **v1.2 additions:**
  - **Hidden-tab suspension and resume** (checklist 6.2). Automated Chrome keeps a page "visible" while DevTools is attached, even with tab switching or a minimised window (verified), so only a device confirms that nothing renders in the background. The resume path itself is verified: `scripts/perf/resume.mjs` advances the ambient clock by 0.058–0.065 s after a 3 s gap, with no progress change.
  - **KTX2 transcoding on iOS Safari and Android Chrome** (ASTC/ETC2 targets): first desert frame and ground appearance at the dive landing.

## 23. GO / NO-GO

- **Integrating the remaining high-complexity Blender scenes (City, Services): NO-GO** (unchanged). They also wait for the Blender team's derivatives, which need owner approval.
- **Unified-renderer migration (slice F): NO-GO (v1.2).** Status of the four conditions set in v1.1:
  1. **D passes: met** (§24.1, §24.4).
  2. **E1 first visible desert frame ≤ 50 / ≤ 100 ms: met** (20.6 / 36.1 ms).
  3. **Studio v0 + VR deterministic golden frames: met** (§24.3, §24.5).
  4. **First real-device baseline: not met.** No physical iPhone or Android results exist yet. ARS-007 and ARS-008 are open, and Safari/iOS behaviour is unmeasured (ARS-034). The LAN preview (`scripts/preview-lan.sh`) makes this a short task for the owner.
- **The decision becomes a conditional GO for F step 1 when:**
  - checklist sections 1–3 have been run on at least one iPhone (Safari) and one Android (Chrome), on this branch's build;
  - those runs show no release-blocking regression;
  - you approve.

  **F step 1** = the desert module moves into the shared renderer behind `?engine=legacy`, with golden-frame parity and contexts −1.
- **Recommended before or alongside F (owner decision):**
  - review ARS-040 with a GPU trace;
  - decide the §25 desktop AA/MSAA recommendations, which also lower the cost of ARS-040's resume frame;
  - E2: actor-texture KTX2 and remaining runtime-generated data, from exported assets only.
- **Unchanged:** no production deployment, no push or merge to `main`, no Blender work, no City/Services integration.

## 24. Engine slices D, E1, S0 — results (v1.2)

Branch `engine/2026-11-29` (from `828ea37`). Local only, not pushed.

| Commit | Slice | Content |
|---|---|---|
| `e6458bc` | D | Authoritative application frame scheduler, render on demand, freezable ambient clock, `?scheduler=legacy` |
| `e0d16af` | D | Frame-ownership check (`scripts/perf/ownership.mjs`); sampler re-entrance fix |
| `418af24` | S0 | ARSANN Studio v0 (development-only inspector), scene registry, reference frames, golden-frame script |
| `c539e97` | E1 | Desert preparation without freezes: KTX2 ground, budgeted uploads, depth-program warm-up, Earth HDR-target compile, sliced mount |
| `1bfd77b` | test / QA | Serial before/after report, Studio overhead check, LAN device preview |
| `9954a84` | test | Quality comparison sheets, desert render variants, resume check |
| (this document) | docs | Master plan v1.2 and evidence `docs/audit/2026-11-29-engine/` |

### 24.1 Frame execution architecture (slice D, ARS-012) [V/C]

One application scheduler owns every application frame: `src/lib/engine/scheduler.ts`, exposed read-only as `window.__engine`. It adds exactly one callback to `gsap.ticker`, which is GSAP's single `requestAnimationFrame` loop. ScrollTrigger's own updates also ride on that ticker.

Every frame runs these phases in a fixed order. Within a phase, tasks run by `order`.

| Phase | Tasks (order) | What happens |
|---|---|---|
| `input` | `lenis` (0) | Lenis advances the scroll position from wheel, touch or keyboard input |
| `progress` | `progress` (0) | The story-progress damper smooths and publishes the normalized progress. DOM timelines and overlays update synchronously from that publication |
| `scene` | (reserved) | Scene and camera state. Today each renderer updates its scene and camera inside its own render task, immediately before drawing, from this frame's published progress |
| `render` | `earth` (10), `desert` (20), `car` (30) | Each renderer draws **at most once**, and only when it has something new to show |
| `post` | `labels` (10), Studio (dev only) | Work that needs this frame's camera result: projecting HTML city labels from the Earth camera, diagnostics |

**One clock:**

- `FrameInfo { frame, time, dt, ambient, wall }`.
- `dt` is clamped to 50 ms, so the first frame after a hidden tab or a long task does not jump.
- `ambient` is the single animation time for cloud drift, arc pulses and the dive clouds.
- `scheduler.freeze(t)` stops the ambient clock at an exact value. This is what makes golden frames reproducible, clouds and arcs included (ARS-033).
- Nothing accumulates drift: cloud rotation is now `ambient × rate` (previously `+= dt × rate`).

**Render on demand:**

| Renderer | Draws |
|---|---|
| Earth (R3F, `frameloop="never"` + `advance`) | Every frame while visible, because its ambient animation is always on screen. Skipped while paused (once the dive covers the Earth, dive progress > 0.06) |
| Desert / dive / heritage (three.js) | Only when its input signature changes: dive, heritage, viewport, readiness, Studio overrides, and the ambient time while the dive clouds and arcs are on screen (dive < 0.69). A texture arrival, actor readiness or resize sets a dirty flag. Suspended outside its range (dive ≤ 0, or car ≥ 0.08) |
| Car (2D canvas sequence) | Only when the frame index changes (dirty flag) |
| Labels (DOM) | After the Earth's render, in the same frame |

**Visibility:**

- Hidden tabs get no `requestAnimationFrame`, so no task runs and nothing renders.
- On return, `dt` is clamped, the ambient clock continues where it stopped, and the scheduler counts `hidden` and `resumes`.

**Rollback and comparison:** `?scheduler=legacy` restores the previous independent loops for comparison:

- the Earth on R3F's own loop;
- the desert's own `requestAnimationFrame`, rendering every frame;
- the car on its own `requestAnimationFrame`;
- Lenis, the damper and labels on separate ticker callbacks.

Each slice-D commit is reversible on its own.

**Verified (headless Chrome, desktop 2×, same build, `scripts/perf/ownership.mjs`):**

| Measure | Legacy | Scheduler |
|---|---|---|
| Application rAF callbacks per frame | 3.07–4.07 | **2.0–2.07** (gsap ticker + ScrollTrigger's internal Chrome workaround, which is not application-owned, §0.3) |
| Desert renders while idle on a heritage shot | every frame | **1 in 181 frames** |
| Duplicate renders (same renderer twice in one frame) | n/a | **0** |
| Earth while idle | every frame | every frame (ambient animation kept) |
| Progress consumed | per-loop reads | one publication per frame, read by every renderer in that frame |

### 24.2 Slice E1 — desert preparation without freezes (ARS-031, ARS-035, ARS-014 for the ground) [V]

The desert (dive, heritage) is prepared while the Earth is on screen, starting at P≈0.2. Each preparation stage is measured on its own with `performance.measure('arsann:desert:<stage>')`. ARSANN Studio and the `prep` check read those measures.

The stages are:

- **Fetch / decode / parse:** GLB fetch and parse (`glb-load(async)`) and ground-texture loading (`tex-load:*`). Both run off the main thread: network, `GLTFLoader`, and KTX2 transcoding in a worker.
- **Main-thread construction:**
  - renderer;
  - atmosphere;
  - PMREM environment (`env-pmrem`);
  - dune terrain (`dunes-slice`, `dunes(sliced,wall)`);
  - actor finishing, one mesh per task (`actors-finish:horse|man`);
  - eyes;
  - leather canvas;
  - halter;
  - rein and rein tail.
- **Programs:** `compile-async` and `compile-shadow-depth-async`.
- **GPU uploads:** `upload-idle`, one idle slot per texture.
- **First visible frames:** `draw#1…#6`.

**What changed, and why each is safe:**

1. **Ground textures → KTX2.** The 2K JPEGs were decoded and uploaded on the main thread at the first visible frame. They are now Basis Universal KTX2 derivatives of the same exported JPEGs (`scripts/encode-desert-ktx2.mjs`; no Blender), transcoded in a worker to the GPU's native format (ASTC/BC7/ETC2; RGBA fallback).
   - **Encoding per map:**
     - Color: UASTC + RDO, sRGB transfer, perceptual.
     - NormalGL: UASTC + RDO in normal-map mode, linear.
     - Roughness: ETC1S, linear.
   - **Pre-processing:** mipmaps pre-generated; Y flipped at encode time, because WebGL flips the JPEGs on upload but cannot flip compressed data.
   - **Evaluated alternatives** (golden frames vs JPEG, desktop and phone, heritage and landing shots):

     | Set | Transfer | MAD vs JPEG | % px > 24 | p99.9 |
     |---|---|---|---|---|
     | UASTC (all maps) | 13.2 MB | ≤ 0.26 | 0 | ≤ 2 |
     | **RDO set (default)** | **5.7 MB** | **≤ 0.51** | **0** | **≤ 3** |
     | ETC1S colour | 4.4 MB | ≤ 0.54 | 0 | ≤ 3 |

     The ×32-amplified difference shows only fine noise in the sand. Horse, man, rope and sky are unchanged.
   - **Default:** the RDO set, the best size-to-fidelity ratio, with an ETC1S roughness map whose error is invisible.
   - **Not shipped:** the comparison files (regenerate with `VARIANTS=…`).
   - **Fallbacks:** `?deserttex=jpg` selects the originals, and a KTX2 load error falls back to the JPEG per texture.
   - **Program cache keys stay identical:** placeholder textures are assigned first, so the swap never recompiles.
2. **Budgeted uploads.** After compilation every scene texture is uploaded with `initTexture`, each in its own `requestIdleCallback` slot, before the desert can become visible. A texture that arrives later is uploaded the same way.
3. **Shader programs, ARS-035.** `compileAsync(scene)` never builds the shadow-pass depth programs, so they used to link on the first visible frame.
   - **Shadow-depth proxies:** compiled through proxies with exactly the properties three's shadow map uses (custom depth material or `MeshDepthMaterial`, side through `shadowSide`, map/alphaMap/alphaTest). A render target is bound and fog is off, as in the shadow pass; otherwise the program key differs.
   - **Earth:** compiles with its half-float HDR target bound. It previously compiled the screen variant, so the cloud-cover program linked while visible at P≈0.28.
4. **Mount work split.** This is what removed the freezes on the Earth: the work runs while the Earth is visible, and the user must not feel it. Every step produces output bit-identical to the previous code; all 28 golden frames are pixel-identical to S0.
   - **Desert setup:** the renderer, atmosphere and scene shell are built in their own task, outside React's commit (which also mounts the Scene 03 copy).
   - **PMREM environment:** in its own task. Its three programs are first linked asynchronously: a dry run with drawing disabled collects the exact materials, then `compileAsync` links them. This cuts the step from 35–59 to about 22 ms on desktop (ANGLE/Metal still finishes part of each link on first use).
   - **One shared KTX2 loader** for the Earth and the desert (`src/lib/engine/ktx2.ts`). A second loader meant a second transcoder download and worker pool (three's warning, found by the first benchmark suite).
   - **Dune terrain:** resumable steps of ≤ 6 ms, with a synchronous flush if a frame needs the ground first. Bit-identical positions, UVs, index type and normals: the normals repeat three's `computeVertexNormals` arithmetic in the same order.
   - **Actor finishing:** one mesh per task. `finishOrganicGeometry` was rewritten with flat arrays: identical float operations in the same order, half the time (horse 17.0 → 5.4 ms, man 11.8 → 6.4 ms in Node).
   - **Rein and rein tail:** separate tasks.

**Not used, and why:**

- **Pre-decoding the JPEGs with `createImageBitmap`:** still a full-size RGBA upload on the main thread.
- **A worker for the terrain:** slicing already keeps every task small, and adding a worker is an extra bundling and Safari risk.
- **Changing texture resolution:** that would be a visual change.

### 24.3 ARSANN Studio v0 (slice S0, ARS-033) — delivered scope and usage [V/C]

**Start:**

- `npm run dev:studio`, then open <http://localhost:3111/arsann-website/en/> (dev server).
- Or, for a production-like build: `STUDIO=1 scripts/perf/build.sh <label> <dir>`, then `node scripts/perf/serve.mjs <dir>/<label> <port>`.
- Press the <kbd>`</kbd> key, or use the small "◧ Studio" button, to show or hide the panel. The open/closed state is remembered per browser (`localStorage studio-open`).

**Exclusion:** `NEXT_PUBLIC_STUDIO === '1'` is a build-time constant. In production the dynamic import is dead code: the exported JS contains no `ARSANN_STUDIO_V0` marker (checked on every build in this report) and no WebGL tracker. Studio never creates a renderer; it reads the real ones through the scene registry (`window.__registry`).

| Section | What it does |
|---|---|
| Scene & timeline | Story-progress scrubber with scene boundaries and current scene; jump to any of the 14 approved reference frames (`src/lib/engine/referenceFrames.ts`); freeze the ambient clock at a value (default `AMBIENT_REF = 12`); run/pause |
| Cameras | Live position, rotation (Euler and quaternion), FOV, focal length, film gauge, aspect, near/far for the Earth, desert and car views; copy as JSON |
| Rendering | URL flags `tier`, `dprmax`, `aa`, `msaa`, `desertdpr`, `desertaa`, `scheduler`, `smooth`, `fmt` (applied by reload; the story position is restored); live overrides of Earth exposure, Earth tone mapping (AgX on/off), arcs, cloud cover, desert exposure, fog and shadows; **reset to production defaults** |
| Performance | Frame-time graph; FPS; p50/p95/p99; worst frame; frames > 34 and > 50 ms; per-renderer renders, skips and duplicates; draw calls, triangles, programs, textures, geometries, canvas size and pixel ratio; WebGL context count and losses (one loss is expected: the boot probe releases its context with `WEBGL_lose_context`); **estimated** GPU allocation per context (labelled as an estimate: allocation-level, no driver overhead or back buffers); program links with their shader names and the frame they happened in; every `arsann:*` preparation measure |
| Capture & presets | Capture the WebGL canvas as PNG; export the configuration (camera, progress, overrides, flags, build) as JSON; nothing is ever written to production configuration |

**Scripting** (for visual regression; used by `scripts/perf/golden.mjs`): `window.__studio`, with these members:

- `jump(P)`, `goto(frameId)`;
- `freeze(t?)`, `run()`;
- `config()`, `capture()`;
- `setOverride(k, v)`, `resetOverrides()`;
- `hide()`, `show()`;
- `stats()`, `resetStats()`;
- `frames`, `ambientRef`.

**Deterministic golden frames:**

```bash
STUDIO=1 scripts/perf/build.sh studio $TMPDIR/arsann-builds
```

```bash
node scripts/perf/serve.mjs $TMPDIR/arsann-builds/studio 3196
```

```bash
node scripts/perf/golden.mjs http://localhost:3196/arsann-website/ <label> [--q "<flags>"] [--views desk,phone] [--frames id,…]
```

```bash
node scripts/perf/compare.mjs <dirA> <dirB> [--diff out]
```

Not in v0 (planned for v1, after F):

- scene isolation;
- transition loop preview;
- framing guides and Figma overlays;
- camera keyframe editing;
- material inspector and picking;
- wireframe, LOD and bounds debug;
- per-asset lifecycle table;
- per-device-class presets in `config/studio/presets`.

They need the unified scene director (F/G), not the current two renderers.

### 24.4 Serial before/after benchmarks (measurement integrity) [V]

**Protocol:**

- **Builds:** BEFORE = `828ea37` (stabilization head; built from a `git archive` without Blender files). FINAL = `4513588` (engine branch head; the "dirty" flag in `version.json` only reflects this uncommitted document).
- **Setup:** the same Mac, the same Chrome (stable channel, ANGLE/Metal) and the same flags. URL `http://localhost:3191/arsann-website/en/` from `scripts/perf/serve.mjs` (GitHub-Pages-like gzip and cache headers). One server and one browser at a time.
- **Isolation:** no build, test or benchmark ran alongside. The user's desktop apps (Slack, a Chrome window, Activity Monitor) stayed open, each under about 5% CPU.
- **Repetitions:** 2 per configuration, in ABBA order (rep 1: BEFORE then FINAL; rep 2: FINAL then BEFORE). Tables give the median, with [min–max] where the runs differ.
- **Cold and warm:**
  - **Cold** = fresh Chrome profile: empty HTTP cache and empty Chrome GPU program cache.
  - **Warm** = the same profile again.
  - The **macOS Metal shader cache is system-wide and stays warm.** It is logged before and after every run (`shader_cache_state.log`): about 200 MB, 20 files for the Chrome GPU helper, unchanged in size. "Cold" shader numbers are therefore Chrome-cold and Metal-warm. Only the blocking-stall metric is independent of that cache.
- **Profiles:**
  - **desk2x:** 1728×1117 @2, fast NetInfo, high tier.
  - **phone:** 390×844 @3, touch, 4× CPU throttling, 4G network emulation, low tier.
- **Harness:** `scripts/perf/run.mjs` passes: idle, forward, reverse, rapid, jump, cycles.
- **Desert preparation check:** `checks.mjs prep` at 1× and 4× CPU (desktop and phone viewports).
- **Report:** `scripts/perf/bench-report.mjs`.

**Measurement scopes:**

| Scope | Metric | What it isolates |
|---|---|---|
| Full forward pass | `fwdMax`, `fwdP99`, `fwdOver50`, `fwdLongestTask` | Any freeze anywhere in the story |
| Scene boundaries | `seamEarthDive` (P 0.31–0.37), `seamDiveHeritage` (0.43–0.49), `seamHeritageCar` (0.66–0.72) | Worst frame at each hand-off |
| Actor and desert preparation | prep `mount*` (while the Earth is on screen) | The E1 "no freeze while the Earth renders" requirement |
| First visible desert | prep `visible*`, `firstDesertDraw` | The E1 first-frame gate |
| Texture upload stalls | `uploadWorst` | Worst single upload call during the pass |
| Shader stalls | `stallMsFwd`, `stallMsVisible` (blocking); `linksFwd`, `linksVisible` (programs linked) | Shader preparation; links include asynchronous ones |

The tables explain why v1.1's "worst frame" numbers differed between reports. The full-pass worst frame **was** the Earth→Dive seam frame (`fwdMax` = `seamEarthDive` in every BEFORE run), and that frame was the desert's texture upload (`uploadWorst` 72–260 ms).

**Results, full scenario (BEFORE `828ea37` → FINAL `4513588`; median [range], n = 2 + 2, ms unless noted):**

| Metric | desk2x cold | desk2x warm | phone cold (4× CPU) | phone warm (4× CPU) |
|---|---|---|---|---|
| Full-pass worst frame `fwdMax` | 272 [272–329] → **53** [53–66] | 250 [250–287] → **37** [37–39] | 211 [211–395] → **58** [58–64] | 655 [655–704] → **55** [55–57] |
| Earth→Dive seam worst | 272 → **53** | 250 → **37** | 86 [86–395] → **56** | 655 → **55** |
| Dive→Heritage seam worst | 20 → 20 | 19 → 20 | 18 → 18 | 18 → 19 |
| Heritage→Car seam worst | 20 [20–32] → 19 | 21 → 19 [19–39] | 20 [20–211] → 18 | 18 → 18 |
| Longest task, forward | 256 [256–311] → **0** (none ≥ 50) | 237 → **0** | 197 [197–380] → **50** [50–55] | 641 → **0** |
| Frames > 50 ms, forward | 1 → 1 [1–2] | 1 → **0** | 4 [4–5] → 3 [3–4] | 1 → 1 |
| p99 frame, forward | 19.7 → 19.9 | 19.5 → 19.4 | 34 → **21** | 19.1 → 19.1 |
| Programs linked during the pass | 4 → **0** | 4 → **0** | 15 → 15 (cold-profile async Earth/desert compiles, none blocking) | 4 → **0** |
| Blocking shader stall | 20 [20–61] → **0** [0–5] | 18 → **0** | 13 → **0** | 12 → **0** |
| Worst texture upload call | 104 → **0** | 93 → **0** | 194 → **5** | 240 → **0** |
| Reverse-pass worst | 137 [137–169] → 229 [229–256] | 161 [161–226] → 217 [217–246] | 29 → 21 | 22 → 21 |
| Rapid-pass worst | 93 → 94 | 23 [23–162] → 69 [69–84] | 37 [37–275] → 21 | 35 → 22 |
| Loader gone / Earth ready | 2882 / 1248 → 2878 / 1134 | 2687 / 689 → 2698 / 736 | 4413 / 2662 → 4512 / 2671 | 2973 / 1096 → 2991 / 1077 |
| GPU allocation (est., MB) | 635 → **584** | 635 → **584** | 117 → **66** | 117 → **66** |
| Network to Earth ready / total (KB) | unchanged (19,541 → 19,548 total) | 0 → 0 | 2,558 → 2,565 | 0 → 0 |
| JS heap growth over the run (MB) | 0.1 → 0.1 | 0.1 → −0.1 | 0.1 → 0.1 | 0.1 → 0.1 |
| Console errors/warnings (excluding three's `Clock` deprecation) | 0 → 0 | 0 → 0 | 0 → 0 | 0 → 0 |

**Desert preparation check (`prep`; desktop = 1728 px, phone = 390 px):**

| Metric | desk 1× | desk 4× CPU | phone 1× | phone 4× CPU |
|---|---|---|---|---|
| Longest task while the Earth renders (mount) | 82 → **none ≥ 50** | 160 → **61** [61–63] | 0 [0–56] → **none ≥ 50** | 123 → **0** [0–60] |
| Worst frame while the Earth renders | 82 → **40** | 160 → **62** | 50 → **24** | 122 → **49** |
| First visible desert frame (`draw#1`) | (texture upload in the visible frame) → **20.6** | → **36.1** | → **14.1** | → **29.8** |
| Worst frame while the desert is visible | 226 → **32** | 673 → **53** | 226 → **29** | 618 → **49** |
| Programs linked while visible | 3 → **0** | 3 → **0** | 3 → **0** | 3 → **0** |
| Blocking shader stall while visible | 18 → **0** | 13 → **0** | 21 → **0** | 12 → **0** |
| Desert textures (est. GPU MB) | 92.2 → **41.5** | 92.2 → **41.5** | 84.2 → **33.5** | 84.2 → **33.5** |

**E1 gates:**

| Gate | Result |
|---|---|
| First desert frame ≤ 50 ms desktop | **Met:** 20.6 ms |
| First desert frame ≤ 100 ms at 4× CPU | **Met:** 36.1 ms |
| Zero unexpected shader compilation while visible | **Met:** 0 links, 0 ms stall |
| No freeze while the Earth renders | **Met** on desktop and phone at 1×: no task ≥ 50 ms. At 4× CPU the longest task is 61–63 ms, from the individual actor-finishing and environment tasks (≤ 100 ms target) |
| No extra loading interruption | **Mostly met:** Earth-ready is unchanged on every profile. Loader release is unchanged on desktop and phone-warm, but on phone-cold (4× CPU) the loader leaves about 100 ms later (4.41 → 4.51 s, +2%) in both suites. The loader code is unchanged and the cause is not isolated (**ARS-041**, open) |
| No visible texture degradation | **Met:** §24.5 |
| No memory regression | **Met:** GPU estimate −51 MB on both profiles; heap flat |

**Reverse-pass worst frame (new issue ARS-040, not caused by these slices):**

- On desktop the worst reverse frame is the Earth resuming at P≈0.336, after the dive paused it.
- It is 137–256 ms in both builds across both benchmark suites:
  - BEFORE: 137–234;
  - after the D/E1 changes: 154–256.
- In the final suite the FINAL runs sit at the top of that range.
- The frame contains only 6–42 ms of script, with no shader link and no upload. It is GPU/compositor work: the first Earth frame after the pause on the high tier (full-resolution HDR composer with MSAA 4), and a canvas becoming visible again.
- It does not occur on the phone (low tier): 21 ms.
- **Next step:** a Studio/GPU trace. Candidates: keep one cheap Earth frame warm during the dive, or the §25 MSAA/AA recommendation.

**Slice D gate "no regression in §21.4 numbers":** met on every forward-pass, seam, load and memory metric. The reverse-pass frame above is the exception: it is pre-existing and overlaps, but it is recorded as open.

**S0 overhead** (`scripts/perf/overhead.mjs`, desktop 2×, vsync off, 3 alternating repetitions, builds `9954a84`; the Studio code is unchanged since):

| Config | Idle Earth fps (median) | Main-thread ms/frame | Scrolling fps | Main-thread ms/frame |
|---|---|---|---|---|
| Production | 145.9 | 0.551 | 1,049 [1,006–1,154] | 0.175 |
| Studio build, panel closed | 145.0 (**−0.6%**) | 0.555 (+0.7%) | 1,015 [1,014–1,022] | 0.186 (+0.011 ms) |
| Studio build, panel open | 145.8 | 0.557 | 1,017 | 0.192 |

- The gate (±2% with the panel closed) is **met on the rendering-bound idle Earth.**
- During scrolling the Studio build is within production's own spread.
- **Deviation from §20:** the WebGL tracker is installed for the whole Studio build, not only while the panel is open. The measured cost is below the gate, so it stays that way.
- **Production bundle:** 0 files contain `ARSANN_STUDIO_V0` or `__gpuTracker`. The Studio build has 1.

**Raw data:** `docs/audit/2026-11-29-engine/bench/`:

- `report.md`;
- gzipped run JSON;
- prep JSONL;
- `shader_cache_state.log`;
- render and overhead JSON.

An earlier suite against `9954a84` (before the shared KTX2 loader and the PMREM fix) is kept as `bench/suite1_9954a84/`. It found the duplicate KTX2 loader and the remaining 56–89 ms mount tasks that `4513588` fixed.

### 24.5 Deterministic visual regression [V]

Detail: `docs/audit/2026-11-29-engine/golden/README.md`.

- **Reproducibility:** golden frames (14 reference frames × desk and phone) are bit-identical across runs of one build, clouds and arcs included.
- **E1 changes with the JPEG textures:** 28/28 identical to S0 (MAD 0).
- **Final build (`4513588`) vs the first E1 build:** every WebGL pixel identical. The only difference was one DOM caption caught mid-fade in one earlier run; three repeat captures of the final build are identical.
- **KTX2 vs JPEG:** MAD ≤ 0.51, no pixel > 24.
- **Known harness caveat:** DOM copy that fades on a CSS transition can be caught at slightly different opacities between builds at the Earth→Dive hand-off frame (≤ 0.007 MAD). WebGL pixels are not affected.

## 25. Rendering-quality comparison (v1.2) — defaults unchanged, for decision

**Method:**

- Deterministic golden frames: Studio build, ambient clock frozen at 12 s, identical story positions.
- One run per variant, captured with `scripts/perf/golden.mjs --q "<flags>"`.
- Crops at 1:1 device pixels, made with `scripts/perf/quality-sheet.mjs`. Production is always the first column.
- Metrics per crop against production:
  - MAD (0–255);
  - % of pixels > 24;
  - p99.9;
  - **edge energy**: mean |Laplacian| of luma, variant / production. Below 1 means softer edges or less aliasing; above 1 means sharper edges or more aliasing.
- Desktop = 1728×1117 @2, which gets the **high** tier. Phone = 390×844 @3, which gets the **low** tier.
- Sheets and full metrics: `docs/audit/2026-11-29-engine/quality/`.

**Production today:**

| View | Earth canvas antialias | Earth DPR cap | Earth HDR-target MSAA | Desert DPR | Desert antialias |
|---|---|---|---|---|---|
| Desktop, high tier | on | 2 | 4 | 1.35 | on |
| Phone, low tier | effectively none (identical with `aa=0`) | 1.5 | 0 | 1 | off |

**Earth (desktop, high tier):**

| Variant | Limb + atmosphere | City labels + arcs | Cloud edges | Arcs through clouds | Earth renderbuffers (est.) | Reading |
|---|---|---|---|---|---|---|
| canvas AA off (`aa=0`) | identical (MAD 0) | identical | identical | identical | 383 MB (unchanged in the tracker; it also frees the canvas's own multisampled back buffer, which the tracker cannot see — about 250 MB computed for 3456×2234 × 4 samples × 8 B, **estimate**) | **No visual change** |
| MSAA ×2 (`msaa=2`) | MAD 0.01, edge 1.007 | MAD 0.09, edge 1.007, p99.9 17 | identical | MAD 0.05, edge 1.014 | **206 MB** (−177) | Indistinguishable at 1:1 |
| DPR cap 1.5 (`dprmax=1.5`) | MAD 0.07, edge 0.91 | MAD 1.01, **edge 0.69**, p99.9 36 | MAD 0.15, edge 0.85 | MAD 0.56, **edge 0.69** | 215 MB (−168), textures −26 MB | **Visibly softer** arcs, markers and limb |
| AA off + DPR 1.75 | MAD 0.06, edge 0.92 | MAD 0.77, edge 0.75 | MAD 0.13, edge 0.88 | MAD 0.40, edge 0.79 | 293 MB (−90), textures −14 MB | Softer, less than DPR 1.5 |
| AA off + DPR 1.5 + MSAA ×2 | as DPR 1.5 | MAD 1.03, edge 0.69 | as DPR 1.5 | MAD 0.57, edge 0.70 | **116 MB** (−267), textures −26 MB | As DPR 1.5 |

**Earth (phone, low tier):**

- `aa=0`, `dprmax=1.5` and `aa=0&dprmax=1.75` are pixel-identical to production. The low tier already renders at DPR 1.5 without canvas antialiasing.
- `msaa=2` **adds** MSAA:
  - smoother arcs, labels and cloud edges (edge 0.90–0.98, MAD ≤ 0.56);
  - +17 MB.

**Desert, horse, man and golden rope:**

| Variant | Desktop (production DPR 1.35, AA on) | Phone (production DPR 1, AA off) |
|---|---|---|
| desert AA off | Edge 1.06–1.14 on man, horse and rope (**more aliasing**); ground identical | Identical (already off) |
| desert DPR 1 | Edge 0.77–0.85 (**softer**), MAD ≤ 0.63 | Identical (already 1) |
| desert DPR 1.5 | Edge 1.03–1.08 (slightly sharper), MAD ≤ 0.39; canvas 2592×1675 vs 2332×1507 (+24% pixels) | **Edge 1.10–1.20 on the actors, 1.70 on the ground (clearly sharper)**, MAD ≈ 0.9; canvas 585×1266 vs 390×844 (+125% pixels) |

**Frame-time cost:** not discriminated by this method any more.

- Since slice D, vsync-off rAF pacing in headless Chrome no longer waits for the Earth's GPU work. Every Earth and desert variant measures 0.5–2.6 ms median and about 17.8 ms p95. v1.1 measured the legacy loop at 15.5 ms median.
- GPU time therefore has to come from devices (real-device checklist), or from GPU timer queries in a later Studio version.

**Recommendations (owner decision; nothing changed):**

1. **Desktop: canvas antialias off.**
   - No visible change: all Earth crops are pixel-identical, because the final pass is a full-screen quad and the labels are DOM.
   - It frees the canvas's multisampled back buffer (about 250 MB at 2× DPR, estimate).
2. **Desktop: HDR-target MSAA 4 → 2.**
   - Indistinguishable at 1:1 (MAD ≤ 0.09).
   - −177 MB estimated renderbuffer memory.
3. **Keep DPR 2 on desktop.** DPR 1.5 visibly softens the arcs and markers (edge energy −31%). DPR 1.75 is the fallback if devices show a GPU limit.
4. **Phone: desert DPR 1.5 and Earth `msaa=2` are visible quality gains.** Decide them only with real-device frame-time and thermal data, under the adaptive governor (Q). They are not defaults now.

## 26. Changelog

- **2026-12-11 (Phase 2 local candidate, ARS-121, branch `candidate/2026-12-11-phase2`, local):** `auto` by default. Desktops and non-weak phones keep today's rules, pixel-identical on the Mac. vivo-class phones get Medium: car with FXAA, desert with MSAA, both fixed at 0.85 for the whole sequence. Low is the alternative; the 30 fps lock is off. vivo car views 14.5 → 21.9 fps (p95 145 → 61 ms), hand-off 9.6 → 18.8 fps. Next milestone proposed in §30.4 (ARS-122). Not merged or deployed.
- **2026-12-11 (Phase 2 quality governor, ARS-121, branch `perf/2026-12-11-phase2-governor`, local):** presets, device profile, 30 fps pacing and diagnostics behind `?quality=`; default unchanged. Ultra/High pixel-identical to today on the Mac. vivo: Low makes the car views 14.6 → 19.0 fps with p95 123 → 64 ms; the 30 fps lock is not worth it there. Owner decisions on MSAA and the lock pending (§30.3). Integrity P2-M1 PASS.
- **2026-12-11 (Phase 1 merged and live, ARS-120):** owner-approved merge `2cf0254` into `release/daily-scenes`, integrity M5 `fc277ec`, pushed to `main` on the owner's word; deploy verified, visibility table loading on the live site (§30.2).
- **2026-12-11 (Phase 1 merge candidate, ARS-120, branch `candidate/2026-12-10-phase1`, local):** items 1 and 2 removed; items 3, 4 and the visibility table on, with the table served as `public/data/pvs-car.json` (derived from the car world exports, never from Blender; map in `docs/audit/2026-12-10-phase1/DERIVATIVES.md`). Car views pixel-identical to production behaviour (desktop and phone, AR and EN), Mac hand-off 48 → 60 fps, integrity M4 PASS. Awaiting the owner's hand-off check and merge approval (§30.2).
- **2026-12-10 (Phase 1, ARS-120, branch `perf/2026-12-10-phase1`, local):** stall, hidden-rendering, hand-off and worker-build fixes plus a precomputed-visibility proof of concept (off). Each change is its own commit with an address-bar switch. Measured on the Mac; vivo runs pending. Persistent parking world investigated: already one level. Outcome in §30.2. Asset integrity 2376/2376 unchanged (M0–M2).
- **2026-12-10 (Phase 0, ARS-119, branch `perf/2026-12-10-phase0`, local):** diagnostics panel, isolation switches and LAN phone workflow (inert in normal builds); measured on the M2 Pro and the vivo V23e. Report: `docs/audit/2026-12-10-phase0/PHASE0_REPORT.md`; outcome in §30.1. Blender files verified unchanged by Phase 0 (68 hashed; §30.1).
- **2026-12-05 (text sync, local):** every message checked against its shot in the browser (ARS-064). Earth and landing already matched (city labels with 'Across the Kingdom.', arcs with 'Every place, connected.', MADINAH with 'A journey begins.'). Horse: 'From horses to intelligent mobility.' now holds through the horse-head close-up (Figma 28:82) instead of leaving just before it; 'From movement to mobility intelligence.' starts after the camera turn. Car: '2026 — The same road.' rides the drive only, steps aside for the city overview, gold trails and garage gate (it never faded before), and returns as the car pulls into its bay with 'ARSANN — Saudi Arabia.' (Figma 28:134 pairing). Open defect: around 70–73 % of the horse scene the camera passes through the man's shemagh (camera path, needs owner OK).
- **2026-12-05 (owner review, published):** Earth stutter traced in the browser to the full-screen CSS sun glow (`.s01-sun`, `mix-blend-mode: screen`): the browser blended the whole canvas once more every frame (88 → 104 fps warm at 1512×982 with it hidden). The glow now runs in the Earth's final pass with the same gradient and screen formula (ARS-056). Shorter story without retiming any scene (ARS-057): Earth 700 → 560vh with its end clouds at half the distance, landing 260 → 150vh (clouds break fast, MADINAH and its gold lines keep most of it, short descent into the horse scene, so it reads as one desert), horse 450 → 400vh, Lenis wheel multiplier 0.9 → 1 (its default); total 2110 → 1810vh. Sparse dry desert shrubs on the dune patch, three.js only, no Blender change (ARS-058). Letter-by-letter colour sweep on the scene headlines, word by word in Arabic (ARS-059). ARSANN mark favicon (ARS-060). Services plan §27. Same day, owner follow-ups: brand fonts and the poster were requested without the Pages base path and fell back to system faces (ARS-061); Arabic copy moved to the left safe zone, right-aligned (ARS-062); animated mouse scroll cue (ARS-063).
- **2026-12-05 (late):** car overview connections redrawn as thin gold light trails that draw themselves and carry pulses (ARS-052); star field behind the Earth on the brand background (ARS-053); bay sensor seated on the ceiling in the web copy (`scripts/fix_car_sensor.py`, +0.11 m for body, emitter, status rings and green spill light) plus a green light cone on arrival (ARS-054); hero car mirror glass reflects captured road and garage views (ARS-055). Not re-measured: the Browser pane was hidden during the last frame-rate run.
- **2026-12-05 (night):** owner asked for smoother scrolling, sharp car labels, sound on and text animation. Earth: canvas antialias off and HDR MSAA 4 → 2 (§25 recommendations 1–2) took Earth scrolling at 1512x982, DPR 2, from 67 to 87 fps on the M2 Pro (in-app browser, synthetic wheel scroll); Lenis lerp 0.085 → 0.1 (ARS-048). Car: overview labels as page text with the Earth's gold neon look, gold arcs with glow, pixel ratio 1.25 → 1.5 (car scroll 58 → 53 fps) (ARS-049). Desert sound on by default from the first click, tap or key press (ARS-050). Word-rise text entrances from the motion study in scenes 1–4 (ARS-051). Local, unpublished.
- **2026-12-05:** Scene 04 car runs as live 3D with background download into browser storage (ARS-046); gold corridor gates removed (ARS-047). Local, unpublished. Real-device gates open; figures in `docs/reports/CAR_SCENE_PLAN_AND_WEB_AUDIT_2026-12-05.md`.
- **2026-12-05:** release `8c7e557` audited (`docs/reports/PERFORMANCE_AND_LOADING_AUDIT_2026-12-05.md`). Open: desert pre-warm fix awaiting publication; scroll hold conflicts with §12 rule 1; slow-link timeout; duplicate desert actors; §15 hand-off frame still over budget.
- **2026-11-29 v1.2:**
  - **Slices delivered:** D (application scheduler, render on demand, freezable ambient clock), E1 (desert preparation: KTX2 ground, budgeted uploads, depth-program and PMREM warm-up, sliced mount, shared KTX2 loader) and S0 (ARSANN Studio v0, golden frames).
  - **Measurement:** serial ABBA benchmarks with cold and warm reported separately and shader-cache state recorded; measurement scopes reconciled (§24.4).
  - **Quality and devices:** rendering-quality sheets (§25, defaults unchanged); LAN device preview.
  - **Issues:** ARS-002, 012, 031, 033, 035 resolved; ARS-014 partial; new ARS-036…041.
  - **Gate:** stopped at the F gate (NO-GO pending a real-device baseline).
  - **Blender:** files verified unchanged.
- **2026-11-29 v1.1:** owner review applied (decisions §0). Milestone A done (consolidation branch, backups, rules, deploy SHA). Milestone B (ARS-017, 009, 010, 016, 002 partial, 003 ray casts, 005 flags) and Milestone C (ARS-008, 007, 011) implemented with measured before/after; real-device gates open. City reframed as cinematic modules with a PoC blocked on Blender approval. Posters are emergency-only; not-ready behaviour defined. Material validation workflow and ARSANN Studio added. Dependency graph rebuilt (§17). New issues ARS-031…035. Blender files verified unchanged (71/71).
- **2026-11-29 v1.0:** first audit and baseline of deployed `34e56c4`.
- **2026-12-05:** approved Scene 01 v4 Earth ported to the web (local, unpublished); one cloud look from Earth to the desert dive. Open: NASA credit wording before publication; phone first Earth +0.6 s (emulation).

## 27. Next: Scene 05 "Our Services" — plan (2026-12-05, proposal, nothing built)

Sources: the scenes brief (`../docs/ARSANN_SCENES_1-5_GPT_BUILD_BRIEF_2026-11-22.md` §4–§7), `../scenes/README.md`, the Scene 4/5 plan (`../docs/SCENE4_5_PLAN_2026-11-19.md`), and the original website audit (`../docs/creative-handoff/ARSANN_CREATIVE_BIBLE_TECH_FEASIBILITY.md`, from arsann.com; `../docs/ARSANN_BRAND_AUDIT.md`).

**Story.** Scene 04 now ends with the car parked in the garage bay under the ceiling sensor (green arrival light). Scene 05 starts in that bay: the driver steps out and one low, continuous ground rail visits each service, then pulls back up to the whole city with every service lit. No up-and-down camera per service.

**Services and order (to confirm with the owner — brief §7.2).** The Figma five plus what arsann.com publishes:

| # | Beat | What is shown | Label(s) | Figma | Copy in Figma |
|---|---|---|---|---|---|
| S5.1 | Hand-off from the bay | Driver leaves the car; bay sensor still green | — | new | — |
| S5.2 | Paid parking | Pay point, ANPR gate, access control (arsann.com: Payment Machines, Access Control) | PAID PARKING, ANPR GATE | `72:822` | "Parking. Without the friction." |
| S5.3 | Valet | Hotel canopy, keys handed to a uniformed valet | VALET | `72:850` | "Hospitality, engineered." |
| S5.4 | On-street / guidance | Street with meters, bay sensors and guidance signs (arsann.com: Sensors & Parking Guidance System) | STREET METERS, GUIDANCE | `72:878` | "One street. One system." |
| S5.5 | EV charging | Chargers at bays, cable glow in daylight | EV CHARGING | `72:906` | "Park. Charge. Move." |
| S5.6 | Car wash | Car in a backlit steam wash (arsann.com: Car Wash) | STEAM WASH | `72:934` | "Steam. Not water." |
| S5.7 | Pull back | Whole city, all services lit | all | `72:962` | "One system. Every service." |

Open for the owner: golf carts, VVIP protocol, private events and facility management (arsann.com / brand guide) — separate beats, overview labels only, or left out; Hospital / Office Tower / Hotel as overview labels; final copy for each beat (PM/ARSANN, not engineering).

**Length.** The owner wants short scenes (car capped at 10 s, landing shortened on 2026-12-05). Proposal: about 60vh per service beat (travel + short hold) and 80vh for the pull-back, about 440vh desktop in total, instead of the brief's 550vh.

**Build route (same as the car scene, ARS-046).**
1. Blender (owner and GPT only; website engineering never edits .blend files): extend the approved V11 city web copy with the service set pieces where they are missing (pay point and ANPR gate, valet canopy and characters with no faces, street meters and sensors, EV bays, steam wash), plus one camera rail of about 240 frames that starts from the car scene's last frame. Video preview first, then approval.
2. Export with the existing car pipeline (`scripts/export_car_web.py`, `scripts/pack_car.mjs`): one manifest, packed stages, stills while loading, background download into Cache Storage (`arsann-scenes`) while the visitor is still in the car scene.
3. Web: add a `scene05Progress` store, a fifth length in `lengths()`, the readiness gate ('services'), DOM labels in the car-label style (Arabic and English), and copy blocks with the word rise and letter sweep (`src/lib/text/rise.tsx`). Phones get the same detail with staged loading (owner direction for the car scene).
4. Budgets: added download ≤ 8 MB after packing, ≥ 55 fps scrolling on the M2 Pro at 1512×982, no frame over 50 ms when entering the scene (measure cold and warm, §16).

**Label colour.** The brief says neon blue (Scene 01 city style). The site now uses gold neon labels and light trails in Scene 01 and the car overview. Proposal: gold, to keep one language. Owner to confirm.

**Order of work.** (a) owner confirms the service list, label colour and copy; (b) Blender pieces and rail with a preview video; (c) export and web integration; (d) real-device check on a phone; (e) publish only with owner approval.

## 28. Scenes after the car and the 14-day plan to 21 December (2026-12-06, proposal, nothing built)

Full text: `docs/reports/SCENES_5_TO_15_PLAN_AND_21_DEC_SCHEDULE_2026-12-06.md`. It contains:
- a frame-by-frame review of the reference site at 1512×900;
- the gap list against the build;
- the story order, with the ticketless flow moved after the hardware list;
- the city placement;
- four Blender batches (A garage, B street, C night city, D sectors and corridor);
- a two-lane day plan (Blender lane: owner and GPT; web lane);
- game-style performance techniques that keep quality: precomputed visibility per camera segment, streaming and unloading, baked lighting, KTX2, mesh compression, instancing, shader pre-compile, and per-scene budgets.

Owner decision 2026-12-06: the new scenes follow the existing Blender → preview video → export → web pipeline (§27 route); no hand-written scene geometry.

## 29. Release plan: one scene a day (2026-12-08, owner decision)

**Owner decision (2026-12-08).** Push one scene a day, and slow the release pace to keep to the project contract.

**Where things stand.**
- `main` (production, GitHub Pages) is at ARS-076 and shows scenes 1–4: Earth, landing, horse walk and car.
- Scenes 5–11 are built and committed locally on `services/2026-12-07-batch-a` (ARS-077…114), which stays the working branch.
- The release branch is `release/daily-scenes`. It is cut from that branch, so it carries every fix. All scenes after the one released that day are switched off: `live: false` in `src/lib/story/scenes.ts`, and their `public/models/sceneNN/` folders are left out. A switched-off scene takes no scroll length, downloads nothing and shows no text. This was checked on the page: it ends on the last live scene, the counter reads that scene's number, no file of a later scene is requested, and the console is clean.

**Schedule.** Each day needs the owner's "push" in chat. Nothing goes to `main` without it.

| Day | Scene | Also in that push |
|---|---|---|
| 1 | 05 Paid parking | All performance work since `main`, measured in `docs/audit/2026-12-08/README.md`. Earth without stalls while the car loads (ARS-102/103). Phone hand-off and garage upload fixes (ARS-095). Car scene start (ARS-111/112/113). Street cars with real glass, paints and moving traffic (ARS-104…107). Our car's tinted glass (ARS-109). The gentler car flights (ARS-081). Scenes 1–4 keep their numbers. |
| 2 | 06 The hardware of arrival | |
| 3 | 07 No ticket. No stop. | |
| 4 | 08 EV charging | |
| 5 | 09 Valet | |
| 6 | 10 On-street parking | |
| 7 | 11 Steam wash | Arabic copy needs the owner's review first. |

**How to release day N** (scene folder `sceneNN`, story id `<id>`):

```
git switch release/daily-scenes
git checkout services/2026-12-07-batch-a -- public/models/sceneNN
# set live: true for <id> in src/lib/story/scenes.ts
npx tsc --noEmit -p . && NEXT_DIST_DIR=.next-bench EXPORT=1 npx next build && git checkout tsconfig.json
# check the page ends on scene NN, then commit "Release day N: Scene NN <title>"
# only after the owner says push:  git push origin release/daily-scenes:main
node scripts/verify-deploy.mjs
```

A fix made later on the working branch reaches the release branch by cherry-pick (`git cherry-pick <sha>`). Scenes 12–17 (batches C and D) follow the same path once they are built and approved.

**What the day-1 bundle still contains.** The JavaScript bundle still holds the copy (headings, labels) of scenes 6–11. Nothing on the page shows it, but it can be read in the source. Stripping it would mean re-adding code every day, so it stays unless the owner wants it out.

## 30. Device-adaptive rendering: game-style quality and frame rate (2026-12-10, proposal; Phase 0 measured, see §30.1)

Full text: `docs/reports/DEVICE_ADAPTIVE_RENDERING_PLAN_2026-12-10.md`. It replaces §13 and starts fresh. When it lands, the earlier ad-hoc paths are removed: `adaptiveDpr.ts`, tier picking in `recon/config.ts` and `renderFlags.ts`, and the per-scene phone branches.

**Problem.** The scenes are smooth on the M2 Pro but lag on a vivo V23e (Mali-G57 MC2, about 1/13 to 1/31 of the Mac's GPU in GFXBench). The phone draws about a quarter of the Mac's pixels with that fraction of the GPU. If the car scene is limited by the GPU, that gives an estimated 6–16 fps there. Phase 0 measures the real figure.

**Design (as in games):**
- a device profile measured during the loader: GPU signals, a self-hosted `@pmndrs/detect-gpu` prior, and a 0.7 s fence-timed benchmark, cached per device;
- quality presets Ultra / High / Medium / Low / Lite, with a target of 60 fps or a locked 30 fps chosen per device;
- dynamic resolution into one fixed-size target, using a viewport sub-rectangle (no reallocation), with one final pass that upscales and sharpens (FSR 1-style);
- a sustained governor that changes presets only under the story's covers;
- cheaper pixels with the same look: baked surface detail instead of per-pixel noise, shadows from moving actors only, KTX2 everywhere, precomputed visibility per film segment, half-resolution particles;
- later, one WebGL context, and a Lite tier that scrubs the site's own Ultra rendering, pre-recorded.

HTML text and labels are never scaled.

**Phases.** Each phase is measured before and after (§16) and has its own branch.

| Phase | Issue | Work | Size |
|---|---|---|---|
| 0 | ARS-119 | Measure on the vivo, an iPhone and a mid-range Android: HUD and feature switches | 1–2 days |
| 1 | ARS-120 | Governor core | ≈4 days |
| 2 | ARS-121 onwards | Cheaper pixels | 5–7 days |
| 3 | — | One context and streaming | ≈4 days |
| 4 | — | Lite tier, if approved | 3–4 days |

**Acceptance on the vivo:** every scene holds its target frame rate with p95 ≤ 1.2× the budget, and 5 full scroll cycles pass without context loss. On the Mac (Ultra), golden frames stay within the noise floor.

**Owner decisions D1–D7** (report §8): tier table, 30 fps floor, Lite tier, visible quality switch, anonymous beacon, Phase 0 device session, Blender-team queue.

No Blender file is touched. Blender-side items (far-city LODs, hair cards, actor AO) are queued for the Blender team (§9.0).

### 30.1 Phase 0 outcome (2026-12-10, measured)

Report: `docs/audit/2026-12-10-phase0/PHASE0_REPORT.md`. Architecture inventory: `ARCHITECTURE.md`. Phone procedure: `PHONE_BENCHMARK_STEPS.md`. Everything above this section stays as written.

**What runs where:**
- **M2 Pro:** 60 fps everywhere except the desert → car hand-off (47 fps).
- **vivo V23e (Chrome):**

| | Earth | Landing | Horse | Car scenes 4–8 | Whole story |
|---|---|---|---|---|---|
| Held at a view | 34 fps | 33 fps | 27 fps | 4–13 fps | — |
| Real scrolling | 47 fps | 18 fps | 26 fps | 10–13 fps | 18 fps |

The Earth reaches a steady 60 fps on the vivo when nothing loads in the background (warm restart); its 34 fps came from preparing the next scenes. The vivo held a steady 11 fps for 5 minutes on the city overview, with no heat slowdown. The §30 estimate of 6–16 fps for the car was right.

**Why (vivo):**
- **Car scenes:**
  - pixels about 53–60 % of the frame, MSAA alone about 49–56 % (overlapping);
  - main-thread draw submission 23–43 ms per frame for 540–870 draws, still 23–30 ms at a very low resolution;
  - 6–8 M triangles in every view, because the instanced city is never culled (forcing culling on changed nothing);
  - mirror captures −23…−37 % in mirror views; shadows −13…−26 %.
- **Desert:** fill-bound; at a very low resolution it reaches 60 fps.
- **Stalls:**
  - shader compiles: 7.8–15 s of blocking waits on a first visit, 4.5 s on a repeat visit; this phone has no background compiling;
  - the first mirror capture: 2.9–5.5 s;
  - hidden warm-ups of the next scene;
  - the desert → car hand-off drawing both renderers (7 fps, worst frame 1.08 s).
- **Car load on the vivo:** about 39–45 s until ready; geometry built on the main thread for 8–10 s.

**What changes in the plan:**
1. **The car is not only fill-bound.** The §30 design (presets, dynamic resolution) can bring the car to about 18 fps on the vivo, not 30. Reaching 30 also needs fewer draws and triangles per view: city cells with per-shot visibility, and merged static meshes. These are derived runtime data built from the approved GLBs, stored separately and reversible; Blender files stay untouched.
2. **Proposed phase order** (replaces the table in the full plan §7 once the owner approves):
   1. no-visual-change fixes: stalls, hidden drawing, the hand-off, the car build off the main thread, a one-time mirror capture where the reflected scene is static;
   2. the quality governor (per-device pixel budget, MSAA policy, 60 or locked 30);
   3. derived runtime data (city cells, merged meshes, then baked static shadows).

   Lite mode and renderer consolidation stay deferred.
3. **No USB step:** the vivo ran over the LAN with the panel (`?hud=1`). D6 (USB debugging) is no longer needed.
4. **Not measured yet:** an iPhone and a mid-range Android (planned in §30 Phase 0). Arabic checkpoints on the vivo are still pending (optional).

**Owner decisions:** report §9.
- MSAA on weak GPUs;
- a 30 fps lock on vivo-class phones;
- the list of derived runtime data;
- the mirror capture policy;
- the `REFERENCE_FRAMES` tooling fix;
- the design-drift plugin fix.

**Blender:** 68 files hashed after Phase 0. None was written after the Phase 0 session started.
- **6 Dec city gate:** 14 of 14 unchanged.
- **Two older differences:** `car_work` (6 Dec) and `Kingdom_Centre` (30 Nov) both predate this phase and were already recorded.
- **Checksums:** `docs/audit/2026-12-10-phase0/blender_checksums_after_phase0.sha256`.

### 30.2 Phase 1 outcome (2026-12-10, Mac and vivo measured; merged and live 2026-12-11)

Report: `docs/audit/2026-12-10-phase1/PHASE1_REPORT.md`. Architecture map: `ARCHITECTURE_MAP.md`. Rollback: `ROLLBACK.md`. Derived files: `DERIVATIVES.md`. Branch `perf/2026-12-10-phase1`; the candidate was merged and is live (`fc277ec`).

**Merge candidate (2026-12-11):** `candidate/2026-12-10-phase1` (report §8), merged and live the same day (below).
- Items 1 and 2 are removed (`b7a33e7`, `041314c`).
- Items 3, 4 and 5 are on. Item 5's table is served as `public/data/pvs-car.json` (`058be35`).
- Car views are pixel-identical to production behaviour, desktop and phone, AR and EN.
- Mac hand-off: 48 → 60 fps.
- Integrity M4: PASS; the table is the one new file.

Every change has a switch that works in any build: `?p1=off` turns all of them off, `?p1=-name` one of them.

| # | Change | Switch | Mac result |
|---|---|---|---|
| 1 | Shader programs compiled one per task, flushed, on GPUs without background compiling | removed in the candidate | vivo: total shader waits 3.6–4.4 → 10.8–23 s, so off by default (`fa3fef5`), then removed (`b7a33e7`) |
| 2 | No car warm-up, build or mirror capture while the Earth is on screen | removed in the candidate | Mac: 0 car frames at the Earth; vivo: deadlock with the scroll gate (car ready at 101 s instead of 13 s), no Earth gain, so off (`8e991ee`), then removed (`041314c`) |
| 3 | Desert holds its last frame during the car cross-fade | `handoff` | Mac hand-off 47 → 60 fps; vivo 7.5–8.2 → 10.3–11.8 fps; idle motion pauses under the fade (owner check) |
| 4 | Car merged batches built in the decode worker | `workerbuild` | byte-identical; vivo: car ready about twice as early in a calm read (fully ready 28–38 s vs 55–64 s); reader held at the hand-off 10 s vs 21 s |
| 5 | Precomputed visibility along the car film | `pvs`, on in the candidate | vivo car views 1.4–3.6× faster (garage 7 → 20 fps, paid 9 → 17, EV 7–8 → 24); car pixels identical AR/EN at 16:9 and portrait; derived table `public/data/pvs-car.json`, 41 KB gzipped, in the candidate only; regenerate it whenever the car world changes (`DERIVATIVES.md`) |

**Persistent parking world:**
- Scenes 04–08 are already one persistent level: one renderer, scene graph and camera; shared materials and programs; 0 links at chapter changes; 0 duplicated geometry.
- No new container is proposed. The remaining waste is hidden geometry: 27–71 % of the drawn triangles per view. Item 5 targets that.

**Integrity:** 2376 asset files (Blender, GLB/KTX2, `public/`, media) unchanged at M0–M4. At M4 the candidate's derived table is the one new file.

**vivo method:** runs B to D2 were driven remotely from the Mac over Android wireless debugging (adb and the DevTools protocol, ARSANN tab only). They ran in ABBA order with the phone unplugged.

**Merged and live (2026-12-11):** owner-approved merge `2cf0254` on `release/daily-scenes` (`--no-ff`), integrity M5 `fc277ec` PASS, pushed to `main`; `verify-deploy` MATCH `fc277ec`, and the live site logs `[pvs] on: 2346 pieces controlled`.

**Next:**
1. ~~Owner: the hand-off idle-pause check on the page, then approval to merge~~ (done, live `fc277ec`).
2. Rule from now on: after any change to the car world (a re-export of `public/models/scene04`–`08`, a new chapter such as Scene 09 valet, or a film-length change), regenerate `public/data/pvs-car.json`. Until then the car draws everything, as before.
3. Then the quality-governor phase: pixels and MSAA are the remaining car cost; the car views are still at 10–25 fps on the vivo with the table (§30.3).

### 30.3 Phase 2 outcome: quality governor and the local candidate (2026-12-11, Mac and vivo measured, local)

Report: `docs/audit/2026-12-11-phase2/PHASE2_REPORT.md`.
- **Branch:** `perf/2026-12-11-phase2-governor`, frozen as the local branch `candidate/2026-12-11-phase2` (from `fc277ec`).
- **State:** not merged, not deployed.

**Policy** (owner, 2026-12-11). `?quality=auto` is the default:
- **Desktops and laptops:** keep today's rules exactly (= Ultra), with no benchmark.
- **Phones and tablets:** a GPU benchmark (about 0.3 s offscreen, cached 7 days) decides:
  - not measurably weak: today's rules;
  - score 6–60 (vivo V23e: 13.5–21.8): **Medium**;
  - score ≥ 60: **Low**, the alternative tier.

  Both limits are provisional.
- **The 30 fps lock:** kept in code (`?qfps=30`), off in every preset. Session 1 showed it halved the Earth and the desert on the vivo and never acted in the car.

**Medium, per renderer:**

| Renderer | Setting |
|---|---|
| Earth | today's phone values |
| Desert (landing, horse) | MSAA, pixel ratio fixed at 0.85 |
| Car world | FXAA instead of MSAA (`lib/engine/fxaa.ts`), pixel ratio fixed at 0.85 |

- "Fixed" means one value for the whole sequence. Today's phone controller instead steps the car 1.6 → 1.4 → 1.2 → 1.0 in the middle of the hand-off and the drive.
- Low is the same with FXAA in both renderers at 0.75.
- Nothing changes per chapter inside the car world: it is one continuous camera path, and any change there would be visible mid-sequence.

**Anti-aliasing alternatives to MSAA, measured on the vivo:**

| Method | Result |
|---|---|
| FXAA | faster than MSAA in the car (21.6 vs 19.2 fps, p95 70 vs 83 ms); free at Low (22.6 vs 21.7). On the Mac only edges change: mean colour shift < 0.2/255. |
| MSAA in the desert | costs nothing measurable (every variant 27–34 fps), so the desert keeps it |
| SMAA | not built; a candidate for an owner look |
| TAA | rejected (ghosting under the scroll-driven camera) |

**Final candidate vs today, vivo, same build and session, ABBA:**

| | Today | Candidate |
|---|---|---|
| Car views (6) | 14.5 fps · p95 145 ms | 21.9 fps · p95 61 ms |
| Desert → car hand-off | 9.6 fps | 18.8 fps |
| Landing / horse | 26.1 / 27.9 fps | 29.2 / 29.9 fps |
| Earth | unchanged | unchanged |
| Scroll passes, frames over 100 ms | normal 133 · fast 38 · reverse 82 | normal 18 · fast 11 · reverse 14 |
| Fast pass, story lag behind the scroll | 1,213 ms | 444 ms |

- **Not reproduced:** session 1's desert at 38–40 fps. Session 2 was unplugged, and the desert ran at 27–34 fps in every variant; it is CPU-limited too.
- **Visible cost:** the car and desert at 0.85 pixels per CSS pixel, against today's settled 1.0–1.2 (`screens/vivo_final_today_vs_candidate.jpg`).

**Mac:** the candidate's default is pixel-identical to today in every car and Earth view:
- desktop EN and AR;
- phone portrait EN and AR;
- phone landscape EN.

The desert differs only as much as today differs from itself. Scroll passes in the phone view run at 60 fps in both variants.

**Owner decisions:**
1. The Medium look on the vivo.
2. One pixel ratio per sequence on weak phones.
3. Merge and deploy: not requested.
4. Starting §30.4.

**Next:** §30.4 (draw calls and CPU), then an iPhone and a mid-range Android to set the `auto` limits.

### 30.4 Next milestone: draw calls and CPU in the car world (2026-12-11, proposal, ARS-122)

Plan: `docs/reports/DRAWCALL_MILESTONE_PLAN_2026-12-11.md`. Built in Phase 3, except W3, W4 and W8; outcome in §30.5.

**Measured on the vivo** (72 car samples): car CPU per frame ≈ 14 ms fixed + 47 µs per draw. The rest of the page adds 7–9 ms. No resolution or MSAA setting changes this.

**Budget for 30 fps:** car CPU ≤ 20 ms p50 and ≤ 26 ms p95, which means:
- fixed cost ≤ 8 ms;
- at most 250 draws per frame (today 135–684 per chapter);
- triangles ≤ 3 M (provisional).

**Audit:** the car world already merges small pieces per material and cell, folds plain materials into palettes, instances repeated pieces in 250 m cells, and hides 2,346 pieces per film frame with the visibility table. The plan extends these:

| Item | Work |
|---|---|
| W0 | vivo CPU profile per chapter |
| W1 | sun shadow only when a caster moves |
| W2 | one `BatchedMesh` per static material (multi-draw) |
| W3 | texture families as in-memory texture arrays |
| W4 | visibility per item |
| W5 | less per-frame scene work |
| W6 | merged overview effects |
| W7 | fewer shader variants and smoother mirror capture |
| W8 | GPU-side culling, with LODs queued for the Blender team |

Each item has a switch and an ABBA run on the vivo. Every item except W7's mirror resolution and W8's distance culling must leave the pixels identical.

**Assets:** no original asset is modified. The texture arrays are built in memory. The only derived file is a new versioned visibility table (W4).

### 30.5 Phase 3 outcome: draw calls, CPU and stalls in the car world (2026-12-11, Mac and vivo measured, local)

Report: `docs/audit/2026-12-11-phase3/PHASE3_REPORT.md`. Rollback: `docs/audit/2026-12-11-phase3/ROLLBACK.md`.
- **Branch:** `perf/2026-12-11-phase3-drawcalls` (code `6c1e8bf`), from the Phase 2 candidate `e6fc4c8`.
- **State:** local; not merged, not deployed.

**Built** (each with a `?p3=-name` switch; `?p3=off` restores Phase 2):

| Item | Switch | Measured on the vivo (ABBA) |
|---|---|---|
| W5 | `freeze`, `pvsmemo` | with W1 `shadowidle`: car frame 35.3 → 31.7 ms mean; matrices 6.0 → 3.9 ms; walk + sort 11.4 → 9.5 ms |
| W1 | `shadowidle`, `shadowwalk` | shadow pass 2.0–2.7 ms → 0 in parked chapters; overview 42.5 → 34.5 ms |
| W3a | `onepalette` (phone presets) | car frame 28.5 → 26.3 ms; normal pass: car chapter 19.1 → 21.3 fps, frames over 50 ms 372 → 243; **not pixel-identical on phones**; kept by the owner, 2026-12-11 |
| W6 | `trailmerge` | overview draws 418 → 362 |
| W2 | `instmerge` | street draws −21 to −136 per chapter (overview 498 → 362); frame time unchanged within noise. Mirror captures (`6c1e8bf`, Mac): 5,781 → 3,337 draws at equal triangles; before the fix they drew 24 % more triangles |
| W7 | `ktenv`, `shadowdepth`, `desertwarm` | desert landing: program first uses 17 → 0; hand-off: wait at first use 2.0–3.0 s → 1.0–1.1 s |
| W7 | `rtwarm` | dropped (default off, `d27f82d`): on the Mac 28 → 0 programs first used inside a capture, but on the vivo it linked and used each render-target program in one step, ahead of the background compile: first-use waits 0.9–1.2 → 2.3 s, worst frame 0.7–1.05 → 1.8–1.9 s |
| W5 | `cellcull` | dropped (default off): it costs walk time in every chapter, and per-chapter switching cannot remove that cost |

**Consolidated vivo ABBA against the Phase 2 candidate** (A1 B1 B2 A2; Medium preset; diagnostics builds):

| Measure | Phase 2 | Phase 3 |
|---|---|---|
| car CPU per frame, fixed film frame | 33.6 ms | **22.4 ms** (−33 %) |
| car draws, checkpoints | 356 | 237 |
| car checkpoints | 19.4 fps | **24.3 fps** |
| whole story, normal pass | 23.5 fps, p95 72 ms | **26.0 fps, p95 55 ms** |
| car chapter, normal pass | 16.3 fps | **21.6 fps** |
| frames over 50 / 100 ms | 778 / 15 | 313 / 8 |
| long animation frames | 500 (3.9 s blocking) | 208 (1.2 s blocking) |

- **GPU time:** not measurable on the vivo; no timer query is exposed.
- **Scroll sync:** 0 ms in both phases.

**Against the 30 fps target:** not reached. EV 31 fps, garage and paid 26 fps, overview 19 fps.

**Against the W7 stall target** (nothing over 100 ms):
- **not met at the landing:** a ~0.47 s GPU-bound first frame, the same in both phases;
- **not met at the hand-off dwell:** worst frame 1.0–1.5 s → 0.7–1.05 s.

**Same build, Phase 3 on against all off** (`?p3=off`): whole story 23.7 → 27.8 fps, car chapter 16.4 → 21.0 fps.

**Desert → car cross-fade: not a regression; cause found** (report §5.4).
- **Cause:** Android moves Chrome's page thread between the vivo's fast (A76) and slow (A55) cores; the same frame costs ~15 ms on one and ~36 ms on the other, so the 1.5 s window runs at 15–30 fps from run to run.
- **Phases compared:** before the boundary, Phase 3 costs the same as Phase 2 behaviour on each kind of core; from the boundary on, it costs less. No switch was changed.
- **W9 `audiogate`** (`63f5f3b`), found in the same profile: until the first tap, the sound loops queued audio events the browser never drops (8.4 ms per frame after 3,000 frames). They now wait for the sound to run: whole story 30.9 → 32.1 fps, car chapter 21.1 → 22.4 fps on the vivo, nothing audible changes.
- **Final consolidated check** (vivo, against the Phase 2 candidate): whole story 29.7 → 31.2 fps, frames over 50 ms 483 → 354.

**Visual:**
- **Desktop Ultra:** identical to Phase 2, apart from one effect of the merged visibility table: 6 pixels of one distant detail in one desert frame.
- **Phones:** differ only through `onepalette`. Window frames: a coplanar order change. Distance-limited batches: culled by combined bounds, so they are drawn slightly further out. Largest difference 0.49 % of a frame (phone landscape).
- **Layout:** Arabic and English, every layout, identical; no DOM or CSS change.

**Integrity** (P3-M1 at `18c2538`, P3-M2 at `6c1e8bf`): all 2,376 protected files and all 68 Blender files are unchanged; the only derived file is `public/data/pvs-car.json`.

**Next** (measured, not started):
- the cross-fade on a slow core (~36 ms per frame, half of it the desert's 99 draws): the desert world has had none of the car's draw-call work yet;
- the desert landing's ~0.5 s first frame is GPU-bound;
- the sky's render-target program (0.45–0.48 s inside the first mirror face): link it in the car's compile step;
- the mirror capture's last face (cube mipmaps) takes 319 ms; changing it needs owner OK;
- a 1 s frame at P ≈ 0.21 from GSAP's scroll read after a DOM change, plus GC;
- W3 texture arrays, W4 visibility per item, W8 GPU-side culling.

### 30.6 Release candidate RC1 and the end of the optimisation milestone (2026-12-11, local)

Document: `docs/audit/2026-12-11-rc1/RELEASE_CANDIDATE.md`.

- **Owner decision 2026-12-11:** Phase 3 accepted, milestone closed; no further optimisation or benchmarking before the owner's visual review of the whole experience on desktop and phone.
- **Candidate:** `candidate/2026-12-11-rc1` = production `fc277ec` + Phase 2 (`e6fc4c8`) + Phase 3 with W9 (`a9e9376`) + the RC document. Local; not pushed, merged or deployed.
- **Review build:** `lan-rc1`, a normal export with no diagnostics, served on port 3200 (launch entry `lan-rc1`). The desktop keeps today's rules (Ultra).
- **Performance** (RC §3): every step was measured against its predecessor in the same session.
  - **Final same-session check against the Phase 2 candidate:** whole story 29.7 → 31.2 fps; main-thread blocking 2.6 → 0.4–1.0 s.
  - **End to end against Phase 0 (indicative, across sessions):** whole story about 18 → 31 fps, car chapters about 10 → 20–29 fps, worst frame 1,078 → 374–574 ms.
- **`onepalette` decided: kept on** (owner, 2026-12-11; phones only, ≤ 0.49 % of a frame). No code change; `?p3=-onepalette` still compares, and turning it off is one line.
- **Integrity at RC1:** 2,376 of 2,376 protected files and 68 of 68 Blender files unchanged; since production, the only changed file under `public/` is the derived `pvs-car.json`.

### 30.7 RC1 released to production (2026-12-11)

- **Owner approval:** RC1 approved for production on 2026-12-11.
- **Release:** merge commit `fdb71aa` on `main` (parents `fc277ec` and the candidate), tag `release-2026-12-11-rc1`, pushed as a fast-forward (no force). Pages run 48841365077 succeeded; `scripts/verify-deploy.mjs`: MATCH, live `fdb71aa`.
- **Rollback reference:** `fc277ec`. Whole release: `git revert -m 1 fdb71aa` on `main`, pushed with the owner's approval. Single changes: switch defaults (`docs/audit/2026-12-11-rc1/RELEASE_CANDIDATE.md` §6–7).
- **Pre-push gate:** RC document §7 — typecheck, lint, clean export, privacy scan, golden frames against a Studio build of `fc277ec`, and integrity (2,376 of 2,376; 68 of 68).

**Checked on the public site** (https://mokhtaruiux-cyber.github.io/arsann-website/, 2026-12-11, Mac, Chrome):

| Check | Result |
|---|---|
| Deployed build | `version.json` and the page's `arsann-build` meta = `fdb71aa`, `dirty: false`, built by the Pages run |
| All published scenes, English | Earth, landing, horse, car, paid, hardware, ticketless and EV all render (screenshots); no failed request; console: only three.js `Clock` deprecation notices |
| All published scenes, Arabic | `dir="rtl"`, `lang="ar"`; every chapter shows its Arabic label (٠١ … ٠٨); no failed request; no console error |
| Visibility table | `[pvs] on: 2346 pieces controlled`. Fallback: with the table answered as missing, `[pvs] no visibility table in this build`, and the car world renders through to EV |
| Desktop Ultra | no device benchmark (`pointer: coarse` false, no profile stored); car canvas at pixel ratio 1.5 (Ultra); the car draws 516 calls per frame with and without `?p3=-onepalette`, so `onepalette` is off on desktop |
| Governor (emulated phone, 375×812, Android, touch) | benchmark ran once (0.34 s, score 0.18, tier `legacy` = today's phone rules, below the weak-phone range 6–60); `?quality=medium` gives the car pixel ratio 0.848 (Medium 0.85) |
| `onepalette` on phones | car draws 383 calls per frame by default against 494 with `?p3=-onepalette`, so it is on for touch devices |
| No diagnostic interface | `?hud=1` shows nothing; the export contains none of the diagnostics or Studio code |

**Older public pages:** the seven "technical test routes" under `src/app/(tools)` (`/tools/`, `/scene01-test/`, `/scene01-compare/`, `/scene01-recon/`, `/scene01-scroll-test/`, `/scene01-visual-review/`, `/scene02-dive/`) are public, without `noindex`, since 2026-11-23. RC1 did not change them. Removing or hiding them is a separate owner decision.

## 31. Milestone ARS-124: remaining scenes on the approved engine (2026-12-11, in progress)

- **Branch:** `feature/remaining-scenes-engine-integration`, from `fdb71aa`. Development and testing only; no merge or deployment without the owner's final approval.
- **Scope:** fit the remaining scenes of the roadmap to the engine built in Phases 0–3. This is not another general optimisation cycle.
- **Inventory and matrix:** `docs/audit/2026-12-11-scenes/INTEGRATION_MATRIX.md`.
  - 09 Valet, 10 On-street and 11 Steam wash are built: they are later stages of the one car world, and their code is in `main`, switched off.
  - 12–17 are not built: 12, 13, 15 and 16 need Blender batches C and D (owner approval for any Blender work); 14 and 17 are web only and need their Figma frames and copy.
- **Main engineering item:** a new versioned visibility table for the longer car film. The table's fingerprint changes as soon as a later scene goes live; the old table is kept for rollback.
- **Baseline:** fresh asset and Blender checksums from the released `main`, in the milestone folder and in `~/ARSANN/_backups/2026-12-11-rc1-release/`.
- **Progress (2026-12-11):**
  - **09 Valet:** integrated on the branch. New versioned visibility table (`docs/audit/2026-12-11-scenes/PVS_TABLES.md`). Reference frames now keep their shots when the story grows. Pixel and golden checks are in `INTEGRATION_MATRIX.md` §5.
  - **For the owner:** Scene 09's new side street also shows in two earlier published shots (the Scene 04 overview and the view out of the Scene 07 garage).
  - **Generator fix:** the table generator could not see the W2 `instmerge` stand-ins. It now refuses to run with `instmerge` on, and tables are generated with `?p3=-instmerge`. Production is not affected.
  - **Known limitation (owner, 2026-12-11):** 1–22 isolated far-horizon pixels may differ from drawing everything; present since Phase 1.
- **Rules:**
  - each scene is its own reversible commit (`live: false` or a revert);
  - Blender files and approved GLBs stay read-only;
  - new golden references are added next to the approved ones, never replacing them.

## 32. ARS-125: loading, readiness and the vivo V30 Lite report (2026-12-11, investigation, local)

Report: `docs/audit/2026-12-11-loading/LOADING_REPORT.md`. Harness and the V30 Lite workflow: `docs/audit/2026-12-11-loading/harness/README.md`. (§31, the scene milestone, lives on `feature/remaining-scenes-engine-integration`.)

- **Trigger:** on a vivo V30 Lite the owner saw "Preparing the next scene" appear and disappear repeatedly between the Earth and the desert landing, and the city stuttered.
- **Finding (traced on production `fdb71aa`, phone emulation):** the message is gate oscillation, not reloading. The gate re-read the scroll position each frame; the controller's snap-back put the story exactly at the gate, so the message went off after every swipe and its 15 s timer restarted. Each scene file was downloaded once, no context was lost, nothing was rebuilt. The scene behind the gate was not ready because downloads were tied to mounting (desert model) or to the dive (car world); the link was idle for 9–11 s while the reader was on the Earth.
- **Corrections** on `investigate/2026-12-11-loading-streaming` (cut from `fdb71aa`), one commit each, new switch group `?p4=` (`?p4=off` = production behaviour):
  - `gatewait` (`fde3afb`): the wait at a gate is a state; the message shows after 350 ms and stays until the scene is ready, the reader goes back a third of a screen, or the waits add up to 15 s.
  - `lookahead` (`63134ed`): once the Earth is ready, a network-only queue downloads the next scenes' files in story order into the scene store; nothing is decoded or built early (ARS-103 unchanged); in-flight downloads are shared; the car's build asks for the later scenes' files at once.
  - `pvsearly` (`0463aa0`): the visibility table applies when all stages are built, not after the mirror captures.
- **Measured:** messages per visit 4/15/17 → 1/3/2 (slow read / back-and-forth / 4G fast), 0 at 4G reading pace; desert ready 7.2 s sooner on a slow link; car ready before the reader reaches the gate at 4G; repeated requests → 0; table on before the city at reading pace; Earth frames unchanged. `car-identity` 8/8 identical on desktop and phone views (`p4` on vs off). Integrity: 2,382/2,382 assets and 68/68 Blender files unchanged.
- **Compatible with Scenes 09–11:** checked on the local test branch `test/2026-12-11-loading-on-scenes` (scene branch + the three commits + the uncommitted full-world table): no gate message, no repeated request, table on before the car world (report §9). The full-world table's own residuals (table on vs off: phone 11/12 identical; desktop 6/12, ≤ 31 px, step ≤ 42/255) are slightly above the Scene 09 bound and go to the ARS-124 table step.
- **Open, needs the device** (`phone-diag.mjs` with the owner's phone paired): the V30 Lite's display rate (120 Hz pacing), its benchmark score and tier, and its city frame times with the corrections. Proposed but not implemented: a 60 fps render cap on phones above ~75 Hz, a second signal for the tier if the benchmark misjudges it, and an earlier car build for fast readers once the files are cached.
- **Status:** local only; not merged into the scene branch, `main` or deployed. Owner approval needed before the corrections are incorporated into `feature/remaining-scenes-engine-integration`.

## 38. ARS-143: Scene 12 "One operating system" (2026-12-13, batch C, local)

(§33–37 live on `investigate/2026-12-11-render-compat`; numbered 38 so the two branches merge without a clash.)

- **Owner choice (2026-12-13):** the approved city at night with a blue data layer: thin glowing lines along the streets our car drove and pulsing rings over each service site (garage paid parking, EV charging, hotel valet, on-street bays, steam wash). The four glass data panels are page UI. No extra real-time lights.
- **Blender (services work copy, owner-approved lane):** `scenes/scene-05-our-services/blender/scripts/a12_scene12_digital.py`, film frames 2750–3109 (360 frames) after Scene 11. Collection `23 | Scene 12 digital layer (Claude)`: `data path | <segment>` empties (our car's real route, sampled from its keys, 0.35 m above the road), `data ring | <site>` empties on the roof or ground over each site (ray cast through parked cars), `label | <site>` points 7 m above each ring, and `Services camera | scene 12`.
  - **Drive restored first:** the 2026-12-10 re-run of a07 had cleared our car's keys after frame 240 in the work copy (the published 09–11 exports were not affected). a08–a10 were run again (`ARS_DRY=1`, one session) and the work copy saved; frame-by-frame against the published exports: 0.0 m difference for our car and the cameras.
  - **Camera end pose fitted with the page camera model** (`carScene.ts`: the film keeps its height, 36 mm wide at 16:9, so phones see its middle). The first fit used Blender's film frame and put the rings under the heading and the cards on the page; the script now checks every site label against the page's UI bands (phone 375×812 with one row of cards; desktop 16:9, 16:10, 4:3) for the last 110 frames.
- **Export:** `export_car_web.py` exports `paths` and `rings` next to the labels (ARS_ONLY run); `public/models/scene12/` (scene.json.gz 19.6 KB; no geometry).
- **Page:**
  - `carFiles.ts` LATER_SCENES `digital` (labels from frame 205); `scenes.ts` `digital` live (400 vh).
  - Night is a lighting state of the page (`carScene.ts`): exposure, environment, hemisphere, sun, fog and the sky-lit materials' env intensity ease to night over frames 40–170 of the scene, with a vertex-coloured night dome. Only uniforms change, nothing recompiles; at night 0 nothing is touched, so Scenes 04–11 are unchanged.
  - Data layer (`dataLayer.ts`): constant-screen-width ribbons (the gold light-trail technique in blue), one draw for the lines and one for the rings; the route draws in film order and pulses run along it.
  - Copy and cards (`scene05.ts` SCENE12, `Scene03Content.tsx`, `site.css`): head, sub, 4 cards × 2 faces. Arabic drafted, awaits owner/PM review. Screens narrower than 3:2 (phones, tablets, 4:3 laptops) show one row of cards (2 cards × 2 faces) so the rings and labels have room; the cards grow to their taller face (extra padding, owner 2026-12-13).
  - **Riyal sign (owner, 2026-12-13):** "|" in a card value is drawn with the owner's IcoMoon riyal font (`public/fonts/ArsannRiyal-icomoon.ttf`, unicode-range U+007C, class `.riyal`), to the left of the amount in both languages.
  - Scene 12 labels have a preferred side and take the other side when theirs is taken; labels of Scenes 04–11 keep the earlier rule.
- **Checked on the page (dev server):** at the scene's end all five site labels show at 1440×900 and 1024×768 (desktop), on a 375×812 phone, and in Arabic on the phone; no console errors. Blender checks: hand-off from Scene 11 0.011 m / 0.02°, no camera collisions, every label inside the page's UI bands for the last 110 frames (BAD COUNT 0).
- **Scenes 04–11 unchanged** (`car-identity`, every car checkpoint, against the "before" build of `c55afac`, table off): 12/12 identical on desktop and phone. A first run showed 46 px on a parked car's mirror in 07: the garage mirror was captured at the film's last frame, which Scene 12 moved; it is now captured at the drive's last frame as before (`carScene.ts`).
- **Visibility table regenerated** (`public/data/pvs-car.json`, procedure in `docs/audit/2026-12-11-scenes/PVS_TABLES.md`): variants `59d7910d` (desktop, `-onepalette`) and `9ac3d22f` (phone presets), 6,217 samples, merged with the previous table so its versions `9d8891d`/`7f10d82d` still match if Scene 12 is switched off. Table on vs off: desktop 7/14 identical (≤ 24 isolated px, step ≤ 35/255), phone 13/14 (≤ 10 px), inside the ARS-137 bound.
- **Blender integrity:** 66/68 files unchanged; only the services work copy and its backup changed (`~/ARSANN/_backups/2026-12-13-batch-c/blender_checksums_after_scene12.sha256`).
- **Owner review needed:** the night look and timing, the card copy and numbers (illustrative), the Arabic wording, and the one-row cards on narrow screens.

## 39. ARS-144: Scene 13 "The city in your hand" (2026-12-13, batch C, local)

- **Owner choices (2026-12-13):** the app picks **our garage, Al Andalus Tower · P2** (where our car parked in Scene 05) and the camera flies there from the night overview; the phone's top line reads **Riyadh · 21:40** (our landing city, at night) instead of the reference's "Jeddah · 14:02".
- **Blender (services work copy, owner-approved lane):** `scenes/scene-05-our-services/blender/scripts/a13_scene13_app.py`, film frames 3110–3469 (360 frames) after Scene 12. Collection `24 | Scene 13 app (Claude)`: `Services camera | scene 13` and one label point, `label | Al Andalus Tower P2`, on the entrance canopy where Scene 12's paid-parking ring sits. The camera leans toward the garage while the phone picks it (frames 0–100), passes over the Terrace Suites tower above 140 m, dives north of it and ends level on the entry lane at 3.2 m, looking under the canopy into the lit garage.
  - Checks in the script: hand-off from Scene 12 0.003 m / 0.0°; no camera path through geometry, nothing within 0.6 m below or 2.5 m beside the lens in the low part; the label inside the page's free bands with the page camera model (desktop 16:9, 16:10, 4:3 from frame 110, clear of the phone mock-up; phone 375×812 from frame 255, after the mock-up leaves). BAD COUNT 0, then saved with a backup.
- **Export:** `public/models/scene13/` (scene.json.gz 17 KB; 360 frames, 1 label, no geometry, no paths or rings: the data layer is Scene 12's).
- **Page:**
  - `carFiles.ts` LATER_SCENES `app` (label from frame 110, near 900); `scenes.ts` `app` live (350 vh). Scene 12's site labels get `labelTo: 360` and fade over Scene 13's first 12 frames (they were seen from 900 m and would otherwise stay on); Scene 12's own frames are unchanged.
  - Night stays (the night state is held after Scene 12). The data layer stays; from frame 40 every ring but the paid-parking ring over P2 dims to a quarter (`dataLayer.update` focus), so the chosen garage's ring is the one that pulses. The route line runs down the entry lane into the garage at street level.
  - Copy (`scene05.ts` SCENE13, `Scene03Content.tsx`): "The city in your hand." and "Find. Enter. Pay. Request. Charge." from the reference. Scene 12's heading, sub and cards fade out as Scene 13 starts.
  - **Phone mock-up** (page UI, like the Scene 12 cards; `.s13-phone` in `site.css`): Riyadh · 21:40, Nearby (Al Andalus Tower · P2 118, Mall car park · L1 236, The Hotel · Valet 38, King Abdulaziz Rd · Street 3), Navigate, Request valet, tabs Find / Pay / Charge / History. The first row is chosen at 18 % of the scene and Navigate pressed at 24 %, as the camera starts to fly. Desktop: on the right in both languages (the copy is on the left), for the whole scene. Phones: top centre under the header, leaving at 60–68 % so the garage label has the screen.
  - Label "Al Andalus Tower · P2" (`Scene04CarLive.tsx`): prefers the left side; on phones the level drops to a second line (`.s04-l2`), and a label with a preferred side whose two sides both overflow takes the side with more room. The phone mock-up is a no-label zone.
  - Checkpoints: bench `app-fly` (0.55), `app` (0.95); reference frame `app-garage` (0.95).
- **Checked on the page (dev server):** 1024×768 and 1440×900 (EN, AR), 375×812 phone (EN, AR) at the pick, the dive and street level: the phone, copy and label clear of each other and inside the screen; no console errors.
- **Scenes 04–12 unchanged** (`car-identity`, every car checkpoint, against the Scene 12 build `8133a8e`, table off): 14/14 identical on desktop and on phone, including Scene 12's two checkpoints.
- **Visibility table regenerated** (`public/data/pvs-car.json`, procedure in `docs/audit/2026-12-11-scenes/PVS_TABLES.md`): variants `e72a9cd9` (desktop, `-onepalette`) and `879f6d8e` (phone presets), 6,937 samples (film frames 0–3468), 2,905 ids, merged with the Scene 12 table so its versions `59d7910d`/`9ac3d22f` (and `9d8891d`/`7f10d82d`) still match if Scene 13 is switched off. SHA-256 `9d969514…`, 439,083 bytes (111,710 gzipped). Table on vs off: desktop 8/16 identical (≤ 24 isolated px, step ≤ 42/255; Scene 13: `app` 17 px, step 13), phone 15/16 (`handoff-desert-car` 10 px), inside the ARS-137 bound.
  - Noise note: with the table off, Scene 13's `app-fly` frame differs by 19 px at 1/255 between the build before and after the table change (same code chunks, the table is not loaded with `-pvs`); a repeat on the same build is identical. Rounding-level, Scene 13 only.
- **Blender integrity:** 66/68 files unchanged against the after-Scene-12 list; only the services work copy (`6327a863…`) and its backup (`8ab8dc87…`, the Scene 12 state) changed (`~/ARSANN/_backups/2026-12-13-batch-c/blender_checksums_after_scene13.sha256`).
- **Owner review needed:** the flight and its timing; the phone mock-up's look and placement (on desktop it covers the "ARSANN Smart Parking" sign at street level); the app's names and numbers (from the reference, illustrative); the Arabic wording; whether to add the reference's 8-item feature list (Find parking, Navigate, Enter, Pay, Request valet vehicle, Manage sessions, EV charging, Receipts · history), which is not on the page.

## 40. ARS-145: Scene 14 "Across the Kingdom" (2026-12-14, batch C, local)

- **Owner choices (2026-12-14):**
  - Look: **the Kingdom at night** on our Scene 01 Earth. Only the sun's direction changes. The gold border, the 8 city labels and the gold arcs stay.
  - Transition: **through the dark to the Earth.** Scene 13's garage fades to the night sky, then the Earth comes up over the Kingdom with a slow pull-back.
  - Counters: **the reference figures** 100+, 10M+, 8 and 24/7, to be confirmed.
- **No Blender work, no new asset.** The Earth canvas has stayed mounted (paused) since the dive, so Scene 14 only makes it draw again. The car film ends with Scene 13, so the visibility table is unchanged.
- **Page:**
  - **`lib/scene01/scale.ts` (new)** holds Scene 14's timings. The dark layer goes from 0 to 1 over 0–0.10 and lifts over 0.10–0.22. The city labels return over 0.14–0.26. The Earth canvas wakes at 0.06, under the car, so the two renderers overlap only for 0.04 of the scene (12 vh).
    - The Earth renders Scene 01's progress 0.855 (the Kingdom close-up) and pulls back to 0.80 ("Every place, connected"), so the border, markers and arcs are Scene 01's own.
    - It exports `earthProgress` and `earthNight`. With Scene 14 at 0 they return Scene 01's progress and 0, so Scene 01 reads exactly what it read before.
  - **`EarthScene.tsx`, night.** With `nightRef` > 0 the shared `uSunDir` moves to the far side of the globe from Arabia (lon 44°, lat 23.5°).
    - It sits 41° short of straight behind, toward where the day sun stood. The Kingdom is dark, its real city lights (the NIGHT layer) glow, and a thin lit crescent stays at the limb.
    - At night the Earth surface uses a separate program, `EARTH_NIGHT_FRAG` (`shaders.ts`). It is the Earth shader with the shadow side's "daylight fill" scaled by `uNightFill` (0.3 at night) and shares every uniform with the day material.
      - Scene 01's program is the committed text, byte for byte. A first version with the uniform inside the day shader moved 5–29 pixels per frame by 1/255 (compiler rounding), so it was split out.
      - The night program is built once after the Earth is ready, off the critical path, so the first night frame doesn't wait on a shader link.
    - The opening's warm sun glow in the composer is off at night.
    - At 0 the approved day sun is restored exactly (`sunDay`).
  - **`Scene01Experience.tsx`:** the Earth canvas is unpaused from Scene 14's wake point, with `progressRef={earthProgress}` and `nightRef={earthNight}`. Once the car has gone (`carGone`, Scene 14 ≥ 0.10), the deserts stay hidden and don't render. `data-s14` lets the city labels come back (`--labels-o`).
  - **`Scene04CarLive.tsx`:** the car hides once the dark layer covers it. That also clears `data-car-cover`, so the car stops drawing. Its labels fade into the dark with the garage.
  - **`Scene03Content.tsx` + `scene05.ts` SCENE14:**
    - The dark layer is `.s14-dark` (#03050c), above the car and below the text. Scene 13's heading, sub and phone fade out over Scene 14's first 4 %.
    - Eyebrow "14 — SCALE" / "١٤ — الانتشار"; heading "Across the Kingdom." / "في أنحاء المملكة.". The heading is from the reference and is also Scene 01's 65 % line.
    - Four counters count up in turn from 0.34 (Arabic-Indic digits in Arabic): 100+ Locations, 10M+ Vehicle interactions a year, 8 Saudi cities, and 24/7 Operations, which is shown whole and not counted. The screen-reader text is the final value.
    - Desktop: one row under the heading. Phone: two by two.
  - **`SceneLabels.tsx`** follows `earthProgress`, and the Scene 14 text is a no-label zone. `scenes.ts`: `scale` is live (300 vh).
  - Checkpoints: bench `scale` (0.7, Earth renderer); reference frame `scale-night` (0.9).
- **Checked on the page (dev server):**
  - 800×600 desktop (EN) at Scene 14's 0.05 (garage half dark), 0.17 (the Earth coming out of the dark) and 0.7 (night Kingdom, 8 labels, arcs, counters at 100+ / 10M+ / 8 / 24/7). 375×812 phone (AR) at 0.7: two-by-two counters in Arabic-Indic digits, the city labels clear of the text.
  - Scroll back to Scene 13: the car, the phone and the garage label return and the dark layer is off. Scroll back to Scene 01: the day Earth, sun restored.
  - No console errors from this change.
- **Scene 01 unchanged** (Studio builds, ambient clock frozen, Scene 01 progress 0.3, 0.5, 0.62, 0.7, 0.75, 0.8, 0.84, 0.855 and 0.9, before = `e73a136`):
  - Phone: 9/9 identical. Desktop: 8/9 identical.
  - Desktop 0.9 (cloud cover) differs by 6,878 px at up to 16/255. The before build differs from itself on a repeat by the same amount (6,878 px, 16/255), so this is that frame's run-to-run noise.
  - The golden harness's `earth-arcs` and `earth-network` frames now land in the horse and car scenes (they are mapped from the RC1 layout). There, the before build differs from itself by up to 18.6 %, so they were replaced by the direct Scene 01 positions above.
- **Scenes 04–13 unchanged** (`car-identity`, every car checkpoint, against the Scene 13 build, table off): 16/16 identical on desktop and on phone, including Scene 13's `app-fly` and `app`. The visibility table is unchanged (Scene 14 adds no car frames).
- **Frame time** (diagnostics build, desktop 1512×982 @2×, uncapped):
  - `scale`: p50 4.7 ms, p95 19.4 ms, no frame over 33 ms. Only the Earth draws (GPU p50 7.9 ms); the car and desert draw nothing.
  - Scene 01's `earth-cities` is p50 4.0 / p95 19.2 ms (GPU 7.8 ms); Scene 13's `app` is p50 5.7 / p95 8.2 ms.
- **Blender integrity:** 68/68 files unchanged against `~/ARSANN/_backups/2026-12-13-batch-c/blender_checksums_after_scene13.sha256`.
- **Owner review needed:**
  - The counter figures (from the reference, "to confirm").
  - The Arabic eyebrow and heading.
  - The heading repeats Scene 01's 65 % line ("Across the Kingdom.").
  - The dark hand-over's length (10 % of the scene in, 12 % out) and the pull-back.
  - Sound: the car and city layer (`lib/sound/carLayer.ts`) stays on after the car scene, so Scene 13's garage ambience carries on over the Earth. It is unchanged here; a fade-out with the dark (or a quiet space bed) is a choice for the owner.

## 41. ARS-146: Scene 15 "Sectors" (2026-12-14, batch D, local)

- **Owner choices (2026-12-14):**
  - Placement: **existing buildings, in route order.** The camera goes south to north up the boulevard, and the cards follow the route, not the reference order:
    1. Entertainment: the park at the south end of the boulevard (-88, -290)
    2. Business districts: Desert Edge Financial Tower (-90, -125)
    3. Public parking: our garage, Al Andalus Tower P2 (the parking deck, 98, -12)
    4. Healthcare: the hospital with the helipad (-80, 8)
    5. Residential: Garden Court Residences (-125, 52)
    6. Hospitality: Scene 09's valet hotel (72, 143)
    7. Retail: Kingdom Centre (the mall podium, 0, 266)
    8. Events: the square north of Kingdom Centre (0, 405)
  - Hand-over: **through the dark, from above.** The Earth goes dark, then the city comes up out of the dark, seen from high above, and the camera settles toward the first stop.
  - Camera: **glide and pause, high view.** A high three-quarter view glides up the boulevard and slows over each place. Each place gets a gold label and a sector card (counter 01 / 08 and a dash row; copy from the reference).
  - Light: **the day look of Scenes 04–11.** The night of Scenes 12–14 lifts; there is no new lighting state.
- **Blender (services work copy, owner-approved lane):** `scenes/scene-05-our-services/blender/scripts/a15_scene15_sectors.py`, film frames 3470–4019 (550 frames) after Scene 13. Scene 14 adds no film frames.
  - Collection `25 | Scene 15 sectors (Claude)`: `Services camera | scene 15` and 8 label points, `label | <sector>`. Each point sits a few metres above the first surface seen from the sky at its place: a tree in the park, the tower's elevator penthouse, our garage's top deck (`Parking deck slab.003`), the roof of the helipad building (its penthouse is named `Boulevard retail west | elevator penthouse` in the city file), Garden Court's penthouse, the hotel's limestone podium, Kingdom Centre's podium coping, and the road surface north of Kingdom Centre (`Horizon connector boulevard`).
  - Each label carries its own film window (`f0`/`f1`, film frames into the scene: from 28 frames before its stop to 28 after; Events to the end).
  - Camera: a 70-frame descent from 820 m above the south of the city to the first stop, then 60 frames per stop. The path is a Catmull-Rom curve through one pose per stop: 150 m south of the place, 160 m up, lens 24 mm. Retail is seen from the south-east at 175 m (lens 22 mm) and Events from the east at 200 m. Between stops the camera creeps through the stop for 12 frames on each side, then glides (smootherstep) to the next.
  - Checks, all passed (0 problems): no move through geometry, nothing within 25 m of the lens in any axis direction (lowest clearance below the camera 84.6 m), and every label, ±16 frames around its stop, on screen, clear of the page header, outside the card (bottom left) and not hidden behind a building. The check uses the page camera model on 16:9, 16:10, 4:3 and a 375×812 phone.
  - Dry run first (no save). The save ran with the backup first: work copy `9e8a14c5…`, backup `6327a863…` (the state after Scene 13). Stills of every stop were rendered from an unsaved copy in memory.
- **Export:** `export_car_web.py` now writes a label's `f0`/`f1` when the empty has them (ARS_ONLY run, never saves). `public/models/scene15/` (scene.json.gz 24.6 KB; 550 frames, 8 labels, no geometry).
- **Page:**
  - **`lib/scene01/scale.ts`:** `sectors` progress and `SECTORS` timings. The dark comes over the Earth over Scene 15's 0–0.03, then the car film shows under it (`carGone` is false again, `earthOn` pauses the Earth) and the dark lifts over 0.035–0.08 (film frames ~18–43, while the camera is still high). With Scene 15 at 0, `carGone`, `darkness` and the Earth read exactly as in Scene 14.
  - **`carScene.ts`:** in Scene 15's frames the night is 0 (the approved day values, exactly) and the data layer is hidden, also while the Studio clock is frozen. A label with its own window is shown only then.
  - **`carFiles.ts`:** `sectors` → `/models/scene15/` (labels fade from 900 m). Scene 13's garage label gets `labelTo: 360` (Scene 13's length), so it ends with Scene 13 and nothing changes inside Scene 13.
  - **`Scene01Experience.tsx`:** the Earth draws until Scene 15's dark covers it, then pauses again. The city names go into the dark with it. The deserts stay hidden through Scene 15 (the car covers the screen).
  - **`Scene04CarLive.tsx`:** the car shows again from the cut; the sector labels (8 entries, Arabic drafted) come out of the dark with the city; the card is a no-label zone.
  - **`Scene03Content.tsx` + `scene05.ts` SCENE15:**
    - Scene 14's heading and counters fade into the dark over Scene 15's 0–0.03.
    - The card (bottom left): eyebrow "15 — SECTORS" / "١٥ — القطاعات", the counter "01 / 08" (Arabic "١ / ٨": the Arabic-Indic zero is a dot), a row of 8 dashes with the current one in gold, the sector name as the heading and its line below.
    - The card follows the film frame, so it changes with the camera: the eyebrow, counter and first card come in over film frames 46–58; each card goes over the 8 frames before the midpoint between two stops and the next comes in over the 8 after it.
    - Sector names and lines are the reference's; no heading of our own. Arabic is drafted.
  - **`scenes.ts`:** `sectors` is live (500 vh). Checkpoints: bench `sectors-high` (0.09, the whole city from high above) and `sectors` (0.784, Retail); reference frame `sectors-health` (0.457, card 04 / 08).
- **Visibility table regenerated** (`public/data/pvs-car.json`, procedure in `docs/audit/2026-12-11-scenes/PVS_TABLES.md`):
  - New variants: `85d051ea` (desktop, `-onepalette`) and `6ace83ac` (phone presets). 8,037 samples (film frames 0–4018), 3,035 ids.
  - Merged with the Scene 13 table (`9d969514…`), so its versions `e72a9cd9`/`879f6d8e` (and the earlier `59d7910d`/`9ac3d22f`, `9d8891d`/`7f10d82d`) still match if Scene 15 is switched off.
  - SHA-256 `8b4ef337…`, 525,267 bytes (129,761 gzipped; was 439,083 / 111,717).
  - Table on vs off (`car-identity`, diagnostics build): desktop 8/18 identical, the rest isolated pixels (≤ 24 px, step ≤ 42/255, the known limit in `PVS_TABLES.md` §4); phone 16/18 identical (the hand-off 10 px at ≤ 10/255, and `app-fly`'s run-to-run noise below).
- **Checked on the page (dev server):**
  - 800×600 desktop (EN): Scene 15 at 0.015 (the Earth going dark, Scene 14's text fading), 0.05 (dark), 0.065 (the whole city from high above), 0.09 and 0.13 (Entertainment, label on the park, card 01 / 08), 0.457 (Healthcare, label on the hospital roof, card 04 / 08), 0.784 (Retail, label on the Kingdom Centre podium) and 0.9 (Events).
  - 1280×720 desktop (EN) at 0.238 (Business districts, label on the tower's penthouse), 0.565 (Residential, Garden Court) and 0.674 (Hospitality, the hotel's podium).
  - 375×812 phone (AR) at 0.336: Public parking, label on our garage's deck clear of the card, Arabic card.
  - Scroll back: Scene 14 shows the Earth (car hidden, Earth canvas drawing, city names back); Scene 13 shows the night garage (exposure 1.2), the data layer and its label.
- **Scenes 04–13 unchanged** (`car-identity`, every car checkpoint, table off, against the Scene 14 build `s14-after`): 15/16 identical on desktop and on phone.
  - The one difference is Scene 13's `app-fly` (film frame 3306 in both builds): desktop 4 px at 1/255, phone 10 px at 2/255.
  - It is run-to-run noise, not this change: on the phone the before build and the after build with the table are identical there, while the after build's table-off run differs from both by the same 10 px. Scene 13 recorded the same 1/255 effect on this frame (§39).
- **Scene 01 and Scene 14 unchanged** (Studio builds `s14-studio` vs `s15-studio`, ambient clock frozen):
  - Scene 01 at progress 0.3, 0.5, 0.62, 0.7, 0.75, 0.8, 0.84, 0.855 and 0.9: the globe is identical in every frame on desktop and phone.
    - Phone 0.5 (120 px, 9/255) and 0.8 (11,249 px, 9/255) differ by the same amounts between two runs of the before build.
    - The 0.9 frame differs only in page text (header, heading, ticks; up to 246/255). Scene 01's 0.9 is exactly where the header switches between its space and day colours (`scene01Progress > 0.9`). The test reaches it through `splits()[0]`, which changes when the story gets longer, so rounding lands on either side.
    - Desktop 0.3 differs by 60 px (7/255) in the header's right-hand buttons only.
  - Scene 14 at 0.05, 0.17, 0.4, 0.7, 0.9 and 0.999: every Earth frame is identical on desktop and phone.
    - 0.17 desktop (99 px, header) is the before build's own run-to-run difference.
    - 0.05 differs by 96 px on desktop and 10 px on phone (≤ 7/255) in Scene 13's garage, which is still visible there. That Studio build was made before the new table, so its car draws without culling, while the before build culls with Scene 13's table: the table's known residual.
- **Frame time** (diagnostics build, desktop 1512×982 @2×, uncapped, every checkpoint, against the Scene 14 run):
  - `sectors-high` (the whole city from high above): p50 6.6 ms, p95 9.8 ms, no frame over 33 ms; car only, GPU p50 9.9 ms, 485 draw calls.
  - `sectors` (Retail): p50 5.1 / p95 6.4 ms, none over 33 ms; GPU p50 7.9 ms, 255 draw calls.
  - Every other checkpoint is within run-to-run variation of the Scene 14 run (`app` p50 5.9 / p95 8.5; `scale` p50 4.0 / p95 19.5).
  - `landing-madinah` (the car world builds in the background during the landing) has a few long frames in both builds: maximum 129–141 ms in two Scene 14 runs, 92–173 ms in three Scene 15 runs. They were there before this change and aren't made worse by it.
- **Blender integrity:** 66/68 files unchanged against `~/ARSANN/_backups/2026-12-13-batch-c/blender_checksums_after_scene14.sha256`. Only the services work copy (`9e8a14c5…`) and its backup (`6327a863…`, the Scene 13 state) changed (`blender_checksums_after_scene15.sha256`).
- **Owner review needed:**
  - The route order and the eight places, especially Events: the point north of Kingdom Centre is on a wide paved road (`Horizon connector boulevard`), with no event dressing and no plaza object of its own.
  - Card layout: the sector name is the heading and the reference line sits below it. The reference may set it the other way round.
  - The Arabic eyebrow, names, lines and labels; the Arabic counter without a leading zero.
  - The hand-over's length (3 % of the scene into the dark, lift over 3.5–8 %).
  - The 500 vh length (550 frames, about 0.9 vh per frame, close to Scene 13's density).
  - Sound: the car and city layer carries on through Scene 14 and into Scene 15 (unchanged, as noted for Scene 14).

## 42. ARS-147: Scene 16 "The corridor" (2026-12-15, batch D, local)

- **Owner choices (2026-12-14):**
  - Road: **a new corridor from the south.** A straight four-lane road with lamps runs north out of the sand into our boulevard, and the filler houses are cleared about 150 m either side, so it reads as desert with Kingdom Centre ahead. Scene 17's final card stays on this road.
  - Light: **dusk**, a new page lighting state between our day and night, built like Scene 12's night (shader values only).
  - Copy: **the orchestrate line.** The heading is "We don't just manage parking. We orchestrate arrival." (from the reference, not used before). "ARSANN — Saudi Arabia." and the buttons go on Scene 17's final card.
  - Camera: **through the dark, then up the road.** Fade through the dark as in Scenes 14 and 15, open low on the corridor, and move north at driving height toward the skyline, ending where Scene 17's card will sit.
- **Blender (services work copy, owner-approved lane):** `scenes/scene-05-our-services/blender/scripts/a16_scene16_corridor.py`, film frames 4020–4349 (330 frames) after Scene 15.
  - Collection `26 | Scene 16 corridor (Claude)`. Four new objects, each with `hide_render`/`hide_viewport` keys: hidden in every frame before the cut, so Scenes 04–15 are unchanged.
    - `Corridor | road deck`: asphalt from y = -2400 to the boulevard's south end (-340), 24 m wide, widening to the boulevard's 44 m over its last 120 m. Sand shoulders slope 3.2 m out and down below the ground.
    - `Corridor | lane markings`: yellow inner edges, a white 4 m / 8 m lane line and white outer edges on each carriageway.
    - `Corridor | median barrier`: a concrete safety-shape barrier, 0.82 m high.
    - `Corridor | street lamps`: 85 copies of the city's own `T lamp post`, both sides every 45 m, staggered (3,060 triangles).
    - All in the city's existing materials (`Warm charcoal road asphalt`, `T desert`, `Thermoplastic road markings | ivory`, `Kerb yellow`, `Pearl precast concrete | fine aggregate`, `T pole`, `T lamp`).
  - `clear | corridor`: a box 300 m wide (|x| < 150) from y = -2500 to -400, whose `f0` (14, the cut) is the film frame from which the page clears the city's filler inside it: houses, far cars and far-city boxes. **The file keeps the filler**, since it is part of every earlier scene. The page and the Scene 16 render script apply the box. Opening Scene 16 in Blender therefore shows the filler standing on the road; that is expected.
  - Camera `Services camera | scene 16`:
    - Frames 0–13 hold Scene 15's last view, while the page goes dark over it.
    - From frame 14 (the cut) the camera is in the northbound outer lane (x = 6.7 m), 1.9 m up at y = -1050. It moves 370 m north to y = -680 and rises to 2.3 m: full speed to the middle, then an eased stop.
    - It looks straight up the road (lens 26 mm), so the vanishing point and Kingdom Centre sit at the centre of the picture.
    - The first try, in the inner lane at x = 3 m, made the median barrier fill the lower left of the picture, under the heading.
  - Checks, all passed (0 problems), with the clearing box applied to the rays:
    - nothing in the camera's way between frames;
    - nothing within 6 m of the lens except the road below;
    - the camera over the road deck in every road frame;
    - Kingdom Centre's top and middle on screen and not hidden on 16:9, 16:10, 4:3 and a 375×812 phone, and clear of the header and of the heading (bottom left).
  - Stills were rendered from an unsaved copy in memory with the box applied. The save ran with the backup first: work copy `b367d028…`, backup `9e8a14c5…` (the state after Scene 15).
- **Export:** `export_car_web.py` now writes `clears` (centre, half size, `f0`) from `clear | …` empties (an `ARS_ONLY` run, which never saves). `public/models/scene16/` (scene.json.gz 5.6 KB; 330 frames, 7 geometries, 4 visibility tracks that switch on at frame 14, one clearing box). Every other visibility track continues the end of Scene 15 unchanged.
- **Page:**
  - **`lib/scene01/scale.ts`:** `corridor` progress and `CORRIDOR` timings. The dark comes over Scene 15's last view over 0–0.03 (film frames ~0–9). The cut to the road is film frame 14 (≈ 0.045), inside the dark. The dark lifts over 0.05–0.1 (frames ~16–32). With Scene 16 at 0, `darkness` reads exactly as before.
  - **`carScene.ts`:**
    - **Clearing:** from the clearing box's frame, every instanced static piece of the city inside the box (houses, far cars, far-city boxes) collapses to zero size. It comes back when scrolling up past the cut; this is done once per change.
    - **Merged pieces:** small pieces that are merged into shared geometry (the houses' roofs, first seen floating over the road) now go into a batch of their own when they lie inside a clearing box (`bakeCore.ts` `batchKey`, the same key in the decode worker and on the main thread). That batch is switched off from the cut. Without a box, every batch key is exactly as before. Before the cut the same triangles draw from that extra batch, so earlier scenes look the same.
    - **Dusk:** from the cut, the light values take a `DUSK` table: sun 28 % of the day's, warm (1, 0.48, 0.24); hemisphere 43 %; environment 45 %; warm fog from 180 to 3,400 m.
    - **Dusk sky:** a dusk dome over the day sky. It is see-through at the horizon, so the day sky's warm glow shows there; mauve low down, a deep blue-violet from about 15° up, and an orange glow low in the west. The lamps' own glow reads at this light.
    - The mirrors still capture the day; dusk 0 leaves everything as before.
  - **`carFiles.ts`:** `corridor` → `/models/scene16/`.
  - **`Scene03Content.tsx` + `scene05.ts` SCENE16:**
    - Scene 15's card goes into the dark with its view.
    - The eyebrow "16 — THE CORRIDOR" / "١٦ — الممر" and the heading come in over film frames 60–84, once the road is out of the dark and moving, and stay to the end.
    - The heading is the reference's line; the Arabic "لا ندير المواقف فحسب، بل ننسّق الوصول." is drafted.
  - **`scenes.ts`:** `corridor` is live (300 vh). Checkpoints: bench `corridor` (0.6, the road at dusk) and reference frame `corridor-end` (0.995, the last view).
- **Visibility table regenerated** (`public/data/pvs-car.json`, procedure in `docs/audit/2026-12-11-scenes/PVS_TABLES.md`):
  - New variants: `2f1d1029` (desktop, `-onepalette`) and `2ea96a7e` (phone presets). 8,697 samples (film frames 0–4348), 3,296 ids. The extra ids are the new `…|clear N` batches.
  - Merged with the Scene 15 table (`8b4ef337…`), so its versions `85d051ea`/`6ace83ac` and every earlier pair still match if Scene 16 is switched off.
  - SHA-256 `c115cd71…`, 659,515 bytes (155,373 gzipped; was 525,267 / 129,761).
- **Checked on the page (dev server):**
  - 1280×720 desktop (EN):
    - Scene 16 at 0.001, 0.015 and 0.03–0.05: Scene 15's last view, then dark. Film frames 4018 → 4034; fully dark from 0.03 to 0.05, so the cut at frame 4033 is never seen.
    - 0.075: the dark lifting off the road at dusk.
    - 0.1, 0.2 and 0.6: the heading rising in, then the road with the heading.
    - 0.999: the last view, Kingdom Centre ahead.
  - 375×812 phone (AR) at 0.999: Kingdom Centre centred above the Arabic heading.
  - Scroll back to Scene 15's high view: the day look (fog, exposure), the houses back, no road and no dusk sky.
- **Scene 01 and Scene 14 unchanged** (Studio builds `s15-studio` vs `s16-studio`, ambient clock frozen):
  - Scene 01 at progress 0.3, 0.5, 0.62, 0.7, 0.75, 0.8, 0.84 and 0.855: identical on desktop and phone. At 0.9 only the page text differs (header, heading, ticks; the globe is identical). That frame sits on the header's colour switch, as recorded in §41.
  - Scene 14 at 0.05, 0.17, 0.4, 0.7, 0.9 and 0.999: every Earth frame identical on desktop and phone.
- **Scenes 04–15 unchanged** (`car-identity`, every car checkpoint, table off, against the Scene 15 build `s15-after`): desktop 15/18 and phone 16/18 identical.
  - `sectors-high` (Scene 15's glide from high above) lands on film frame 3518 in the old build and 3517 in the new one: the story is longer, so the checkpoint's progress rounds to the frame before, where the camera has moved. At frame 3518 in both builds, desktop is identical.
  - The rest are isolated single pixels: phone `sectors-high` at frame 3518, 24 px at ≤ 13/255; phone `hardware`, 7 px at ≤ 27/255; desktop `valet-podium`, 2 px at 11/255; desktop `app-fly`, 4 px at 1/255 (Scene 13's known noise).
  - The old build gives the same pixels twice, so these come from the change. The city's pieces inside the clearing box now draw in batches of their own, and the changed draw order flips a few pixels where coplanar faces meet. They stay within the visibility table's known residual (`PVS_TABLES.md` §4).
- **Table on vs off** (`car-identity`, the new build): desktop 8/19 identical, phone 17/19. The rest are isolated pixels of the known kind: up to 33 px, mostly ≤ 42/255. The new `corridor` checkpoint differs by 16 px on desktop and 19 px on phone, at up to 55/255. They are slivers of far city pieces on the horizon right of Kingdom Centre, sampled out by the table. The step is a little above the previous maximum (42/255), but the size and kind are the same.
- **Frame time** (diagnostics build, desktop 1512×982 @2×, uncapped, every checkpoint, two runs of each build alternating with the Scene 15 build):
  - `corridor` (the road at dusk): p50 3.5–3.7 ms, p95 21.3 ms, no frame over 33 ms; car only, GPU p50 6.2 ms, 458 draw calls.
  - Every other checkpoint is within run-to-run variation of the Scene 15 build. `landing-madinah` keeps its known long frames while the car world builds in the background (maximum 59–86 ms in the old build and 68–102 ms in the new, 3–4 frames over 33 ms in both). `handoff-desert-car` has one frame over 33 ms in three of the four runs, including the old build's second run.
- **Blender integrity:** 66/68 files unchanged against `~/ARSANN/_backups/2026-12-13-batch-c/blender_checksums_after_scene15.sha256`. Only the services work copy (`b367d028…`) and its backup (`9e8a14c5…`, the Scene 15 state) changed (`blender_checksums_after_scene16.sha256`).
- **Owner review needed:**
  - The dusk look: sky colours, the warm horizon and how strong the darkening is.
  - The road: its width, the concrete median, lamp spacing, and the clearing (houses still stand beyond 150 m on both sides).
  - The camera: the outer lane, the 370 m move and where it stops (Scene 17's card will sit over this view).
  - The Arabic eyebrow and heading.
  - The hand-over length (3 % into the dark, lift over 5–10 %) and the 300 vh length.
  - Sound: the city layer carries on from Scene 15 (unchanged).

## 43. Release: Scenes 09 and 10 live for the team (2026-12-15)

- **Owner, 2026-12-15:** push the agreed next scenes so the team can see them tomorrow; "we push 2 scenes not all". The two scenes are the next in the plan, as in the daily plan (§37): Scene 09 Valet and Scene 10 On-street. Earlier precedent: on 2026-12-10 the owner asked for "the next two scenes at once to share with the team".
- **What happened first:** `4a78be2` (ARS-148), with Scenes 09–16 on, was pushed to `main` by mistake. Its Pages deployment was **cancelled before it deployed** (run 49424073578: build and deploy cancelled). `verify-deploy` confirmed that the live site was still `ca7d318`. History on `main` is not rewritten.
- **The release:** branch `release/2026-12-15-scenes-09-10`, one commit on top of `4a78be2`:
  - `scenes.ts`: Scenes 11 Steam wash, 12 One operating system, 13 App, 14 Scale, 15 Sectors and 16 Corridor are off. The story ends with Scene 10. Scene 17 stays off.
  - The car film loads only live later scenes (`carScene.ts` `laterLive`, `carFiles.ts`), so nothing of Scenes 11–16 is fetched. Their files are in the repo but unused.
  - `pvs-car.json`: the 2026-12-13 table for the world that ends at Scene 10 (`f6d2d56`, versions `d3260b34`/`36f01702`) is merged into the current one. Today's world matches it exactly: the version is a hash of the piece list and the film length, and the page switches the table on (`[pvs] on: 2383 pieces controlled` on desktop, 2,185 on phone). Without it the table would switch itself off: safe, but slower on phones.
  - Everything else is the code of `4a78be2`: ARS-124/125/136–138/142 and the Scene 12–16 code, which does nothing while those scenes are off.
- **Checked before the push:**
  - **Production build** (`scripts/perf/build.sh`, exactly like CI), walking every story stop (9) on desktop 1440×900 and phone 390×844:
    - each scene's heading shows, through Scene 10's "One street. One system.";
    - 0 console errors and 0 failed requests;
    - model folders fetched: scene01 and 03–10 only.
  - **Table on vs off** (`car-identity`, diagnostics build):
    - desktop 6/11 identical, the rest isolated pixels (hand-off 33 px ≤ 35/255, paid 4 px ≤ 31/255, three more frames with 1 px each);
    - phone 10/11 identical (hand-off 10 px ≤ 10/255).
    - This is the known residual (`PVS_TABLES.md` §4).
  - **Against the Scene 16 build** (`s16-after`, the world with every later scene loaded):
    - `car-overview`, `car-garage`, `ticketless`, `ev`, `car-drive` and the hand-off differ in small areas. Examples: desktop `car-overview` 5,638 px and `ticketless` 5,248 px, at most 0.13 %.
    - These are the later scenes' pieces, which are not loaded while those scenes are off and can be seen from these views.
    - The world is the same, piece for piece and frame for frame, as the 09–10 release prepared on 2026-12-13: the table versions match.
- **Releasing more scenes later:** on this branch, switch the next scene on in `scenes.ts`, rebuild, check, and push on the owner's word. The table already holds the versions of every later world (§38–§42).
- **Rollback:** a single commit that brings `main`'s tree back to `ca7d318`:
  ```bash
  git revert --no-commit ca7d318..HEAD && git commit -m "Roll back to Scenes 01-08 (ca7d318)"
  ```
  Run it on an up-to-date `main`, then push it on the owner's word.
