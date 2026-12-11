# Phase 2 report: quality governor and the final local candidate (ARS-121)

Date: 2026-12-11.
- **Branch:** `perf/2026-12-11-phase2-governor` (from production `fc277ec`). The candidate is frozen as the local branch `candidate/2026-12-11-phase2`.
- **State:** nothing pushed, merged or deployed.

Related documents:
- [INTEGRITY_LOG.md](INTEGRITY_LOG.md): asset checks;
- plan: `docs/reports/DEVICE_ADAPTIVE_RENDERING_PLAN_2026-12-10.md` §3;
- next milestone: `docs/reports/DRAWCALL_MILESTONE_PLAN_2026-12-11.md`;
- master plan §30.3 and §30.4.

Every number in this report is **measured**, unless it is marked *projected*.

## 1. The candidate

The owner's policy of 2026-12-11 is implemented as follows.

| Device | What it gets | How it is chosen |
|---|---|---|
| Desktops and laptops (no touch pointer) | today's rules, exactly (= Ultra) | no benchmark runs |
| Phones and tablets that are not measurably weak (Mac phone view: score 0.15) | today's rules, exactly (= High) | GPU benchmark, about 0.3 s offscreen, once per 7 days |
| Weak phones, score 6–60 (vivo V23e: 13.5–16.0 in session 2) | **Medium**, per renderer (§5) | same benchmark |
| Very weak phones, score ≥ 60 | **Low**: the alternative tier | same benchmark |

- **The 30 fps lock** is kept in code but off in every preset. `?qfps=30` turns it on for tests.
- **Overrides** for reviews:
  - `?quality=legacy|ultra|high|medium|low` forces a preset;
  - `?qaa=1|0|fxaa` forces the anti-aliasing.
- **Medium, per renderer:**
  - Earth: today's phone values;
  - desert (landing, horse): MSAA, pixel ratio fixed at 0.85;
  - car world (hand-off to EV): FXAA instead of MSAA, pixel ratio fixed at 0.85.

  "Fixed" means one value for the whole sequence: no steps in the middle of a chapter.
- **The limits 6 and 60 are provisional:** only two devices have been measured.

**vivo V23e, final candidate vs today** (same build, ABBA, session 2, §4.4):

| | Today | Candidate |
|---|---|---|
| Car views (6), mean drawn fps · p95 | 14.5 · 145 ms | **21.9 · 61 ms** |
| Desert → car hand-off | 9.6 · 187 ms | **18.8 · 73 ms** |
| Landing / horse | 26.1 / 27.9 fps | **29.2 / 29.9 fps** |
| Earth | 59.7 fps | 57.1 fps (same settings as today; run noise) |

**Mac, golden frames:** desktop and phone, AR and EN, portrait and landscape. The candidate's default is pixel-identical to today in every car and Earth view (§3.2). Desktop Ultra quality is unchanged.

**The cost, visible on the phone** (`screens/vivo_final_today_vs_candidate.jpg`):
- the car and desert draw at 0.85 pixels per CSS pixel;
- today's settled value on the vivo is 1.0–1.2.

**Not reached:** 30 fps in the car. Car views run at 16–29 fps, because the car is limited by the main thread's draw submission (§4.5). That is the next milestone.

## 2. Method

- **Same build per comparison:** only the address bar differs.
  - Mac: `p2c-visual` (Studio and diagnostics, for frozen golden frames) and `lan-phase2c` (diagnostics).
  - vivo: `lan-phase2c` served over the LAN.
- **Mac:** MacBook Pro M2 Pro, Chrome, Metal, Playwright. Views:
  - desktop: 1512×982 at 2×;
  - phone portrait: 393×851 at 2.75, touch;
  - phone landscape: 851×393, same scale.
- **vivo V23e:** Chrome 158, Mali-G57 MC2, screen 393×873 at 2.75.
  - Driven from the Mac over Android wireless debugging (adb and the DevTools protocol), in the ARSANN tab only. No phone setting was changed.
  - Quick checkpoints were run once the car world had fully loaded.
- **Two vivo sessions:**
  - Session 1, 2026-12-10 22:47–23:12 UTC: on the charger at the start (99 %).
  - Session 2, 2026-12-10 23:54 → 2026-12-11 00:54 UTC: unplugged, battery 91 → 61 %, battery temperature 19.5 → 28.5 °C.
  - Absolute fps differ between the sessions, so comparisons are only made inside one session, in ABBA order.
