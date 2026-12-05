# Car scene — shot plan and web-weight audit (5 December 2026)

Work file: `scenes/scene-04-the-journey/arsann-city/ARSANN_City_v11_car_work.blend` (copy of City V11; the original is not touched).
Status: plan for the first blockout. Nothing exported to the website.

## Shot plan (preview timing, 24 fps; on the web the scroll drives it)

Cut to 10 seconds at the owner's request (240 frames). The gold corridor gates were removed; the road and city use realistic materials and palms.

| # | Seconds | Shot |
|---|---|---|
| 0 | web only | Rope turns gold up to the horse's halter, then a hard flash: we are in the car |
| 1 | 0–2.4 | Inside the car: the man and the wheel first, then the camera closes in on the road |
| 2 | 2.4–3.8 | Camera leaves the cabin and rises |
| 3 | 3.8–6.25 | City overview with gold labels and arcs, same style as the Earth landing |
| 4 | 6.1–7.2 | Camera dives from the overview to just behind the car |
| 5 | 7–8.2 | Close follow: barrier opens, the car passes |
| 6 | 8.2–10 | Close follow into the bay; sign changes to VEHICLE DETECTED at 8.9 s |

For the cabin frames only, the roof, header trim and mirrors are hidden so the road reads clearly.

Route: north on the central boulevard, right at the cross street (y ≈ −75), left into the garage lane, through the barrier (y = −52), park.

Overview labels (from the reference screenshot): OFFICE TOWER, HOTEL VALET, HOSPITAL, CAR PARK, STREET METERS.
The city has no hospital or hotel building yet; the blockout puts those labels on stand-in buildings.

Assumption to confirm: "holds the corridor" = hands on the steering wheel with the corridor ahead.

## Web weight

### The city as it is cannot run live in a browser

| Part | Triangles drawn | Instances |
|---|---|---|
| Vegetation | 229.8 million | 16,457 |
| Façade detail | 39.5 million | 4,158 |
| Vehicles | 4.7 million | 337 |
| Buildings, roads, other | 0.23 million | 1,256 |
| Street furniture | 0.02 million | 134 |
| **Total** | **274.3 million** | |

Also 89 images, 283.5 Mpx. Uncompressed on the GPU with mipmaps that is about 1.5 GB (calculated).

### Pre-rendered video is the lightest route

Measured on the current 174 car frames (1280×720); SSIM is against those frames, so it is a second-generation score.

| Format | Size | SSIM |
|---|---|---|
| WebP sequence (live today) | 8.45 MB | source |
| H.264, keyframe every 8 frames | 2.05 MB | 0.9845 |
| AV1, keyframe every 8 frames | 1.67 MB | 0.9847 |
| H.264, every frame a keyframe | 3.92 MB | 0.9821 |

**Recommendation:** render the scene in Blender, ship it as scroll-scrubbed video, and draw the gold labels and arcs live on top from exported camera data.

- The city can be made as realistic as wanted; the browser downloads pictures, not geometry.
- Labels stay sharp, translatable (Arabic) and identical in style to the Earth.
- Estimate, not measured: the new scene with a detailed city is a few MB (first estimated 3–7 MB for a 17 s cut; the 10 s preview file gives a measured starting point). Detail and fast camera moves raise the bitrate.
- Not yet measured: scrubbing smoothness on real phones (especially iOS Safari), and phone portrait framing. Keep an image-sequence fallback until measured.

### If the city must be live 3D later

Needed: impostor trees, façades as textures instead of modelled frames, car LODs, KTX2 texture atlases. Estimated target about 1–2 million drawn triangles and 10–20 MB download. Not prototyped, so treat as a rough estimate.

## Guidance for the realistic-buildings pass

- Model for the camera path: full detail only for what the descent and garage shots see.
- Keep trees and repeated façade parts instanced (render time and file size).
- Keep each building in its own named group so labels can be anchored to it.

## Live scene in the website — measured, 5 December 2026 (evening)

Branch `car/2026-12-05-live-scene`, local only, uncommitted. Supersedes the video-first recommendation above for the preview stage (owner wants to see it live first).

- Export: `scripts/export_car_web.py` (never saves the .blend) → `public/models/scene04/`. Viewer: `src/lib/scene04/carScene.ts`.
- Desktop gets the live scene; phones/touch keep the old image sequence. `?car=live` / `?car=old` force either.

| Part | Raw MB | Download MB (gzip) |
|---|---|---|
| Roads, garage, forecourt, street items | 13.1 | 5.9 |
| Hero car | 7.7 | 6.1 |
| Towers, shopfronts, signs | 5.5 | 1.9 |
| Driver | 3.3 | 2.8 |
| Low houses, trees, far city | 1.9 | 0.7 |
| Parked and traffic cars (lightened) | 0.6 | 0.3 |
| Instance positions + scene data | 5.1 | 0.5 |
| Textures (6) | 0.5 | 0.5 |
| **Total** | **~37.7** | **~18.8** |

Before optimisation: about 107 MB. 275 materials, all flat or procedural except 6 textures.

Measured on the M2 Pro, in-app browser, 1440×810, dev server: 720–790 draw calls and 15–17 M triangles per frame (shadow pass included); scrubbing about 31 fps, the same as the old image sequence in the same pane (so headroom is unknown); build 1.0–1.4 s in slices; long tasks up to 322 ms; one 996 ms hitch on a first scrub pass, not repeated; page JS heap about 380 MB; GPU geometry about 52 MB (estimate). `next build` (static export) passes. No console errors, EN and AR.

Not tested: real phones, other laptops, Safari, real network, deployed GitHub Pages.

Open: copy overlaps overview labels; overview labels are English in Arabic; less warm than Blender renders; on a slow link the 15 s scroll gate can release before the car is ready; HudHud screen is a mock-up and needs permission before publishing.

## Realistic live scene integrated (ARS-046, 5 December 2026, night)

Supersedes the section above. Source: `ARSANN_City_v11_car_web.blend` (web copy; driver seated 8.5 cm lower so the head is inside the car). The main work file does not have that fix.

- Full detail on every device, phones included. The old image sequence is kept for `?car=old` and browsers without `DecompressionStream`.
- `public/models/scene04/`: 9.5 MB on disk. Geometry is reordered and delta-packed (`scripts/pack_car.mjs`), same values.
- Files download in the background once the desert is ready and are kept in Cache Storage (`arsann-scenes`), versioned by `manifest.json`. Skipped when the browser reports data saving. This covers the car scene only.
- Still pictures show until the live scene is ready.
- ARS-047: the full-screen gold corridor gates are removed; the desert cross-fades into the car. The gold lead, halter glow and pixels stay.

Measured, in-app browser on the M2 Pro: first live view 1.2 to 1.3 s on localhost (static export under `/arsann-website`, and dev server); second load requests only `manifest.json`; with the first stage delayed 40 s the stills showed and the live scene then took over; 375x812 viewport mounts the live scene. In the separate comparison page: 11.3 ms per frame against 29 ms for the earlier live viewer at 1800x1012.

Not tested: real phones, Safari, a real slow network, the deployed site.

Open: portrait screens crop the cabin and the overview labels; "2026 — The same road." is hard to read over the dark cabin; header overlaps upper labels; labels are English in Arabic; the copy still says "corridor"; the cross-fade looks double-exposed halfway; the HudHud screen is a mock-up and needs permission before publishing.
