# Earth + desert benchmark: 2026-12-08

Question from the owner: why does the Earth (scene 01) lag on mobile and a little on desktop, and what do the desert scenes weigh?

**Setup:**
- Static production build (`EXPORT=1`, served locally at `127.0.0.1:4100`) at commit `e13bdc7`.
- Apple M2 Pro, headless Chrome (ANGLE Metal).
- Real input: wheel on desktop, touch swipes on the phone profile, scrolled from the top to the end of the horse walk (P 0 → 0.215).
- Script: `harness/bench_earth_desert.mjs`. Results: `harness/results/*.json`.
- Profiles: `desk2x` is 1728×1117 @2; `phone` is 390×844 @3 with a 4× CPU throttle. The phone profile emulates the CPU only, not a phone GPU.

## Frame times

| Band | desk2x run A | desk2x run B | phone (4× CPU) |
|---|---|---|---|
| Earth (P 0–0.105) | 34.7 fps avg; 30 frames > 50 ms; one 5.1 s freeze | 57.6 fps; 8 frames > 50 ms; max 268 ms | 44 fps; 15 frames > 50 ms; p95 51 ms |
| Desert dive (0.105–0.133) | 58.9 fps | n/a | 19.8 fps; p95 225 ms; max 701 ms |
| Horse walk (0.133–0.215) | 57.2 fps | n/a | 47 fps; p95 37 ms |

The Earth's own rendering is cheap: the median frame is 16.7 ms everywhere, with 63 draw calls and 84k triangles. The stutter comes from long main-thread tasks fired *while the Earth is on screen*.

## What the long tasks are (LoAF attribution, mapped to the built chunks)

1. **The car film is prepared during the Earth.** `scene04` downloads about 12 MB (`s1.bin.gz` alone is 9.3 MB), then is gunzipped, `JSON.parse`d and built into geometry on the main thread. This is the `Response.arrayBuffer.then` task: 170 ms on desktop and **691 ms on the phone**, landing in the Earth and the desert dive.
2. **Shader compiles** (`compileAsync` → synchronous `compile`) for scenes not yet on screen: 150–400 ms frames.
3. **Texture decode/upload** (`createImageBitmap` → upload) of later scenes' images: about 320 ms on the phone at Earth P 0.067.
4. **Three WebGL canvases are alive at once** (Earth, desert, car). On desktop all three are 2592×1675. Estimated GPU memory:
   - Desktop: about 716 MB (tex 84 + 279 + 104, render buffers 17 + 215 + 18).
   - Phone: about 390 MB.

   On a real phone GPU this costs more than the emulation shows.

## Desert assets (what the page actually loads)

| File | Download | Content |
|---|---|---|
| `models/scene03/heritage-blender.glb` | 5.3 MB | 297k triangles, 21 materials, 12 WebP textures (1.27 MB of the file) |
| `models/scene02/terrain.glb` | 1.7 MB | 78k triangles (dive terrain) |
| `textures/scene02/sand_*.jpg` | 0.56 MB | Color, Normal, Roughness |

Notes on the GLB's textures:
- In GPU memory they take about 160 MB: eight textures at 2048² and four at 1024², stored as RGBA with mipmaps.
- `Ground097` Color, Normal and Roughness (3 × 21 MB on the GPU) are embedded *and* exist as KTX2 files.
- `brown_eye` is embedded twice.
- `horse.glb` and `man.glb` (1024² PNG each) are not loaded by the default path.

## Earth assets (default, ktx2 low tier)

| File | Download |
|---|---|
| `scene01_origin.notex.glb` | 1.2 MB, 52k triangles |
| `day_global_4096.etc1s.ktx2` | 0.87 MB |
| `night_global_4096.etc1s.ktx2` | 0.33 MB |
| `puffs.webp` | 0.19 MB |

The whole Earth band downloads 1.9 MB. The page downloads 24 MB before the car scene starts, mostly scene04 and the desert GLB.

## Fix directions (not applied; owner decision)

