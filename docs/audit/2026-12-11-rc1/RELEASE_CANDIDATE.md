# Release candidate RC1: Phases 1–3 together (2026-12-11, local, awaiting the owner's visual review)

- **Branch:** `candidate/2026-12-11-rc1`, at `a9e9376` plus this document.
- **Contents:** production `fc277ec` (scenes 1–8 and Phase 1, live since 2026-12-11), the Phase 2 candidate `e6fc4c8`, and Phase 3 with W9 (`6c1e8bf`, `63f5f3b`, docs `a9e9376`).
- **State:** 34 commits ahead of production. Nothing is pushed, merged or deployed.
- **Owner decision 2026-12-11:** Phase 3 accepted; the optimisation milestone is closed. Next step: the owner's visual review of the whole experience on desktop and phone. No further optimisation work starts before that review.

## 1. Review preview

- **Build:** `lan-rc1`, a normal export (`scripts/perf/build.sh`, no `PERF`, no `STUDIO`) of `a9e9376`, the same code as the branch head.
- **Server:** `scripts/preview-lan.sh lan-rc1 3200` (launch entry `lan-rc1`).

| Where | Address |
|---|---|
| Desktop, English | `http://localhost:3200/arsann-website/en/` |
| Desktop, Arabic | `http://localhost:3200/arsann-website/ar/` |
| Phone on the same Wi-Fi | `http://<Mac LAN address>:3200/arsann-website/en/` (and `/ar/`) |
| Build identity | `…/arsann-website/version.json` (`sha` `a9e93766…`, `dirty: false`) |

**Clean preview, checked on the Mac (2026-12-11):**
- **No diagnostics:** the build contains none of the diagnostics panel's code; its marker strings were searched for with 0 hits. `?hud=1` shows nothing.
- **Desktop rule:** the desktop runs today's rules (= Ultra) and stores no device benchmark (`pointer: coarse` false, no `arsann.profile` key).
- **Console:** no errors through Earth → desert → car → EV; only the three.js `Clock` deprecation notices.
- **Visibility table:** `[pvs] on: 2346 pieces controlled` once the car world loads.

**Comparison addresses for the review** (no rebuild needed; these switches work in this build):
- `?p3=-onepalette`: phones without the one-palette change (§4; kept on by the owner).
- `?p3=off`: Phase 2 behaviour.
- `?quality=legacy`: production quality rules on a phone (0.85 → today's pixel ratio steps, MSAA in the car).

## 2. Accepted optimisations

Each has its own switch; the rollback guides list them all (§6).

| Phase | Item | What it does | Visible change |
|---|---|---|---|
| 1 (live) | `handoff` | the desert holds its last frame under the 8 % car cross-fade | its idle motion (walk cycle, clouds) pauses under the fade; approved and live |
| 1 (live) | `workerbuild` | car batches built in the decode worker | none (byte-identical) |
| 1 (live) | `pvs` + `public/data/pvs-car.json` | precomputed visibility in the car world | none (pixel-identical) |
| 2 | `?quality=auto` (default) | desktops and non-weak phones keep today's rules; weak phones (benchmark 6–60) get Medium: desert MSAA and car FXAA at a fixed 0.85 pixel ratio; very weak (≥ 60) Low; 30 fps lock off | **weak phones only:** softer image (0.85 instead of today's 1.0–1.6 steps), FXAA in the car; approved policy of 2026-12-11 |
| 3 | `freeze`, `pvsmemo` (W5) | static pieces keep their matrices; visibility list kept while the film stays in the same samples | none |
| 3 | `shadowidle`, `shadowwalk` (W1) | shadow map redrawn only when something moves; the street skipped by the shadow pass | none |
| 3 | `onepalette` (W3a) | one palette material per group (phones only) | **phones only, ≤ 0.49 % of a frame; kept by the owner (§4)** |
| 3 | `trailmerge` (W6) | each gold light trail one draw | none |
| 3 | `instmerge` (W2) | street cells as one instanced draw per geometry and material; mirror faces cull with their own frustum | none |
| 3 | `ktenv`, `shadowdepth`, `desertwarm` (W7) | fewer shader waits at the landing and the hand-off | none |
| 3 | `audiogate` (W9) | sound automation waits until the sound runs (first tap) | none; nothing is audible before the tap |
| 3 | merged visibility table | one table for both car-world variants | 6 desktop pixels of one distant detail (owner decision 2 in the Phase 3 report, kept) |

