# ARS-125: repeated "Preparing the next scene", scene preloading, and the vivo V30 Lite city stutter

**Branch:**
- `investigate/2026-12-11-loading-streaming`, cut from production `fdb71aa`, so it can be released or reverted on its own;
- not merged into the scene branch, not deployed.

**Production reference:** `fdb71aa`, served locally as the build `lan-rc1` (same `src/` and `public/data/` as the live site).

**Tools:** `harness/` (README there):
- `lifecycle.mjs`: Mac, phone emulation 393×873 at DPR 2.75, touch, 4× slower CPU;
- `phone-diag.mjs`: the real phone;
- `lifesum.mjs`: summaries.

**Traces:** each trace is one fresh browser unless marked "repeat visit".

## Answers

### 1. Why does "Preparing the next scene" keep appearing?

**Short answer.** The message followed the reader's finger, not the scene's state:
- it showed while a swipe pushed past a gate whose scene was not ready;
- it went off as soon as the swipe ended;
- it came back with the next swipe.

The scene itself was not ready because its download started late (§4).

**How it happens.** The scroll gate (`Scene01Experience.tsx`) was evaluated every frame from the scroll position. When the reader pushes past a gate, the scroll controller puts the page back at the gate and sets the story position exactly to it (`ScrollController.tsx`, ARS-116). On the next frame the gate saw "not past the gate". It then:
- hid the message;
- reset its 15 s safety timer.

As a result:
- the message existed only while a finger was moving;
- the timer restarted at every pause, so for a reader who swipes, reads and swipes again it practically never released the story.

**Evidence: production, phone emulation, same pages and scroll patterns as the corrected build.**

| Situation | Message shown | What the gate did |
|---|---|---|
| slow link (1.6 Mbps), reading pace | **4 times** in 12 s at the cloud gate (7.0 / 0.6 / 0.9 / 0.0 s) | held the story the whole time (P never passed 0.15499) until the desert was ready at 44.7 s |
| slow link, back and forth at the gate | **15 times** in 17 s, several 0.0 s flashes | held throughout |
| 4G, fast scrolling | **17 times** (12 s in total) at the two gates | held throughout |
| 4G, reading pace, car gate | 3 times in 2.2 s; it **went off at 31.8 s while the car was still not ready** (ready at 35.0 s) | held |

### 2. Is the engine reloading resources, or is the interface oscillating?

**Oscillating.** In every production trace:
- **Downloads:** every scene file was downloaded once.
- **Repeated requests:** only the car's 1 KB manifest was asked 2–4 times, because each caller asked again.
- **WebGL contexts:**
  - one for the Earth, one for the desert, one for the car;
  - two short-lived capability probes, which are released on purpose and show as "lost";
  - no context was lost or recreated.
- **Initialization:**
  - the desert set its ready flag once;
  - the car logged "car scene ready" once;
  - no scene was unmounted or rebuilt while scrolling, and no readiness flag was cleared.

Phones always use the compact layout (`pointer: coarse`), so the scroll controller is not recreated mid-story either.

### 3. How do downloading, CPU preparation, GPU preparation and rendering relate today?

| Scene | Download starts | CPU preparation | GPU preparation | Shown / gate opens |
|---|---|---|---|---|
| Earth | page load | — | at load | the loader closes when it is ready |
| Desert (02–03) | **when the desert mounts:** loader closed + 1.2 s and an idle moment (8 s on a slow link), or the Earth at 55 % | GLB parse, meshopt decode | `compileAsync`, then one texture and one mesh per frame (pre-warm) | ready flag → the cloud gate opens |
| Car world (04–08) | **only when the desert dive starts** (`prefetchCar`, Scene 04 files only) | from the dive at 60 % (ARS-103): gunzip, JSON, geometry (worker bake); **every later scene's files are fetched one after another before the renderer exists** | compile, then warm-up steps; stages 2–3 after the first view; the two mirror captures wait for the whole city's warm-up | the gate opens when a still picture is up; the live car fades in |
| Visibility table | after **everything**, including the mirror captures | — | — | until then the city draws every piece |