- **Golden frames:** 16 views frozen through Studio and compared with `scripts/perf/pixel-diff.mjs`.
  - The desert views (landing, horse ×3, hand-off pose) are animated. Today's code differs from itself across runs there by 0.2–39 %, which is the noise floor.
  - Studio does not freeze the HTML text reveal either: in one run the Earth-cities caption caught a different moment (0.1–0.5 %, text pixels only).

## 3. Results on the Mac

Raw files: `perf-results/phase2/m1`, `m2`, `c1`–`c5` (git-ignored).

### 3.1 Presets meant to equal today (first build, before the candidate)

| Comparison | Identical | Differing (all within today-vs-today noise) |
|---|---|---|
| Desktop EN and AR, today vs Ultra | 10 of 16 | desert ×5, Earth hero ~100 px |
| Phone EN and AR, today vs High | 11 of 16 (every car and Earth view) | desert ×5 |

### 3.2 Final candidate default vs today

| View | Identical | Differing |
|---|---|---|
| Desktop EN | every car and Earth view except one: the hardware frame of the `legacy` run shifted by ≤ 7/255 against both the candidate and an earlier run of today's code (§3.4) | desert ×5, Earth hero 134 px |
| Desktop AR (re-captured) | 11 of 16: every car and Earth view | desert ×5 |
| Phone EN | every car and Earth view; the Earth-cities caption reveal was caught at another moment (text only, 0.5 %) | desert ×5 |
| Phone AR | 11 of 16 | desert ×5 |
| Phone landscape EN | 10 of 16 | desert ×5, Earth hero 180 px |

On the Mac, the phone views pick today's rules (benchmark 0.15).

The desktop AR frames were captured twice. The first capture also differed in EV (≤ 6/255) and in the caption. The second matched today's frames in all 11 car and Earth views, so the first was run noise.

### 3.3 FXAA on the Mac (phone view, Medium at the same resolution, no AA vs FXAA)

- **Pixels:** only edges change. The mean colour shift over the frame is below 0.2/255 per channel (car-drive −0.14, EV +0.08, garage −0.03, horse −0.19), so there is no colour or tone change.
- **Earth:** identical; FXAA is never applied there.
- **Clearing before the FXAA pass:** pixel-identical in every car view (ab983db).
- **Zoomed crops** of today, Medium MSAA, no AA and FXAA: `screens/mac_phone_aa_today_msaa_none_fxaa.jpg`.
  - FXAA removes the stair-steps on the car's window line, wheel arch and spokes.
  - It softens fine texture detail a little and is softer than MSAA on the horse's mane. That is why the desert keeps MSAA.

### 3.4 Timing and scroll passes

| Pass (phone view) | Candidate | Today |
|---|---|---|
| Normal | 59.9 fps page, every scene 57–60 drawn | 59.9, same |
| Fast | 59.6, landing 50 | 59.5, landing 50 |
| Reverse | 60.0 | 60.0 |

The passes ran on build `7029045`. The later commits change only Medium, Low and the FXAA pass, none of which the Mac uses.

- **Desktop view:** today = Ultra, 60 drawn.
- **Low with the lock:** exactly 30 drawn while the page ticks at 60 (first build).

### 3.5 Benchmark

| Run | Score (ms per MP per pass) |
|---|---|
| Desktop view ×3 | 0.150, 0.170, 0.152 |
| Phone view | 0.151 |
| App browser pane | 0.181 |

The Mac never runs the benchmark in the desktop view, and the phone view picks today's rules.

## 4. Results on the vivo V23e

Raw files: `perf-results/device-runs/2026-12-10T22-47…` (session 1) and `2026-12-10T23-54…` to `2026-12-11T00-5…` (session 2), git-ignored.

### 4.1 Benchmark

| Session | Scores | Pick under the candidate policy |
|---|---|---|
| 1 (opaque passes) | 11.9, 16.3, 18.1 | Medium |
| 1 (blended, best of three) | 20.0, 20.1, 21.8 | Medium |
| 2 (blended, best of three) | 16.0, 13.5, 14.9 | Medium |

