# ARS-125 loading and readiness: measurement scripts

These scripts produced the evidence in [LOADING_REPORT.md](../LOADING_REPORT.md). They read a site served locally, on the LAN or live, and change no asset.

| Script | What it does |
|---|---|
| `recorder.js` | In-page recorder, injected before any page script, the same on the Mac and on a phone. On one clock (ms since navigation) and against the story position it records: the scroll gate's message appearing and disappearing, readiness attributes, every WebGL context (and its loss), shader-link stalls, the scenes' own console lines, long tasks, every animation frame, and every request with its bytes over the network (0 = from cache). |
| `lifecycle.mjs <url> <out.json>` | Mac, headless Chrome with phone emulation: viewport 393×873 at DPR 2.75, touch, 4× slower CPU. It applies `--net 4g\|slow` and `--netinfo fast\|slow`, then scrolls with real touch gestures: `--pattern read` (swipe, pause, now and then a look back), `fast` or `bounce` (back and forth). Each run starts with a fresh browser; `--udd DIR` keeps the profile and cache for a repeat visit. |
| `phone-diag.mjs <url> <out.json>` | One real phone over adb and DevTools. It reads the device, the profile the site stored for it, and one reading pass with the same recorder, then dwells in the city. |
| `lifesum.mjs <out.json>` | Summary of a trace: the timeline, how often and how long the gate message showed, repeated requests, big downloads, and frame intervals per stretch of the story. Car-world frames are split into "no table" and "table on". |

## Vivo V30 Lite: targeted diagnostic (about 15 minutes)

It answers what the Mac cannot:
- the exact variant (model code, Android and Chrome versions);
- the GPU (Adreno 619 or 610) and its limits;
- whether Chrome draws at 120 Hz there;
- which quality tier the site chose and from which benchmark score;
- the real download timeline;
- the city's frame times without and with the visibility table, while loading and after.

1. **Owner, on the phone:**
   - enable USB or wireless debugging;
   - pair it (nobody else types a pairing code);
   - leave one Chrome tab open on the page to test.
2. **On the Mac:**
   ```bash
   adb -P 5038 devices
   ```
   ```bash
   adb -P 5038 forward tcp:9333 localabstract:chrome_devtools_remote
   ```
3. **Production, as the owner saw it.** Open the live site in that tab, then run:
   ```bash
   node --experimental-websocket docs/audit/2026-12-11-loading/harness/phone-diag.mjs 'https://mokhtaruiux-cyber.github.io/arsann-website/en/' perf-results/v30lite/prod.json
   ```
   The first line printed is the device model, the GPU, the display rate and the tier the site chose.
4. **The corrected build, from this Mac.** Serve it:
   ```bash
   node scripts/perf/serve.mjs $TMPDIR/arsann-builds/loadfix-a 3210
   ```
   Map the port to the phone:
   ```bash
   adb -P 5038 reverse tcp:3210 tcp:3210
   ```
   Open `http://localhost:3210/arsann-website/en/` in the tab. It is a secure context, so the scene store works as it does on the live site. Then run `phone-diag.mjs` with that URL.
   - The same build with `?p4=off` behaves like production, which compares the two on one origin.
   - `?profile=fresh` measures the device's tier again.
5. **Summaries:**
   ```bash
   node docs/audit/2026-12-11-loading/harness/lifesum.mjs perf-results/v30lite/prod.json
   ```
6. **End:**
   ```bash
   adb -P 5038 reverse --remove-all
   ```
   ```bash
   adb -P 5038 forward --remove-all
   ```
   ```bash
   adb -P 5038 kill-server
   ```

The scripts drive only the tab whose URL contains `/arsann-website/`, wake the screen every 5 s, and change no phone setting.