**Not in the candidate:**
- Removed before production: Phase 1 items 1 and 2.
- Off by default, code kept behind a `+` switch: `rtwarm` and `cellcull`; vivo measurements did not support them.

**Desktop Ultra:**
- **Phase 2:** pixel-identical to production.
- **Phase 3:** pixel-identical to Phase 2, apart from the 6 pixels above.
- **W9:** changes no pixel.
- `onepalette` never runs on desktop Ultra.
- No camera path, film timing, hand-off timing, fade, lighting, copy, DOM or CSS changed in Phases 2–3 (Phase 3 report §6.3).

## 3. Performance against the original baseline

**Baseline:** Phase 0, production before any optimisation (2026-12-10).

**Devices:**
- **Phone:** vivo V23e (Mali-G57; 2 fast A76 and 6 slow A55 cores), Chrome over the LAN, diagnostics builds.
- **Desktop:** Mac M2 Pro, Chrome with Metal.

### 3.1 Directly comparable: each step against the previous one, same session, interleaved runs

| Step | Measure (vivo) | Before | After |
|---|---|---|---|
| Phase 1 vs production before it | desert → car hand-off | 7.5–8.2 fps | 10.3–11.8 fps |
| | car fully ready during a calm read | 55–64 s | 28–38 s |
| | car views with the visibility table | garage 7, EV 7–8 fps | garage 20, EV 24 fps |
| Phase 2 vs production (`fc277ec`) | normal pass, whole story | 21.8 fps, p95 112 ms | 26.5 fps, p95 64 ms |
| | frames over 100 ms | 133 | 18 |
| | car views (6 checkpoints) | 14.5 fps, p95 145 ms | 21.9 fps, p95 61 ms |
| Phase 3 vs Phase 2 candidate | car CPU per frame (fixed film frame) | 33.6 ms | 22.4 ms |
| | normal pass, whole story · car chapter | 23.5 · 16.3 fps | 26.0 · 21.6 fps |
| | frames over 50 ms | 778 | 313 |
| W9 off vs on | normal pass, whole story · car chapter | 30.9 · 21.1 fps | 32.1 · 22.4 fps |
| **RC vs Phase 2 candidate** (final check, 18:18–18:27) | normal pass, whole story | 29.5 / 29.9 fps | **30.5 / 32.0 fps** |
| | frames over 50 ms | 497 / 469 | **395 / 312** |
| | main-thread blocking (long animation frames) | 2.6 / 2.6 s | **1.0 / 0.4 s** |
| | car-world draws (car, paid, hardware, ticketless, EV) | 410, 263, 238, 237, 152 | **296, 168, 160, 182, 122** |

**Mac (desktop view):**
- **Hand-off desert → car:** 47–48 → 60 fps (Phase 1).
- **Every other view:** held 60 fps before and after (vsync-capped).

### 3.2 End to end, original baseline vs RC: indicative, not directly comparable

vivo, normal pass (90 s calm read). Fps is the page's frame rate within each chapter.

| | Phase 0 (2026-12-10) | RC (2026-12-11, two legs) |
|---|---|---|
| whole story | 18 fps | 30.5 / 32.0 fps |
| Earth | 47 | 54.0 / 51.6 |
| landing · horse | 18 · 26 | 31.2 / 35.5 · 30.1 / 31.1 |
| car | 10 | 20.3 / 22.6 |
| paid · hardware · ticketless | 10 · 12 · 10 | 26.6–29.1 · 27.2–27.8 · 29.2–29.8 |
| EV | 13 | 28.9 / 33.8 |
| worst frame | 1,078 ms (hand-off) | 574 / 374 ms |
| main-thread blocking | 9.0 s | 1.0 / 0.4 s |
| story held behind the scroll | 2.0–2.2 s | 0 ms |

