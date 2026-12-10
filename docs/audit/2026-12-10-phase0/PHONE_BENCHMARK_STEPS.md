# Phase 0 — phone benchmark steps (vivo V23e and other phones)

ARS-119 · 2026-12-10 · No USB cable and no developer options are needed.

## On the Mac (Claude does this)

```bash
cd ~/ARSANN/website && PERF=1 REBUILD=1 scripts/preview-lan.sh lan-perf 3193
```

This builds the diagnostics version. It is the live site plus the measuring panel, and is never deployed. The script prints the address. Results the phone sends are saved on the Mac in `website/perf-results/device-runs/`.

## On the phone

**Before you start**
1. Use the same Wi-Fi as the Mac.
2. Charge the phone to more than 50 % and unplug it. Charging changes the speed.
3. Close other apps. Use normal brightness. Turn off battery saver.
4. Let the phone sit for 5 minutes if it is warm.
5. Use Chrome. Keep the phone upright and do not touch the screen while a run is going.

**Run 1 — first visit (cold), about 2 min**

1. Open `http://192.168.1.3:3193/arsann-website/en/?hud=1`. The address works only while the Mac script runs.
2. A dark panel shows at the top left. Wait until the first line shows `earth · P 0.0000` and the globe is visible.
3. Tap **Checkpoints quick**. The panel shrinks to one line and the page jumps through 10 views by itself, about 6–10 s each.
4. When the panel opens again it shows a table, and then either "saved on the Mac" or "not sent".
   - If it says "not sent", tap **Copy** and paste the text into the chat.

**Run 2 — switch matrix (which feature costs what), about 15–25 min**

1. Tap **Matrix quick**. The page reloads 9 times. Each time it changes one setting, then measures the same 10 views:
   - very low resolution;
   - no shadows;
   - no anti-aliasing;
   - no procedural detail;
   - no atmosphere, clouds or steam;
   - no reflections;
   - culling forced on for every object.

   The last reload repeats the baseline, to show whether the phone slowed down as it warmed up.
2. Do nothing until the panel opens again with the comparison table and "saved on the Mac".

**Run 3 — real scrolling, about 4 min**

1. Tap **Pass normal** (90 s, the whole story at reading speed).
2. When it finishes, tap **Pass fast** (25 s, flick-through speed).
3. Each pass sends its result automatically.

**Run 4 — heat over time, about 6 min**

1. Tap **Soak 5 min**. It keeps the heaviest view, the city overview, moving for 5 minutes.
2. The phone may get warm. That is what this run measures.

**Run 5 — warm start, about 2 min**

1. Close the tab and open the same address again. Files now come from the phone's cache.
2. Tap **Checkpoints quick** once more.

**Arabic (optional), about 2 min**

1. Open `http://192.168.1.3:3193/arsann-website/ar/?hud=1`.
2. Tap **Checkpoints quick**.

## If something goes wrong

- **Panel missing:** check that the address ends in `?hud=1`.
- **Stuck on the ARSANN logo after the Mac restarted the server:** the phone reused its cached page from the previous build (the server, like GitHub Pages, lets pages be kept for 10 minutes). Add `&v=` and any new number to the address, for example `?hud=1&v=3`.
- **Page does not load:** check that the phone and the Mac are on the same Wi-Fi and that the script is running on the Mac.
- **A run seems stuck:** a view waits up to 90 s for its scene to load. Tap **+** to open the panel, then **Stop**. Then tap **Copy** or **Download** to keep what was measured.
- **"not sent":** tap **Copy** and paste into chat, or tap **Download** and send the file.

## What the phone can and cannot measure

| Measured | Not available on Android Chrome |
|---|---|
| Frame times (median, p95, p99), dropped frames, long frames | — |
| Main-thread time, long animation frames (blocking) | — |
| Draw calls, triangles, drawing-buffer size, pixel ratio | — |
| Renders while a canvas is hidden | — |
| Shader link waits, load and ready times | — |
| JS heap (Chrome only) | — |
| GPU memory: allocation **estimate** only | Real GPU memory use |
| — | GPU time per frame (`EXT_disjoint_timer_query_webgl2` missing) |

On the phone, GPU cost is **inferred**. Each switch is compared with the baseline on the same phone, and the drift run checks heat.

Lower resolution alone does not prove a GPU limit. It has to agree with the other switches and with the main-thread time.
