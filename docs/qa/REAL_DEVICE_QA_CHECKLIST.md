# ARSANN — Real-device QA checklist (mobile is release-blocking)

Use this on physical devices. Browser emulation and automated Chromium runs do **not** count as mobile sign-off (master plan §16). Record one row per device in the results table at the end and attach the recordings.

## Setup (once per session)

1. **Build under test:** the URL you are given (local network URL of a test build, or the GitHub Pages URL once approved). Confirm the commit: open `<site>/version.json` (or view the page source and find `<meta name="arsann-build">`). Write the SHA in the results table.
2. **Devices, minimum:**
   - **A:** iPhone, recent (iOS 17+, e.g. iPhone 13–16), Safari.
   - **B:** small iPhone (SE 2/3 or 12/13 mini), Safari.
   - **C:** Android, mid-range (Pixel 6a–8 or Samsung A5x), Chrome.
   - **D:** iPad (any recent), Safari.
3. **Device state:** battery above 50%, Low Power Mode **off**. A second run with Low Power Mode **on** is optional. Close other tabs. Browser zoom at 100%.
4. **Recording:** turn on screen recording (iOS Control Centre, Android quick settings). Every test below produces one short recording.
5. **Desktop remote profiling (optional, best evidence):**
   - iPhone: Mac Safari → Develop → [device] → the page → Timelines (JavaScript & Events, Rendering Frames).
   - Android: Chrome on the computer → `chrome://inspect` → Performance panel.

## Local network preview (no deployment)

The engineer runs this on the Mac that holds the repository. The phone opens the printed address over the same Wi-Fi.

```bash
scripts/preview-lan.sh
```

- It builds the static export with production settings (ARSANN Studio excluded), unless that build already exists (`REBUILD=1` forces a rebuild). Then it serves the export under `/arsann-website`, the same way GitHub Pages does.
- It prints three addresses:
  - English: `http://<mac-ip>:3191/arsann-website/en/`
  - Arabic: `http://<mac-ip>:3191/arsann-website/ar/`
  - Build ID: `/version.json`. Check this commit against the one under test.
- Run both routes. Arabic at least covers tests 1, 2.1–2.4, 3.1–3.3 and 5.1–5.2.
- **Phone side:**
  - same Wi-Fi network, with no guest network, client isolation or VPN;
  - `http://` (not https);
  - clear the site data before a cold run.
- **Mac side:** allow the macOS firewall prompt for `node` the first time. The Mac must stay awake and on the same network.
- The local server is not a CDN. Compare first-load timings with each other, and not with GitHub Pages. Rendering, scrolling, viewport and rotation behaviour are representative.
- **Studio build for inspection only:** `STUDIO=1 scripts/preview-lan.sh lan-studio 3192`. Never use it for sign-off or timing.

## Tests

Mark each as **PASS** or **FAIL** and add a note. "Story position" means the scene you are in, e.g. "clouds over the globe" or "horse close-up".

### 1. First visit, cold (clear site data first)

- **iOS:** Settings → Safari → Advanced → Website Data → delete the site.
- **Android:** site settings → clear.

| # | Step | Expected (PASS) |
|---|---|---|
| 1.1 | Open the page in portrait | The brand loader covers the whole screen, with no white flash and no scrollbar |
| 1.2 | Swipe up and down while the loader is visible | Nothing moves underneath; after the loader the Earth starts at its first frame |
| 1.3 | Watch the loader leave | The hero words ("Guided arrival.", eyebrow, body) **rise into view as the loader fades**. They are not already sitting there |
| 1.4 | Note the time from tap to loader gone | Write it down in seconds |

### 2. Full-bleed viewport and toolbars (the release-blocking issues)

| # | Step | Expected (PASS) |
|---|---|---|
| 2.1 | Without touching, look at the top and bottom edges | The Earth image reaches both edges, with no uncovered strip and no other colour band |
| 2.2 | Make **one slow short swipe up** (about 2 cm) from the very top | The **Earth starts moving immediately**; the page itself does **not** slide like an ordinary web page first, and nothing above or below the stage becomes visible |
| 2.3 | Keep scrolling until the browser toolbar collapses (iOS bottom bar shrinks, Android URL bar hides) | The image still fills the whole screen (no strip at the bottom); text and progress ticks stay fully visible and do not jump |
| 2.4 | Scroll back up so the toolbar expands again | Same: no strip, no text jump, and the story does not skip |
| 2.5 | At the very top, pull down hard | No rubber-band gap above the stage and no pull-to-refresh |
| 2.6 | Rotate to landscape on an iPhone with a notch | The image goes under the notch area (full bleed); text, logo and buttons stay clear of the notch and the home indicator |

### 3. Scrolling quality

| # | Step | Expected (PASS) |
|---|---|---|
| 3.1 | Scroll slowly through the whole story (Earth → clouds → dive → horse → rein → car → garage) | No freeze longer than a blink. Note **where** any hitch happens |
| 3.2 | At the Earth → cloud → desert hand-off, scroll at normal speed | No visible freeze when the desert appears (this was a 2 s freeze on desktop before the fixes) |
| 3.3 | Fling fast to the end, then fling fast back to the top | Story frames stay coherent: no black frame, no missing horse or man, no white flash; the text matches the scene |
| 3.4 | Reverse slowly from the garage back to the Earth | Everything plays backwards correctly, same as forwards |
| 3.5 | Lift your finger mid-scroll | Motion settles naturally with native momentum, without stopping dead and without long floating |

### 4. Rotation and resizing

| # | Step | Expected (PASS) |
|---|---|---|
| 4.1 | Scroll to the clouds over the globe, then rotate to landscape | The **same scene** is shown after rotation, not a different one |
| 4.2 | Rotate back to portrait | Still the same scene |
| 4.3 | Repeat at the horse close-up | Same scene before and after |
| 4.4 | iPad: use Split View or Slide Over to change the window width, then go back | The story position stays the same |

### 5. Languages and layout

| # | Step | Expected (PASS) |
|---|---|---|
| 5.1 | Switch EN → AR with the language button, mid-story | The Arabic page opens at the same story position; text is right-to-left in Zarid Sans |
| 5.2 | In Arabic, read every text block through the story | No clipped words, no overlap with the progress ticks or the header, nothing under the notch |
| 5.3 | Same in English | Same |
| 5.4 | Open the Menu, then close it | The menu covers the screen and the story does not scroll behind it |

### 6. Stability

| # | Step | Expected (PASS) |
|---|---|---|
| 6.1 | Scroll the full story forwards and backwards 5 times | No reload, no "A problem repeatedly occurred" (iOS), no black canvas, and the page never switches to the still-image fallback |
| 6.2 | Switch to another app for 30 s, come back | The page resumes at the same position, with no black canvas |
| 6.3 | Note whether the phone gets **hot** after 6.1 | Write: cool / warm / hot |

## Results table

| Device / OS / browser | Build SHA | 1.4 load (s) | 1.x | 2.x | 3.x (hitch locations) | 4.x | 5.x | 6.x | Heat | Recordings |
|---|---|---|---|---|---|---|---|---|---|---|
| | | | | | | | | | | |

Send the table, the recordings and any Web Inspector / chrome://inspect traces. Gates that stay open until this table is complete are listed in the master plan (§17, "real-device gates").