- Load the car film after the desert, not during the Earth. Move its gunzip, `JSON.parse` and geometry build into a Worker.
- Compile shaders and upload textures for a scene only in idle time, and only once the user is near it. Never do it during the Earth.
- On phones, keep one live canvas, or pause and free the off-screen ones (Earth after the dive, desert after the walk).
- Re-export the desert GLB with KTX2 textures and drop the duplicated ground and eye images. This is Blender production work and needs approval.
- Test on a real phone. CPU emulation does not include GPU fill rate.

## After ARS-103 (same machine, build and profiles)

ARS-103 changes:
- The car film downloads only once the desert dive starts, and builds during the horse walk.
- Its geometry decode (35 MB, stage 1) runs in a Worker (`src/lib/scene04/unpack.worker.ts`).

| Run | Earth | Desert dive | Horse walk |
|---|---|---|---|
| desk2x before (A / B) | 34.7 / 57.6 fps; worst 5079 / 268 ms | 58.9 / 60.3 fps | 57–58 fps |
| desk2x after (2 runs) | **59.2 fps; worst 160 ms; 3 frames > 50 ms** | 55 fps; worst 250 ms | 58.4 fps; worst 30–51 ms |
| phone before | 44.1 fps; p95 51 ms | **19.8 fps; worst 701 ms** | 47 fps; worst 363 ms |
| phone after (2 runs) | 44–47 fps; p95 50 ms | **38.6 / 48 fps; worst 200 ms** | 44–46 fps; worst 250–280 ms |

Still open:
- **Phone Earth:** about 11–14 frames over 50 ms. These come from the desert being prepared during the Earth: its WebP textures are decoded with `createImageBitmap` (about 330 ms at P 0.067), and its first frames compile shaders (about 190 ms).
  - Fix: the desert GLB needs KTX2 textures, with the duplicated ground and eye images dropped. That is a Blender re-export, so it waits for owner approval.
- **Car scene's own start (P ≈ 0.23–0.27):** single build steps of 1–1.8 s. These come from building stage 2 geometry and compiling its shaders, while the car scene itself is on screen. This is outside the Earth and desert bands and is the next candidate.

## ARS-111: car scene start (same machine, static build, `harness/bench_car_start.mjs`)

The benchmark scrolls with real input from the top through the whole car film (to P 0.33). Bands are desert 0.105–0.181, car start 0.181–0.22 and car film 0.22–0.325.

Every build step that blocks the page for more than 30 ms is now a `car:` performance measure, and the harness lists them as `carSteps`.

Profiling (`PROF=1` writes a `.cpuprofile`) showed four causes. Stage 2 geometry was not the problem.

| Cause | Phone (before) | Fix |
|---|---|---|
| Mirror cube capture was the first draw into a render target. Every material recompiled synchronously, and the city uploaded in one task. | 0.55 s, plus 0.19 s after it | Wait until the warm-up is done. Compile the render-target programs first, through stand-ins in chunks of 24. |
| The first draw right after the build uploaded every texture and buffer in view. | 0.45–0.49 s | Show the still picture until the warm-up has caught up (at most 3 s). Then switch to the live canvas and release the scroll gate. |
| `compile()` of all 983 stage-1 meshes ran in one task. | 0.27 s | Compile in chunks of 80 meshes, one task each. The programs link in parallel. |
| Bounding spheres of a whole stage were one task. A warm step uploaded 4 textures plus meshes, and images were decoded during upload. | 0.2 s and 0.35 s | Yield between geometries. Upload one texture per warm step. Decode images with `img.decode()` first. |

Also fixed: the warm-up stopped for good if it caught up before stage 2 arrived. Stage 2 and 3 meshes then uploaded on their first visible frame.

Results (fps / p95 / p99 / worst ms / frames over 50 ms):

| Run | Car start | Car film | Long tasks after P 0.1 |
|---|---|---|---|
| desk2x before | 55.2 / 26 / 29.5 / 58.6 / 1 | 60 / 17.3 / 17.8 / 20.7 / 0 | 4, 603 ms, max 280 |
| desk2x after | 55.2 / 26.2 / 28.7 / **31.8** / 0 | 60 / 18.4 / 19.1 / 20.8 / 0 | **1, 66 ms** |
| phone before (A / B) | 28.8 / 26.9 fps; worst 470 / 553 | 44.7 / 29.9 fps; worst 436 / 458 | 8 tasks, 1795 / 1910 ms, max 426 / 512 |
| phone after (A / B) | **39.8 / 42.7 fps; worst 109 / 110** | 43.5 / 36.7 fps; **worst 157 / 154** | 11 / 12 tasks, **1021 / 1188 ms, max 200 / 197** |