Every default (no-parameter) run in session 2 recorded `medium · source profile`.

### 4.2 Session 1: presets and the 30 fps lock

Mean drawn fps · mean p95, car views (6):

| Variant | Result |
|---|---|
| Today | 14.6 · 123 ms |
| Low with the lock | 19.0 · 64 ms |
| Low + MSAA | 16.7 · 108 ms |
| Low without the lock | 18.4 · 77 ms |
| Medium (MSAA, 1.25 stepping to 0.85) | 18.2 · 85 ms |

- The lock never acted in the car, because the car stays under 30.
- The lock capped the Earth at about 27 (55 unlocked) and the desert at 24–27 (38–40 unlocked).
- On the owner's decision, the lock is off.

### 4.3 Session 2: alternatives to MSAA

Mean drawn fps · mean p95 (range of fps across runs). The run count is in brackets.

| Checkpoint | Today (2) | Medium MSAA (2) | Medium FXAA (4) | Low, no AA (2) | Low FXAA (4) |
|---|---|---|---|---|---|
| earth-cities | 57.9 · 24 ms | 59.2 · 20 ms | 56.5 · 25 ms | 58.7 · 21 ms | 56.4 · 22 ms |
| landing-madinah | 29.4 · 48 ms | 33.7 · 47 ms (23–44) | 30.8 · 39 ms | 30.7 · 38 ms | 34.0 · 39 ms (28–49) |
| horse-close | 28.1 · 46 ms | 33.6 · 40 ms (28–40) | 28.3 · 44 ms | 28.5 · 60 ms | 27.3 · 49 ms |
| handoff-desert-car | 9.5 · 214 ms | 12.8 · 116 ms | 17.1 · 75 ms | 17.5 · 91 ms | 16.3 · 96 ms |
| **car views (6)** | **15.3 · 129 ms** | **19.2 · 83 ms** | **21.6 · 70 ms** | **21.7 · 62 ms** | **22.6 · 69 ms** |

Medium here is the first candidate: 1.25 stepping down to 0.85. Low runs at 1.0 stepping down to 0.75.

What the table shows:

1. **In the car, FXAA is faster than MSAA:** 21.6 vs 19.2 fps, p95 70 vs 83 ms. The hand-off rises from 12.8 to 17.1 fps.
2. **FXAA costs nothing measurable at Low:** 22.6 vs 21.7 fps.
3. **The desert does not depend on MSAA or pixels here.** Every variant, today included, sits at 27–34 fps.
   - The desert's main-thread submission is 19 ms p50 per frame (scroll pass), so it is limited by the CPU as well.
   - Session 1's 38–40 fps for Low without the lock was **not reproduced** in session 2, with the same settings and the phone off the charger.
   - The desert therefore keeps MSAA, which is its best-looking setting at no measured cost.

### 4.4 Session 2: final candidate (ABCCBA)

| Checkpoint | Today (2) | Candidate (2) | Candidate, FXAA without the clear (2) |
|---|---|---|---|
| earth-cities | 59.7 · 19 ms | 57.1 · 24 ms | 54.3 · 27 ms |
| handoff-earth-desert | 13.7 · 99 ms | 12.4 · 111 ms | 13.4 · 103 ms |
| landing-madinah | 26.1 · 56 ms | 29.2 · 40 ms | 28.4 · 51 ms |
| horse-close | 27.9 · 51 ms | 29.9 · 38 ms | 29.7 · 50 ms |
| handoff-desert-car | 9.6 · 187 ms | **18.8 · 73 ms** | 18.1 · 77 ms |
| car-drive | 12.1 · 170 ms | 19.4 · 73 ms | 20.0 · 54 ms |
| car-overview | 8.4 · 188 ms | 15.7 · 80 ms | 16.3 · 67 ms |
| car-garage | 16.7 · 136 ms | 26.9 · 49 ms | 28.0 · 42 ms |
| paid | 15.9 · 121 ms | 22.4 · 51 ms | 22.3 · 56 ms |
| ev | 24.5 · 68 ms | 28.6 · 40 ms | 29.0 · 40 ms |
| **car views (6)** | **14.5 · 145 ms** | **21.9 · 61 ms** | **22.3 · 56 ms** |

