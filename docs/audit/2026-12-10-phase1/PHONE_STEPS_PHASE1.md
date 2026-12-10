# Phase 1 — phone steps (vivo V23e)

ARS-120 · 2026-12-10. Same setup as Phase 0 (`../2026-12-10-phase0/PHONE_BENCHMARK_STEPS.md`): same Wi-Fi, charged above 50 % and unplugged, other apps closed, Chrome. Results reach the Mac by themselves ("saved on the Mac").

The Mac serves the Phase 1 diagnostics build. Every run compares the same build twice:

- `p1=off`: the Phase 0 behaviour;
- without it: the Phase 1 changes.

## Run A — first visit, Phase 1 off vs on (cold shader cache), about 6 min

The shader stall (item 1) shows best on a first visit, so each of these runs in a new **Incognito** tab. Incognito starts without the files and compiled shaders the normal tabs have kept.

1. Chrome menu (⋮) → **New Incognito tab**. Open `http://192.168.1.3:3193/arsann-website/en/?hud=1&p1=off&v=11`.
2. Wait for the globe and the panel. Tap **Checkpoints quick**. Wait for "saved on the Mac".
3. Close **all** Incognito tabs (the tab switcher → Incognito → close all).
4. New Incognito tab. Open `http://192.168.1.3:3193/arsann-website/en/?hud=1&v=12`. Tap **Checkpoints quick**. Wait for "saved on the Mac".
5. Close all Incognito tabs. Repeat steps 1 to 4 once more in the opposite order: on (`&v=13`) first, then off (`&p1=off&v=14`).

## Run B — going back to the Earth (item 2), about 4 min

Normal tab:

1. Open `…/en/?hud=1&p1=off&v=15` and tap **Pass reverse**: the story from the end back to the Earth.
2. Then open `…/en/?hud=1&v=16` and tap **Pass reverse** again.

## Run C — scrolling with Phase 1 on, about 4 min

1. Open `…/en/?hud=1&v=17`.
2. Tap **Pass normal**.
3. Then tap **Pass fast**.

## Run D — visibility experiment (item 5), about 8 min

Do this only if the Mac says the visibility table is ready.

1. Open `…/en/?hud=1&p1=+pvs&v=18`, tap **Checkpoints quick**, then **Soak 5 min**.
2. For comparison, open `…/en/?hud=1&v=19` and tap **Checkpoints quick**.

## Arabic

Open `…/ar/?hud=1&v=20` and tap **Checkpoints quick**. This also completes the Arabic run Phase 0 left open.

## Why the `&v=` numbers

Each number makes the phone fetch the page again instead of reusing one cached from an earlier build. The value itself means nothing.