**Network and preparation were coupled.**
- **Desert:** the network request was made by the component that also decodes and compiles, so it started only when that component mounted.
- **Car:** the ARS-103 rule ("no car preparation while the Earth is on screen", correct for its decode and build tasks) was implemented by deferring the download as well.
- **Result:** the link sat idle while the reader was on the Earth:

  | Link | Network idle |
  |---|---|
  | 4G | 9.3 → 20.6 s |
  | 1.6 Mbps | 14.4 → 23.4 s |

### 4. What prevented independent background preloading?

1. **Downloads were tied to mounting or to late story positions,** not to "what comes next" (§3).
2. **The later car scenes were never prefetched.** Their 4 files each were fetched one after another inside the car's build, before its renderer exists: up to 32 round trips with Scenes 09–11.
3. **The manifest was asked again by each caller** (2–4 requests per visit).
4. **The visibility table applied after the mirror captures.** Those captures wait for the whole city's warm-up (up to 15 s), so a first visit drew the full city through the warm-up, the captures and the last stage builds.

Not a cause: the Phase 1 "car preparation paused at the Earth" experiment. It was removed in Phase 1 and is not present (`features.ts`). Nothing here re-enables it.

### 5. Why does the city stutter on the vivo V30 Lite?

**Not yet determined on the device.** It cannot be reproduced on this Mac: here the city holds 16.7 ms frames with or without the table, because the Mac's GPU is fast. What the code and the measurements show:

- **(a) A first visit renders the city at its most expensive while still preparing it.**
  - In production the reader reaches the city before the visibility table is on. Time spent in the car world with no table, on the Mac:

    | Run | Production | Corrected |
    |---|---|---|
    | 4G, reading pace | 2.5 s | **0 s** |
    | 4G, fast scrolling, first visit | 4.5 s | 3.7 s |
    | fast scrolling, repeat visit (all from cache) | 4.1 s | 3.7 s |

    With fast scrolling the reader outruns the car's own build: it starts at the dive's 60 % (ARS-103). See the proposal in §7.
  - On the vivo V23e the table makes car views 1.4–3.6× faster (Phase 1: garage 7 → 20 fps).
  - In the same window the phone builds stages 2–3, uploads the city a few meshes per frame, and runs the 12 mirror-capture faces (the first one was a 668 ms task on the V23e, Phase 3 §5).
  - The V23e benchmark passes always waited at the hand-off until all of this was done, so they never measured this window. This is the window the owner's first visit went through.
- **(b) 120 Hz display.**
  - Both V30 Lite variants (Snapdragon 695 / Adreno 619 and Snapdragon 685 / Adreno 610) have 120 Hz panels; the V23e is 60 Hz.
  - With the 60 fps target of every preset, the scheduler skips no vsync. On a 120 Hz screen the car may be asked to draw up to 120 times a second while scrolling, and a GPU that cannot keep up then presents frames unevenly.
  - Whether Chrome runs at 120 Hz there must be read on the device: the stored profile's `refreshHz`, and `phone-diag.mjs`.
- **(c) Tier selection is a GPU fill-rate benchmark** (`deviceProfile.ts`):

  | Score (ms per megapixel per pass) | Tier |
  |---|---|
  | under 6 | today's phone rules ("legacy"): car at pixel ratio 1.6 with MSAA |
  | 6 or more | Medium: 0.85, FXAA |
  | 60 or more | Low |

  The V23e scored 20–22. An Adreno GPU may score below 6 and keep the legacy rules, about 3.5× the pixels of Medium plus MSAA, while its CPU (draw submission) is not faster than the V23e's. Only the device can tell (its stored profile: score and tier).

### 6. Are the approved optimizations active on that device?