Still open on the phone: frames of about 100 ms from the stage-1 merges (cement pavers, cross street, palettes, 33–75 ms each) and from warm steps. Also still open: a real-phone test.

## ARS-112: the remaining ~0.1 s car-band frames on the phone

These are the build steps that `carSteps` still listed after ARS-111. For each, the phone cost before the fix and the fix:

- **Junction scan** (`measure`: where side streets cross the paving strip): 31 + 72 ms. Every sample point was tested against every road triangle. Now the points sit in a 1 m grid, the scan yields every 2048 triangles, and it runs at the end of `build()`.
- **`mergeGeometries`**: up to 38 ms. Replaced by `mergeSliced()`, which copies one part at a time. The result is the same: 3,711,665 vertices and 10,821,183 indices before and after.
- **Placement loop**: 70 ms for one object with many copies. It now yields every 32 copies.
- **Worker result**: thousands of small arrays. Now a few large arrays plus an offset table (`unpack.worker.ts` / `unpack.ts`).
- **Textures**: now `ImageBitmap`, already flipped and colour-converted. The ground image upload was 90 ms.
- **Stage 2 and 3 meshes**: they uploaded on their first visible frame. They now wait in a hidden group until the warm-up has uploaded them (at most 5 s).
- **Mirror capture**: 80–120 ms. Now one cube face per task. Traffic, trails and steam hold still during the capture.
- **Compiles**: chunks of 32 meshes, or of 24 stand-ins.
- **Warm step**: 16 meshes per step on phones.

Checks:
- The junction cuts are identical (8 openings, same positions).
- Rendered frames 5, 60, 150, 230 and 2709 have identical mean pixel values before and after.
- Mirror cube faces 0–4 are identical. Face 5 differs by 0.2%, because the film draws one frame between faces.

| Run | Car start | Car film | Long tasks after P 0.1 |
|---|---|---|---|
| desk2x ARS-111 | 55.2 fps; worst 31.8 ms | 60 fps; worst 20.8 ms | 1, 66 ms |
| desk2x ARS-112 | 55.5 fps; worst 32 ms | 60 fps; worst 19.1 ms | 1, 62 ms |
| phone ARS-111 (A / B) | 39.8 / 42.7 fps; worst 109 / 110; 10 / 10 frames > 50 ms | 43.5 / 36.7 fps; worst 157 / 154 | 1021 / 1188 ms |
| phone ARS-112 (A / B) | **56.9 / 50.5 fps; worst 44 / 96; 0 / 4 frames > 50 ms** | 44.1 / 44.9 fps; **worst 102 / 92** | **624 / 609 ms** |

Still open on the phone:
- One ~85–100 ms frame per run in the car film, at about P 0.25–0.27: a draw callback, not attributed to a build step.
- The ~200 ms task in the desert band (P ≈ 0.12), which predates this work.

## ARS-113: the last ~0.1 s car-film frame

A profile showed that the gold light trails and the boulevard traffic fleet are created lazily inside a film frame. Their shaders then compiled in that same frame (~90 ms on a phone).

Fix: both are now compiled in parallel when they are created, and stay hidden until their programs are ready. This takes a few frames, early in the overview.

| Run | Car start | Car film | Long tasks after P 0.1 |
|---|---|---|---|
| desk2x ARS-112 | 55.5 fps; worst 32 | 60 fps; worst 19.1 | 1, 62 ms |
| desk2x ARS-113 | 55.4 fps; worst 29.2 | 60 fps; worst 20.3 | **0** |
| phone ARS-112 (A / B) | worst 44 / 96 | 44.1 / 44.9 fps; worst 102 / 92 | 624 / 609 ms |
| phone ARS-113 (A / B) | worst 109 / 126 | 44.0 / 42.3 fps; **worst 72 / 78** | **417 / 420 ms** |