**Why these two columns are not directly comparable:**
1. **Different days and sessions.** On this phone, Android decides whether Chrome's page thread runs on a fast or a slow core. The same frame costs ~15 ms on a fast core and ~36 ms on a slow one (Phase 3 report §5.4). The same Phase 2 code measured 23.5 fps whole story in one session and 29.5–29.9 in another, on the same day. Differences of about ±6 fps between sessions are noise, not change.
2. **Fewer pixels on weak phones.** Phase 0 ran today's pixel-ratio steps (1.0–1.6). The RC runs Medium (fixed 0.85, FXAA in the car) under the approved Phase 2 policy. Part of the gain is that deliberate visual trade.
3. **Measurement tool changes.** The pass now wakes the phone every 5 s, so legs with phone pauses are no longer mixed in. The per-chapter frame-rate definition is the same code (`bench.ts`).
4. **Shader cache.** Both columns are fresh page loads with a warm HTTP cache. Chrome's on-disk shader cache was in an unknown state in Phase 0 and warm in the RC runs.
5. **Diagnostics builds.** Every vivo number comes from a diagnostics build, which costs 0.1–0.5 ms per frame. The clean RC build was not timed on the vivo.
6. **Not mixable.** Mac and vivo numbers, and checkpoint (fixed view) and scroll-pass numbers, measure different things.

**What can be said:** the direction is certain, because every step in §3.1 was measured against its predecessor in the same session. The end-to-end size is indicative: roughly 18 → 31 fps for the whole story and 10 → 20–29 fps in the car chapters. That is well beyond the ±6 fps session noise.

## 4. The `onepalette` decision (phones only)

**Decided: kept on** (owner, 2026-12-11). It was the only change in Phases 2–3 that is not pixel-identical, apart from the approved Phase 2 resolution policy. The approved phone look now includes it.

- **Scope:** every touch device. Desktop Ultra never uses it.
- **Gain (vivo, normal pass ABBA):**
  - car chapter 18.5–19.6 → 21.0–21.7 fps;
  - frames over 50 ms 360–383 → 226–259;
  - paid 23.5 → 25.4–29.5 fps.
- **Cost:**
  - on some window frames, the other of two coplanar faces wins (0.1–0.4 % of a frame);
  - a few distance-limited pieces, such as one palm's leaves, are drawn a little further out than before.

  It adds pieces and never removes any. The largest difference is 0.49 % of a frame, phone landscape (Phase 3 report §6.3).
- **Code:** no change; `onepalette: true` in `src/lib/engine/features.ts` was already the default.
- **To compare later:** `?p3=-onepalette` on a phone.
- **To revert later:** set `onepalette: false` (one line, no code removed). Phones are then pixel-identical to Phase 2, and the car chapters lose about 2 fps.

## 5. Known limitations

