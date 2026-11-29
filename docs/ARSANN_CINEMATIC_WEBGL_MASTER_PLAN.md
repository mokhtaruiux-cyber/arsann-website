# ARSANN — Cinematic WebGL Master Plan

| | |
|---|---|
| Status | **v1.1 — owner review applied; Milestones A–C implemented on local branches, awaiting review** |
| Date | 2026-11-29 |
| Production baseline | `34e56c4` (`main`, GitHub Pages run 45221263797). Unchanged: nothing was deployed or merged into `main` |
| Work branches | `consolidation/2026-11-29` (Milestone A) → `stabilization/2026-11-29` (Milestones B, C) in `~/ARSANN/website`. Local only, not pushed |
| Evidence | `docs/audit/2026-11-29/` (v1.0 baseline), `docs/audit/2026-11-29-milestones/` (v1.1 before/after), `docs/consolidation/2026-11-29/INVENTORY.md` |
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

---

## 1. Executive status (after Milestones A–C)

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
  B5 --> E1[E1 Minimum asset prep: texture decode off-thread + KTX2 for desert/actors + pre-upload ARS-031/014]
  B6 --> E2[E2 Remaining runtime-derived data from exported assets: dunes, rein, smoothing, leather maps]
  H --> S0[S0 Studio v0: scrub, time freeze, metrics]
  S0 --> VR[VR Deterministic golden frames]
  C3 --> D[D Application scheduler + render-on-demand, no renderer merge]
  DEV[Real-device baseline - owner] --> F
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

## 18. Issue register (status v1.1)

Full v1.0 detail (root cause, evidence, risks) is kept in git history (`6844da5`). Status changes and new issues:

| ID | Sev | Title | Status v1.1 | Commit(s) | Verification |
|---|---|---|---|---|---|
| ARS-001 | Critical | Three diverging copies | **Resolved on branch, pending approval to merge/archive** | `465e3d7`…`5c0fd29` | Inventory; clean build = production |
| ARS-002 | Critical | Shader compile stalls at scene entry | **Partial:** links while visible 14 → 3; stalls 68–94 → 12–26 ms | `e4e11c1` | `checks actors` |
| ARS-003 | Critical | Synchronous actor preparation | **Ray casts fixed** (649 → 84 ms; 4× CPU 2,733 → 147 ms). Remaining runtime generation → E2 | `1b16c4c` | `checks actors`, `checks surface` (1,420/1,420, Δ 0), heritage shots pixel-identical |
| ARS-004 | High | Two WebGL contexts | Open → F | — | — |
| ARS-005 | High | High-tier render-target cost | **Flags in place,** defaults unchanged, data in §21.2 | `5109b5f` | `render-variants.mjs` |
| ARS-006 | High | Tier depends on network/UA | Open → Q | — | — |
| ARS-007 | High | 100svh stage gap | **Implemented; real-device gate open** | `5432fa3`, `26cad0e` | Layout sweep; device checklist §2 |
| ARS-008 | High | Pin toggling / pre-scroll | **Implemented; real-device gate open** | `5432fa3` | Device checklist §2.2 |
| ARS-009 | High | Rotation/resize jumps | **Fixed** (\|Δp\| ≤ 0.0001) | `4d9c70a` + `f80effd` | `checks rotate` |
| ARS-010 | Medium | Hero hidden by loader | **Fixed** | `2e21953` | `checks hero` |
| ARS-011 | Medium | Double smoothing | **Fixed** (t50 −35%, t95 −18% vs legacy, same build) | `77f06d4` + `f80effd` | `checks step` |
| ARS-012 | Medium | Multiple app loops / render-always | Open → D | — | — |
| ARS-013 | Medium | Low phone DPR | Open → Q | — | — |
| ARS-014 | Medium | Uncompressed desert/actor textures | Open → E1 | — | — |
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
| **ARS-031** | **High** | **First visible desert frame: 2K JPEG decode + upload on the main thread** (`texSubImage2D` 59–87 ms desktop, 169–241 ms at 4× CPU; worst visible frame 224–246 / 591–647 ms) | **New, open → E1** | — | `checks actors` |
| **ARS-032** | Low | Local builds can differ from CI (Tailwind scans untracked files) | Mitigated (`docs/` excluded); CI is the reference build | `465e3d7` | clean-build comparison |
| **ARS-033** | Medium | Time-driven shaders prevent deterministic screenshots | New, open → S0 (time freeze) | — | — |
| **ARS-034** | Medium | No WebKit/iOS automation on this Mac (no Simulator runtime, no Playwright WebKit) | New; owner decision | — | — |
| **ARS-035** | Low | Remaining 3 programs link on the first visible desert frame (not covered by `compileAsync`: depth/shadow variants) | New, open → E1 | — | `linkLog` |

## 19. Risks and mitigation (additions in v1.1)

| Risk | Mitigation |
|---|---|
| Device behaviour differs from emulation for the fixed stage and toolbars | Device checklist before Phase F; `?smooth=legacy` and git revert per commit as rollback |
| Restore logic depends on ScrollTrigger internals (`st.progress` not maintained without pin) | Controller keeps its own progress from `onUpdate`; covered by `checks rotate` |
| Derived data drifts from assets | Fingerprint check (vertex/index count) plus per-query input match, with live fallback; `?surfacecheck=1` audit |
| Blender policy blocks City and character work | Pending-work table (§11.3); website-side slices continue on exported assets |

## 20. ARSANN Studio — development engine inspector (mandatory) [D]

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

Complete `docs/qa/REAL_DEVICE_QA_CHECKLIST.md` on A (recent iPhone/Safari), B (small iPhone), C (mid Android/Chrome) and D (iPad). The gates closed only by those results:

- ARS-007 (no strip when toolbars collapse/expand);
- ARS-008 (no ordinary scroll before the Earth; no rubber band);
- the first interactive frame after the loader on iOS (scroll-during-loader, M5);
- Safari scroll restoration (M4);
- Safari shader-compile and decode timings at the Earth→Dive seam;
- thermal behaviour over 5 full cycles;
- context-loss resistance on the oldest supported iPhone;
- EN/AR layout under real fonts and notches.

## 23. GO / NO-GO

- **Integrating the remaining high-complexity Blender scenes (City, Services): NO-GO** (unchanged). They also wait for the Blender team's derivatives, which need owner approval.
- **Unified-renderer migration (slice F): NO-GO now.** Conditional GO for its first step (desert module into the shared renderer behind `?engine=legacy`) when:
  1. slice **D** (application scheduler, render-on-demand) passes;
  2. slice **E1** brings the first visible desert frame to ≤ 50 ms desktop / ≤ 100 ms at 4× CPU;
  3. **Studio v0 + VR** make golden frames deterministic (time freeze);
  4. the first real-device baseline (checklist sections 1–3 on at least one iPhone and one Android) exists for the C architecture.
- **GO now for D, E1, E2 and S0**, subject to your approval.

## 24. Changelog

- **2026-11-29 v1.1:** owner review applied (decisions §0). Milestone A done (consolidation branch, backups, rules, deploy SHA). Milestone B (ARS-017, 009, 010, 016, 002 partial, 003 ray casts, 005 flags) and Milestone C (ARS-008, 007, 011) implemented with measured before/after; real-device gates open. City reframed as cinematic modules with a PoC blocked on Blender approval. Posters are emergency-only; not-ready behaviour defined. Material validation workflow and ARSANN Studio added. Dependency graph rebuilt (§17). New issues ARS-031…035. Blender files verified unchanged (71/71).
- **2026-11-29 v1.0:** first audit and baseline of deployed `34e56c4`.