- **Pixel ratios:** today's car runs at 1.6, steps through 1.4 and 1.2, and settles at 1.0 by the garage; its desert runs 1.5 → 1.0. The candidate holds 0.85 in both, from the first frame.
- **Earth:** its settings are identical to today's phone values; the 57 vs 60 is run noise. The Earth → desert hand-off (12–14 fps) is unchanged.
- **The clear before the FXAA pass** makes no measurable difference on the vivo (21.9 vs 22.3, inside the noise). It is kept because it is pixel-identical and removes a reload on tiled GPUs, but it is not claimed as a gain.

### 4.5 Session 2: scroll passes, candidate vs today

Same build, same session, candidate default then `?quality=legacy`. Page fps counts every frame of the page; "drawn" is each scene's own renderer.

| Pass | Variant | Page fps | p95 frame | Frames > 100 ms | Drawn fps: car · paid · hardware · ticketless · EV | Story behind the scroll |
|---|---|---|---|---|---|---|
| Normal (91 s) | today | 21.8 | 112 ms | 133 | 11 · 19 · 18 · 19 · 22 | 0 |
| | **candidate** | **26.5** | **64 ms** | **18** | **19 · 24 · 23 · 20 · 24** | 0 |
| Fast (26 s) | today | 19.6 | 112 ms | 38 | 12 · 15 · 18 · 16 · 19 | 1,213 ms |
| | **candidate** | **25.8** | **71 ms** | **11** | **19 · 23 · 22 · 20 · 25** | **444 ms** |
| Reverse (91 s) | today | 24.4 | 88 ms | 82 | 14 · 19 · 19 · 19 · 20 | 0 |
| | **candidate** | **27.7** | **63 ms** | **14** | **19 · 24 · 24 · 20 · 26** | 0 |

- **Earth:** 44–53 fps drawn in both variants.
- **Landing and horse:** 25–29 fps (candidate) against 18–27 (today).
- **Stalls left in both variants:**
  - one frame of 1.0–1.6 s when the desert landing first draws: today 0.96–1.18 s, candidate 1.04–1.60 s, one sample per run;
  - one frame of about 0.5 s at the desert → car hand-off in the normal pass, in both variants.

  Both are pre-existing. They are listed under W7 of the next milestone.
- An earlier run of the first candidate (Medium with MSAA, 1.25 stepping to 0.85) showed the same direction: frames over 100 ms fell from 139 to 49 in the normal pass, and the story lag in the fast pass from 604 to 402 ms.

### 4.6 Why the car stops near 20 fps (input for the next milestone)

- **Main-thread cost of the car per frame:** about 14.0 ms fixed plus 47 µs per draw call (72 samples, session 1, r = 0.83).
- **Draws per chapter:** 135–684 (draw audit, plan §3).
- **Page outside the car:** 7–9 ms per frame.

Pixels and anti-aliasing no longer set the car's frame rate on the vivo. Draw calls and per-frame scene work do. Budgets and work items: `docs/reports/DRAWCALL_MILESTONE_PLAN_2026-12-11.md`.

### 4.7 On the phone itself

`screens/vivo_final_today_vs_candidate.jpg`: vivo screenshots at five story positions (landing, horse, drive, garage, EV), today vs candidate, each with a 1:1 crop of the phone's own pixels.

- The candidate is softer:
  - 0.85 against today's settled 1.0–1.2;
  - before settling, today shows 1.5–1.6, at 8–12 fps.
- FXAA keeps the car's edges smooth.
- The HTML text and labels are identical; they are never scaled.

## 5. Per-scene profiles (investigation and result)

| Scene (renderer) | Chapters | Today on the vivo | Candidate Medium | Why |
|---|---|---|---|---|
| Earth (R3F) | Earth, Kingdom cities | 1.5, no MSAA | same | already 55–60 fps |
| Desert | landing (Madinah), horse | 1.5 + MSAA, stepping to 1.0 | **0.85 fixed, MSAA** | MSAA costs the desert nothing measurable (§4.3); a fixed ratio removes the visible steps |
| Car world | hand-off, drive, city overview, garage, paid parking, hardware, ticketless, EV | 1.6 + MSAA, stepping to 1.0–1.2 | **0.85 fixed, FXAA** | FXAA is faster than MSAA there (§4.3); a fixed ratio removes the visible steps |