- **30 fps on the vivo:** not reached in the car and overview chapters (about 20–23 fps). The other parked chapters run at about 27–34 fps.
- **Desert → car cross-fade (1.5 s):** 15–30 fps on the vivo, depending on the CPU core Android picks. A page cannot choose its core. The page's share on a slow core is ~36 ms per frame, about half of it the desert's 99 draws. The desert world has had no draw-call work yet.
- **Remaining single stalls on the vivo:**
  - the desert landing's first frame, ~0.5 s (GPU-bound);
  - the hand-off dwell, worst frame 0.7–1.05 s (the sky's render-target program inside the first mirror capture).
  - one 1.0 s frame at story position ≈ 0.21: GSAP ScrollTrigger reads the scroll position after a large DOM change, plus garbage collection. It is outside WebGL and the same in Phases 2 and 3 (Phase 3 report §8).
- **Earth → desert hand-off:** 12–14 fps on the vivo, unchanged since Phase 2.
- **Weak phones are softer than production** (0.85 pixel ratio): the approved Phase 2 policy.
- **The `auto` limits (6 and 60) are provisional.** Only the vivo and the Mac were measured; no iPhone or mid-range Android yet.
- **Sound on phones starts at the first tap.** That is existing behaviour; a swipe never counts as a gesture. Not checked: whether hoof sounds requested before the tap all play at once when the sound starts. That behaviour predates W9, which did not change it; worth listening for at the first tap during the review.
- **`pvs-car.json` must be regenerated after any car-world change** (for example a Scene 09 re-export). A stale table is ignored safely, but the speed-up is lost (`../2026-12-10-phase1/DERIVATIVES.md`).
- **GPU time cannot be measured on the vivo:** Android Chrome exposes no timer query.

## 6. Integrity and rollback

**Asset integrity:** PASS at RC1 ([../2026-12-11-phase3/INTEGRITY_LOG.md](../2026-12-11-phase3/INTEGRITY_LOG.md), entry "RC1 final").
- **Protected assets:** 2,376 of 2,376 unchanged; the 6 new files are the expected ones.
- **Blender files:** 68 of 68 unchanged; blob `cb07717d` unchanged.
- **Since production `fc277ec`:** no GLB, Blender, model or texture file changed. The only changed file under `public/` is the derived `data/pvs-car.json`.

**Rollback, from lightest to heaviest:**

| Scope | How |
|---|---|
| Nothing to undo in production | production `fc277ec` is untouched; RC1 is a local branch |
| One visit, for comparison | `?p3=off` (Phase 2 behaviour), `?quality=legacy` (production quality rules), `?p1=off` (Phase 1 off); combinable |
| One change | `?p3=-name` per visit, or its default set to `false` in `features.ts` (one line): [Phase 3 ROLLBACK.md](../2026-12-11-phase3/ROLLBACK.md) |
| Phase 2 policy | the default in `requestedMode()` (`src/lib/perf/quality.ts`) from `'auto'` back to `'legacy'`, one line ([Phase 2 report §10](../2026-12-11-phase2/PHASE2_REPORT.md)) |
| Phase 1 items | `?p1=-name`; [Phase 1 ROLLBACK.md](../2026-12-10-phase1/ROLLBACK.md) |
| Whole phases | `git revert`, newest first, back to `e6fc4c8` (Phase 3) or `fc277ec` (Phases 2 and 3); reverting newest first does not conflict |
| After a deployment | a switch default (one line) or `git revert` on `main`, pushed with the owner's approval; every push to `main` deploys |

## 7. Release to production (2026-12-11)

**Owner approval (2026-12-11):** RC1 approved for production, including Phases 1–3, the audio gate and `onepalette` on phones and tablets. Authorised: merge into `main`, push, tag and verify.

**Rollback reference: production before this release is `fc277ec`** (`origin/main` at the time of the merge, verified by fetch).

**Merge:** `candidate/2026-12-11-rc1` into `main` with a merge commit (`--no-ff`; `main` was its ancestor, so no conflicts), tagged `release-2026-12-11-rc1`. Pushed as a fast-forward of `origin/main`, no force. `release/daily-scenes` is left at `fc277ec`.

**Checks before the push** (on `809b1b3`, this document's parent):

| Check | Result |
|---|---|
| Remote state | `origin/main` = local `main` = `fc277ec`; the candidate fast-forwards it; nothing else pushed since |
| Switch defaults | on: `handoff`, `workerbuild`, `pvs`, `freeze`, `shadowidle`, `shadowwalk`, `ktenv`, `shadowdepth`, `desertwarm`, `trailmerge`, `instmerge`, `pvsmemo`, `onepalette`, `audiogate`; off: `cellcull`, `rtwarm`; `?quality=auto`; 30 fps lock off in every preset; Phase 1 items 1 and 2 absent |
| Typecheck | `tsc --noEmit`: 0 errors |
| Lint | `src/`: 0 errors, 1 old warning. The 309 repo-wide errors are all in untracked local build folders (`.next-*`) and local `qa/` captures, none in a file this release changes |
| Production export (`scripts/perf/build.sh rc1-final`) | builds; no diagnostics or Studio code (7 marker strings, 0 hits), no LAN address or personal path, no docs, scripts or Blender files; its static file set equals the previous production build's apart from the compiled code and pages |
| Privacy scan of everything the release adds | no LAN address, personal path, e-mail, token or password |
| Visual regression (golden frames, Studio builds of `fc277ec` and `809b1b3`, 14 frames) | desktop EN and AR: every frame that renders the same way twice matches production exactly, apart from the approved 6 pixels in `dive` (merged table). Phone with `?p3=-onepalette`: all car, desert and hand-off frames identical. Phone default: only the approved `onepalette` differences (at most 0.36 % of a frame). Earth arcs, clouds and network differ by the same amount between two runs of production itself (noise) |
| Asset integrity | RELEASE pre-push: 2,376 of 2,376 unchanged, 68 of 68 Blender files OK, blob `cb07717d` |

**Rollback after the deployment (each push to `main` deploys):**
- **Whole release:** `git revert -m 1 <merge commit of release-2026-12-11-rc1>` on `main`, then push with the owner's approval. The site returns to `fc277ec` behaviour.
- **One change:** set its default to `false` in `features.ts`, or the `quality.ts` default back to `'legacy'`, and push (§6).
- **Per visit, no deployment:** `?p3=off`, `?quality=legacy`, `?p1=off`.

The post-deployment verification is recorded in master plan §30.7 on the next development branch, so that `main` is not deployed a second time for documentation only.