Left on the phone: one ~90 ms task at the end of the stage-1 build, P ≈ 0.21. It is the scene setup after the geometry: far-city boxes, sky and labels. Its place moves from run to run: sometimes it falls in the car-start band (both ARS-113 runs) and sometimes just before it (ARS-112).

## ARS-116: scroll effort and lurches after day 1 (owner: "huge effort to scroll", "some lags")

Measured with `harness/bench_scroll_feel.mjs`: real wheel or swipe input, from a cold cache, at 30 Mbps. Lenis itself was not the cause. It passes wheel input 1:1 (at 1× pixel density, 1000 px of wheel input moved the page exactly 1000 px). Headless Chrome at 2× reports wheel deltas at half size, so the harness uses `desk1x` for distance.

The cause was the scroll gate at the end of the horse walk, which holds the story until the car scene can draw.
- While it held, the page kept scrolling underneath. On the live site, a phone swiped 4.3 screens for nothing during a 4.8 s hold. The story then raced to catch up, in jumps of 7.6%, 13.5% and 4.1% of the whole story.
- ARS-111 had made the hold longer: the gate also waited for the GPU warm-up, for up to 3 s.

Fixes:
- While the gate holds, scrolling past it is taken back at once. The "Preparing the next scene" note shows, and the story carries on from the gate.
- The gate opens as soon as the car scene is built and its still picture is up. The still covers the warm-up, which is now capped at 1.5 s.

| Phone, 30 Mbps, day-1 release | Story standing still while scrolling | Screens scrolled for nothing | Story jumps |
|---|---|---|---|
| live (274f867) | 4.7 s | 4.3 | 5 (up to 13.5%) |
| fixed (two runs) | **1.6 s** | **0** | **0** |

Desktop (desk1x, 30 Mbps): no stall and no jumps, before or after.

## ARS-118: Scene 08 charging cable lay 4–6 cm inside the floor (owner 2026-12-10)

Measured in Blender (read-only ray casts at frame 1200): the cable's lowest point was z 0.099 against a parking floor at 0.150 and an entry apron at 0.172. Two causes in `a07_scene08_ev.py`: the ground height came from the car's root (not from the floor), and the smooth curve dipped between control points.

Fix: the script now ray-casts the real floor under each ground point and clamps every vertex of the finished tube to floor + 2 mm. Re-run on the services work copy (it backs up first), then `ARS_OUT=services_d_raw ARS_FIRST=961 ARS_LAST=1200 … export_car_web.py` and `node scripts/pack_car.mjs services_d_raw scene08`. After: lowest point 0.152 (floor 0.150). On the page the cable lies on the floor from the wall box to the plug in the rear-left port, and the wall box shows green "CHARGING 68%". `docs/audit/2026-12-08/` page check: ends on Scene 08, no `scene09`–`scene11` requests, 0 console errors.

**ARS-118 follow-up (owner 2026-12-10, second look):** the first fix still let the cable cross the green EV bay line underneath it. The bay paint sits 3 cm above the parking floor (z 0.173–0.183 against 0.150), so the cable at floor level passed through the paint. The script now treats the paint and the floor text as surfaces too, and the cable rides on the highest surface within 6 cm of each point. Checked after the re-run: 320 cable vertices near the floor, none below any surface (lowest is 2 mm above). Page check at the end shot: the cable lies over the green line and the floor.

**ARS-118 third pass (owner 2026-12-10):** the cable ran along the green line for 40 cm at a shallow angle, so the tube sat half under the paint strip. The path now runs along the wall on the dark floor and crosses the strip once, straight across (checked with read-only Blender renders from above and from a low angle; 920 cable vertices near the floor, none below a surface). On the page the cable lies on the floor in front of the wall box base and goes behind the nearest bollard where it crosses the line.

**ARS-118 fourth pass (owner 2026-12-10, "still not fixed"):** at 3x size the cable was on the floor but read as a hole: near-black rubber on a charcoal floor, no contact shadow. Rubber is now graphite (0.09, roughness 0.38), the cable radius 1.6 cm, and a soft 40 % black contact-shadow strip lies under the part on the floor. Page check at 3x: the cable reads as resting on the floor and passes over the green line.