**From the code, independent of the device:**
- On every phone (`pointer: coarse`): `onepalette`, `instmerge`, `freeze`, `shadowidle`, `shadowwalk`, `trailmerge`, `ktenv`, `shadowdepth`, `desertwarm`, `pvsmemo` and `audiogate`.
- **Visibility table:** the phone variant of the released table (`b4b1a92a`) matches every phone, because the piece list depends only on `onepalette`, which every phone has. It was active only after the mirror captures: see 5a, corrected below.
- `WEBGL_multi_draw` is not used by the engine (W2 uses plain instancing, which every WebGL2 device has), so its absence cannot disable anything.

**Device-dependent:** the quality tier (5c) and the display rate (5b). `phone-diag.mjs` prints both.

### 7. Corrections made (each switchable, `?p4=off` restores production)

| Switch | Change | Measured on phone emulation (production → corrected) |
|---|---|---|
| `gatewait` | A wait at a gate is a state. It starts when the reader reaches the gate of a scene that cannot draw. The message shows after 350 ms of waiting and stays until one of these happens: the scene is ready; the reader goes clearly back (a third of a screen); or the waits at that gate add up to 15 s, after which that gate stays open for that scene. Same gates, same limits, same message and look. | **Message count:**<ul><li>slow link, reading: 4 → **1** (steady until ready);</li><li>back and forth: 15 → **3** (each ended only when the reader went back);</li><li>4G fast: 17 → **2**;</li><li>4G reading: 3 → **0**.</li></ul> |
| `lookahead` | A network-only look-ahead. Once the Earth is ready and the loader has closed, it downloads one file at a time in story order into the scene store (Cache Storage): the desert model, the car's first-view files, the later scenes, then the car's last two stages. Nothing is decoded, built, uploaded or drawn early, so ARS-103 stands. In-flight downloads are shared with the scene that asks for them. The manifest is asked once per page. The car's build asks for all later scenes' files at once and still merges them in the same order. Save-Data turns it off. | **Desert model:** 23.4 → **15.9 s** start (slow link): the desert was ready 7.2 s sooner and the wait at the gate fell from 13 s to 5.5 s.<br>**Car files:** 19.9 → **10.0 s** start (4G): the car was ready before the reader reached the gate (fetch 10.1 → 0.9 s).<br>**Repeated requests:** 1–3 → **0**.<br>**Repeat visit:** 0 MB over the network.<br>**Earth:** long tasks over 300 ms 2 → 2, frames over 50 ms 10 → 11 (n ≈ 1,000), so the downloads add no Earth stutter. |
| `pvsearly` | The visibility table applies as soon as every stage is built (the full piece list exists then), before the mirror captures. The warm-up and the captures never use the table (it acts only inside the film's own render), so they are unchanged. If the piece list does not match yet, it is tried again when everything is complete. | **Table on:**<ul><li>4G reading: 36.8 s, *inside* the city → **29.3 s, before it**;</li><li>after the car's first view: 2.7–3.0 → 2.1 s on the Mac (the phone's captures are much longer, so its gain is larger).</li></ul>It matched on its first try in every trace. |

**Pixels:** the corrections change when things download and when the table applies, not what is drawn.
- **`car-identity`** (diagnostics build of this branch), defaults against `?p4=off` (the production code paths), all 8 car checkpoints:
  - desktop view: **8 of 8 identical**;
  - phone view: **8 of 8 identical**.

**Integrity (2026-12-11, this branch):**
- **Assets:** `asset-manifest verify` against the 2,382-file RC1 baseline gives PASS: 2,382 unchanged, 0 changed, 0 missing, 0 new. `public/data/pvs-car.json` has a new timestamp from the branch switch; its content is the same.
- **Blender:** 68 of 68 checksums OK. The tracked `.blend` blob is unchanged (`cb07717d`).

**Not changed:**
- the timings and look of the story;
- the gates' positions;
- the ARS-103 rule for CPU preparation;
- the quality presets;
- desktop Ultra.

**Proposed, not implemented (needs the device first):**
- **Frame pacing on 120 Hz phones** (5b): draw the 3D at most every second vsync on a phone whose display runs above ~75 Hz. This is what the V23e validated, and a 60 Hz phone would not change. It would be a switch, but it should not ship before `phone-diag.mjs` shows that Chrome runs at 120 Hz on the V30 Lite and that the city's frames are uneven there.
- **Tier check** (5c): if the V30 Lite scored under 6, the benchmark misjudges it. The fix would then be a second signal for the tier (for example, the measured car frame time during the first city seconds, which `adaptiveDpr` already watches) rather than a device list.
- **Earlier car CPU preparation for fast readers:** the build starts at the dive's 60 %, per ARS-103. With the files already cached it could start at the dive's start. That moves its main-thread tasks into the dive, so it needs phone frame-time evidence first.

### 8. What this means for Scenes 09–11 and later scenes

- **Gate:** the correction is scene-agnostic; a later scene behind a gate gets the same stable behaviour.
- **Later scenes:** each later car scene is downloaded by the look-ahead and asked for in parallel by the car's build. Every added scene adds bytes, not a chain of round trips, to the car's first view: Scenes 05–11 are 28 files.
- **Visibility table:** the table is checked against the full piece list, which is complete when the stages are built. So the full-world table for 09–11 applies early too.
- **Compatibility check:** see §9, the scene branch with these corrections and the 09–11 table.
- **Merge order:** the corrections must be merged into `feature/remaining-scenes-engine-integration` before those scenes are approved (owner rule). They are separate commits on a branch from production, so they merge cleanly into either.

## 9. Compatibility with Scenes 09–11 (checked, local test branch)

**Test branch:** `test/2026-12-11-loading-on-scenes`.
- It holds `feature/remaining-scenes-engine-integration` (`5e43187`, Scenes 09–11 on) plus the three corrections, cherry-picked without conflicts.
- For this check only, `public/data/pvs-car.json` was replaced, uncommitted, by the full-world table merged from the two generated variants (versions `713db2c` and `fc37916a`, 5,497 samples).

**Trace:** diagnostics build, phone emulation, 4G, reading pace, through the start of the car world.
- **Gate message:** shown 0 times.
- **Requests:** 104 requests, 22.9 MB; no file asked twice.
- **Later scenes:** the look-ahead fetched Scenes 05–11 (28 files plus manifests) one by one between 20.5 and 23.0 s, before the car's last two stages.
- **Car:** "car scene ready" at 28.6 s, with fetch 1.8 s and first view 4.2 s, the reader still in the desert.
- **Table:** `[pvs] on` at 31.0 s, before the car world (2,204 pieces). Every car-world frame was drawn with the table (n = 962, none over 100 ms on the Mac).

**Pixels:** `car-identity` at all 12 car checkpoints (Scenes 04–11), table on against table off (`?p1=-pvs`):
- **Phone view:** 11 of 12 identical. `handoff-desert-car` has 10 pixels in the horizon band (38–40 % of the height), steps up to 10/255.
- **Desktop view:** 6 of 12 identical. The other six differ by 1–31 pixels of 4.3 million (at most 0.001 %), steps up to 42/255:
  - `handoff-desert-car`: 31 px, in the horizon band (38–40 %);
  - `ticketless`: 9 px, in one far column;
  - `car-drive`, `car-overview`, `paid`, `valet-podium`: 1–4 px each.

These are the table's own residuals (the documented far-pixel limitation, `docs/audit/2026-12-11-scenes/PVS_TABLES.md` §4), not the corrections: on production the corrections changed no pixel (§7).

They are slightly above the bound documented for the Scene 09 table (22 px, step 31/255). This belongs to the full-world table step of ARS-124 and is reported there, not here. The full-world table is not committed anywhere.

## 10. Tools and limits of this investigation

- **Mac traces.**
  - Phone emulation: 393×873 at DPR 2.75, touch gestures, 4× slower CPU.
  - Network: Chrome's throttling, 4G = 9 Mbps / 80 ms, slow = 1.6 Mbps / 300 ms.
  - They show order, timing, repeats and gate behaviour, which are device-independent.
  - They cannot show a phone GPU's frame times, a 120 Hz display, or Android memory pressure.
- **Trace data:** `perf-results/loading/2026-12-11/*.json` (local, not committed). Summaries: `node docs/audit/2026-12-11-loading/harness/lifesum.mjs <file>`.
- **`phone-diag.mjs`.** The mechanics were checked against desktop Chrome through the same DevTools protocol: device probe, GPU, display rate, network, injected recorder, reading pass and summary all worked. It has not yet run on the V30 Lite: that needs the owner to pair the phone (README, "vivo V30 Lite").
- **On the device, the first run answers:**
  - the exact model and SoC (UA-CH model, GPU name);
  - Android and Chrome versions;
  - WebGL limits and extensions;
  - the display rate Chrome actually runs at;
  - the stored profile (benchmark score, tier, refresh rate) from the owner's earlier visits;
  - the gate behaviour and the city frame times on production.

  A second run on the corrected build (served from this Mac through `adb reverse`) gives the before/after on the same phone.

## 11. The real vivo V30 Lite (2026-12-11, paired over USB; read-only reads plus one reading pass per run)

**Device (read in the page and from adb):**
- model V2342, Android 16, Chrome 158;
- GPU Adreno 610 (ANGLE), 8 cores, 8 GB, WebGL2 with 4× MSAA, no `KHR_parallel_shader_compile`;
- display **60 Hz** (the 120 Hz hypothesis in §5b is ruled out);
- tier chosen by the site: **Medium** (benchmark 14–25 ms/MP/pass, the same class as the V23e), so §5c is also ruled out;
- battery 20 % and charging, power saving off, thermal status normal (CPU about 60 °C, GPU about 50 °C), CPU clocks not throttled.

**Runs** (reading pace, through the start of the city, the owner's own phone and Wi-Fi):

| Run | Car ready | Table on | Gate message | City frames |
|---|---|---|---|---|
| Production `fdb71aa`, repeat visit | 33.4 s | 65.2 s | 0 | median 300 ms, 2.9 fps |
| Corrected, first visit | 30.1 s | 42.4 s | 0 | median 267 ms, 2.9 fps |
| Corrected, repeat visit | 29.8 s | 42.1 s | 0 | median 250 ms, 3.4 fps |
| Corrected with `?p4=off` | 31.3 s | 61.0 s | 0 | median 267–350 ms, 2.5–3.6 fps |
| Corrected, `?quality=low` | – | 44.1 s | 0 | median 283 ms, 2.7 fps |

**What this shows:**
- **The corrections work on the device:** the table turns on 19–23 s sooner, and a first visit on a cold cache is no slower than a repeat visit of production.
- **The gate message did not appear in any run.** The reading pace was slower than the car's download, so the gates were never hit. The repeated message is covered by the emulated traces (§1, §7).
- **The city is 3 fps on this phone whatever the table does.** The Earth runs at about 43 fps and the desert walk at about 13 fps, with one 2.2 s freeze when the car scene becomes ready.
- **It is not pixel-bound:** the Low preset (fewer pixels) changes nothing.
- **It is not throttling:** the phone is cool and unthrottled.
- **So it is CPU-side:** about 2,000 pieces to submit and draw each frame, on an Adreno 610 and a slower CPU than the V23e's. It needs the CPU profile of the car world on this device (the Phase 3 W0 procedure) before any change.

**Not changed:** the engine. No further tuning was started (owner's rule: no broad optimization campaign).
**Raw runs:** `perf-results/v30lite/*.json` (local, not committed).
