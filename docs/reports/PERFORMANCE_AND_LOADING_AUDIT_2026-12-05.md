# Performance and asset-loading audit — 5 December 2026

Live release audited: `8c7e557` (verified with `scripts/verify-deploy.mjs`). Previous release: `1fb2286`.

## How it was measured

Headless Chrome on one Mac, Metal. Desktop 1728×1117 @2×; phone is an **emulation** (390×844 @3×, CPU 4× slower, 9 Mbps / 80 ms). No real phone was tested.
The macOS shader cache cannot be reset, so only the first run after a shader change shows the true first-visit cost.

## Verdict

| Area | Result |
|---|---|
| Load to first Earth | Unchanged |
| Scrolling smoothness | 60 fps on average; reverse and jump passes clean |
| Desert hand-off | **Freezes for about 0.5 s (desktop) / 0.85 s (phone emulation).** Fixed locally, not published |
| First visit with new shaders | **One 3.2 s freeze** seen on desktop |
| Scene completeness on 4G | Holds for about 13 s under the clouds, then arrives complete |
| Scene completeness on a 1.6 Mbps link | **Not guaranteed:** the 15 s limit expires and the visitor passes without the desert |
| Failed requests | None |

## Before and after the release

| | `1fb2286` | `8c7e557` |
|---|---|---|
| Ready, desktop cold / warm | 4.01 s / 2.79 s | 3.90 s / 2.77 s (repeat cold 4.28 s) |
| Ready, phone | 4.94 s | 5.07 s |
| Downloaded before first Earth, desktop / phone | 1.57 / 2.50 MB | 1.58 / 2.50 MB |
| Layout shift | 0 | 0 |
| Worst frame, desktop forward pass | 638 ms cold, 901 ms warm | 3,153 ms first cold, 554 ms repeat cold, 989 ms warm |
| Worst frame, phone forward pass | 664 ms | 1,128 ms |
| JS heap after 3 cycles | 20.4 MB, stable | 20.0 MB, stable |
| Desert GPU textures | 217 MB | 271 MB |

The 3,153 ms frame is 2.9 s of shader linking for shaders this machine had not seen. The old release had already run here many times, so the two "cold" figures are not like for like.
The extra 54 MB is expected from the new release's larger shadow map and sand tracks; it was not isolated by measurement.

## What the visitor downloads (full pass, about 22 MB over the network)

| Part | Size |
|---|---|
| Scene 04 car frames (174 requests) | 8.45 MB |
| Desert models: `heritage-blender.glb` 3.7 MB compressed, `horse.glb` + `man.glb` 2.6 MB | 6.5 MB |
| Desert ground textures (normal map alone 3.3 MB) | 5.7 MB |
| Earth model and textures, desktop / phone | 0.85 / 1.6 MB |
| JavaScript, fonts, CSS | 0.73 MB |
| Sound (only if switched on) | 0.55 MB |

GitHub Pages caches for 10 minutes only (`max-age=600`).

## Findings

1. **Desert first frame (fix ready).** `Scene03BlenderCanvas` reported "ready" as soon as the model parsed, so shaders, textures and geometry were all prepared on its first visible frame.
2. **The 15 s limit lets slow visitors through.** Raising it means a longer wait; the better lever is fewer bytes (finding 4).
3. **The hold contradicts master plan §12 rule 1** ("progress is never blocked"). The release holds the story position at the cloud cover until the next scene is ready. §12 asks for the cover to be held while progress stays live. Needs an owner decision: change the code or the rule.
4. **Two sets of desert characters are downloaded.** The dive uses the old `horse.glb` and `man.glb`; the walk uses the new model. Using one set would save about 2.6 MB. This changes what is seen during the dive, so it needs approval.
5. **Memory and geometry are over budget.** The new model has 297k triangles and mostly 2048² WebP textures that expand uncompressed on the GPU. KTX2 packing would cut that memory; the character budget (§9.2) is 60k triangles. Three WebGL contexts against a target of 1.

## Against the provisional budgets (§15)

| Metric | Budget desktop / phone | Published | With the local fix |
|---|---|---|---|
| Worst desert hand-off frame | ≤ 50 / ≤ 100 ms | 533–550 / 800–883 ms | 117–133 / 167 ms |
| WebGL contexts | 1 | 3 | 3 |

The fix improves the hand-off a great deal but still misses the budget.

## Local fix (branch `stabilization/desert-prewarm-2026-12-05`, not committed, not published)

Before reporting ready, the hidden desert canvas now compiles its shaders and shadow shaders asynchronously, uploads one texture per frame, then draws one mesh per frame.

Three runs per build, shader cache warm, every frame counted:

| | Published | Fixed |
|---|---|---|
| Worst frame scrolling into the desert, desktop | 550, 533, 533 ms | 133, 117, 133 ms |
| Same, phone emulation | 850, 883, 800 ms | 167, 167, 167 ms |
| Phone: total time in frames over 50 ms while waiting | 283–350 ms | 417–567 ms |
| Desert ready after the loader, desktop / phone | 8.4 / 12.5–12.7 s | 9.3 / 13.6–13.7 s |

Cost: the desert is ready about 1 s later. Desktop screenshots of three desert positions look the same as the published build. The first-visit shader cost with a cold cache was not re-measured for the fix.

## Not covered

Real phones (including iOS Safari), listening to the sound, and Arabic-page performance.

## Blender files

70 of 71 checksums match the baseline. `ARSANN_City_v11_Kingdom_Centre.blend` differs; it was last written on 30 November at 23:04, before this work.

## Later the same day: landing and gold link (local, not published)

The horse scene's desert now renders the whole dive, so `horse.glb`, `man.glb` and the desert ground textures are no longer loaded (this resolves finding 4). The gold digital link replaces the plain cross-fade into the car.

Same fair test as above, two runs, export build: worst frame while scrolling dive and desert **17 ms** on desktop and phone emulation (published: 533–550 / 800–883 ms). Desert ready after the loader: 9.6 s desktop, 6.7–6.8 s phone (published: 8.4 / 12.5–12.7 s). Time in frames over 50 ms while waiting on phone: 617–700 ms (published: 283–350 ms).

## Later: Scene 01 v4 Earth on the web (local, not published)

The approved v4 Blender edit is now on the website: sea-depth NASA colours, sharper KSA/Gulf tile, real satellite clouds cleared over Arabia, the v4 camera dive and its cumulus fly-through. The same cloud sprites cover the hand-off and the desert dive. Camera and cloud values were read from `scene01_origin_v4_work.blend` without saving it (checksum unchanged).

Export build, same machine, two runs, against the build holding the landing and gold-link changes:

| | Before | With v4 |
|---|---|---|
| First live Earth, desktop | 0.73 s, 1.70 MB | 0.78 s, 2.52 MB |
| First live Earth, phone emulation | 2.68 s, 2.65 MB | 3.27 s, 3.25 MB |
| Desert ready after the loader, desktop / phone | 9.6 / 6.8 s | 9.6 / 6.8 s |
| Worst frame, scrolling Earth, dive and desert | 17 ms | 17 ms |

The desktop figures were taken before the phone-only texture trim, which does not touch desktop files. Publication needs: NASA credit and licence wording confirmed (imagery from NASA GIBS / Blue Marble; see the scene's `textures/SOURCES.md`).