- **No separate profile per chapter inside the car world.** The car world is one renderer and one continuous camera path. A different setting per chapter would change the picture in the middle of a sequence, which the owner ruled out.
  - The chapters differ in CPU cost: 135–684 draws.
  - The next milestone gives each chapter its own draw and CPU budget instead.
- **Changes happen only at the existing hand-offs**, where the cross-fades already cover the switch from one renderer to the next.
- **Steps in today's production:** on the vivo, today's phone pixel-ratio controller (ARS-072) changes resolution mid-chapter (car 1.6 → 1.4 → 1.2 → 1.0). The candidate stops this on weak profiled phones. Desktops never step. Non-weak phones keep today's behaviour.

## 6. Anti-aliasing alternatives

| Method | Status | Cost on the vivo | Look |
|---|---|---|---|
| MSAA 4× (canvas) | kept: desktop, High, desert at Medium | car: 19.2 vs 21.6 fps for FXAA (measured) | best on geometric edges; nothing on texture or shader aliasing |
| None | dropped from Low | — | stair-stepped edges (session 1 screens) |
| **FXAA** after the frame (`lib/engine/fxaa.ts`) | built: car at Medium; car and desert at Low | none measurable at Low; faster than MSAA at Medium (measured) | smooth edges; slightly softer fine detail; no colour change (§3.3) |
| SMAA | not built | *projected*: three passes and two lookup textures, more than FXAA | *projected*: sharper than FXAA; worth an owner look if FXAA's softness is a concern |
| TAA | rejected | — | ghosting under the scroll-driven camera: not suitable for continuous cinematic moves |
| MSAA at 2 samples into a render target | later | — | needs each scene to render into a target first; belongs with dynamic resolution (plan §3) |

## 7. Owner decisions

1. **The Medium look on the vivo** (`screens/vivo_final_today_vs_candidate.jpg`): car with FXAA and desert with MSAA, both fixed at 0.85.
2. **One pixel ratio per sequence on weak phones:** no mid-chapter steps.
3. **The `auto` limits** (6 and 60) stay provisional until an iPhone and a mid-range Android are measured.
4. **Merge and deploy:** not requested. The candidate stays local.
5. **Start the draw-call milestone** (ARS-122), with step W0 (vivo CPU profile).

## 8. Commits

| Commit | Content |
|---|---|
| `d45e965` | `quality.ts` presets and overrides; `deviceProfile.ts` benchmark and cache |
| `538a440` | car, desert and Earth renderers read the presets |
| `4498ffc` | scheduler 30 fps pacing; `adaptiveDpr` thresholds follow the target |
| `935ecc5` | diagnostics: preset in HUD and results, drawn fps per renderer |
| `e9c79f6` | Ultra threshold from the blended benchmark |
| `61f41f5` | first report, screens, integrity P2-M1 |
| `19019ae` | candidate policy: `auto` by default; desktops keep today; Medium for weak phones; lock off |
| `82eef63` | FXAA after the frame (`?qaa=fxaa`) |
| `52b2a17` | runner: phone landscape view, `--qaa` |
| `7029045` | profile cache key v2 |
| `ab983db` | FXAA pass clears first; `?perf=nofxclear` test switch |
| `b339806` | per-renderer Medium and Low; fixed pixel ratio on weak phones |

## 9. Asset integrity

See [INTEGRITY_LOG.md](INTEGRITY_LOG.md):
- **P2-M1, P2-M2, P2-M3:** all 2,376 baseline asset files unchanged.
- **Blender blob** `cb07717d`: unchanged.
- **Blender files:** none opened; no asset written.
- **New files:** only the audit screenshots and the Phase 1 visibility table (live since `fc277ec`).

## 10. Rollback

| What | How |
|---|---|
| One visit | `?quality=legacy` gives today's rules everywhere |
| Whole candidate | In `requestedMode()` (`src/lib/perf/quality.ts`), set the default back from `'auto'` to `'legacy'`. That is one line, and every visitor gets today's values. Alternatively, revert the candidate commits in reverse order. |
| Cached profiles | `localStorage['arsann.profile.v2']` is only read under `auto` and expires after 7 days |
| Desktops | never benchmarked; nothing to roll back |
