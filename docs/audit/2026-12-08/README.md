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
