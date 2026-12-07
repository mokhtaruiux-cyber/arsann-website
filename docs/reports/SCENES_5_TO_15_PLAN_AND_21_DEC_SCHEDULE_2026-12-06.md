# Scenes after the car: reference review, order, city placement and the 14-day plan to 21 December

Written 2026-12-06, revised the same day after a frame-by-frame review of the reference at desktop size (1512×900). Proposal only: nothing here is built, and nothing changes without the owner's OK (CLAUDE.md §3). This extends master plan §27 and is summarised in master plan §28.

**Owner decision, 2026-12-06:** the remaining scenes are made **the way the existing ones are made**: Blender production (Claude, owner-approved work copy), preview video and owner approval, export with the existing pipeline (`scripts/export_car_web.py`, `scripts/bake_car_web.py`, `scripts/pack_car.mjs`, `scripts/encode_ktx2.mjs`), then web integration (camera, labels, copy, sound, timing, performance). No scene is rebuilt as hand-written geometry. Website engineering still never edits a `.blend` (CLAUDE.md §2).

## 1. The reference, frame by frame

The reference (`arsann-world-immersive.mo3ezf-king.chatgpt.site/en/`) is 15 sections and 53,550 px tall at 1512×900 (about 59 screens). It is a **structure and content reference**. Its look is plain block geometry; ours stays the approved Blender look. The page height in screens is given per section.

| Ref | Screens | What happens on screen | Labels and UI | Text |
|---|---|---|---|---|
| s01 Origin | 6 | Night desert road from ground level; years count 2017 → 2019 → 2026 bottom left; skyline and street lamps appear at 2026 | Year counter with one line under each year | "A journey begins." "Footsteps become road markings" |
| s02 Saudi Arabia | 3.5 | Top-down sand map of the Kingdom; camera moves along the Red Sea coast; dashed gold/blue links between cities | Jeddah, Riyadh, Makkah, Madinah, AlUla, Yanbu, Tabuk, Abha | "Built in Saudi Arabia. Moving with it." "Eight cities. One operating standard." |
| s03 The Arsann city | 2.5 | Drop from the map into a daylight city overview; boulevard with trees, ring building, towers | Service labels: Hotel · Valet, Car park · Paid parking, Office tower, Hospital, Street · Meters | "Every service, a place in the city." |
| s04 Paid parking | 4.5 | Camera at the **open side of a multi-level garage**, then inside: car approaches the entry lane, drives under the barrier to its bay | **ANPR** camera on a pole at the lane; **Barrier 02** (striped arm with an entry terminal and an orange pay station); **Guidance** board hanging from the ceiling (L1/L2/L3 free-space counts); dome CCTV on the ceiling; **Bay B-14** with its floor sensor. Service list bottom right: Paid parking, Ticketless access, ANPR, Digital payments, Parking guidance, Occupancy management | "Parking. Without the friction." |
| s05 Valet | 3.5 | Hotel drop-off canopy (porte-cochère) with one column; valet at a podium; car arrives, is driven off along the hotel façade | Digital ticket | "Hospitality, engineered." "Registered, parked, returned — every step an event." |
| s06 On-street | 3.5 | Low camera along a street: angled bays with floor sensors, meters on the pavement, buildings and trees | Street · Meters, Meter, Payment, Sensor | "One street. One system." "Meters, sensors, payment, monitoring." "Not a catalogue of devices — one ecosystem operating together." |
| s07 EV charging | 3.5 | From inside the garage edge: three chargers with green screens facing the street; parked EV; then out to the street-side EV bays | EV · Off-street, EV · On-street. List: Off-street EV charging, On-street EV charging, Charger · vehicle · session, Payment, Occupancy | "Park. Charge. Move." |
| s08 Steam wash | 2.5 | Open lot; canopy with four posts; attendant with a steam lance, steam unit, tyre, car | Steam wash | "Steam. Not water." "A premium amenity inside the journey." |
| s09 Infrastructure | 4.5 | Back inside the garage, a slow pass past each device: barrier arms, entry/exit terminals, guidance gantry (L1 47, L2 113, L3 FULL), ANPR cameras, columns and bays | 8-item list in two columns: ANPR cameras, CCTV, Barriers, Parking meters, Space sensors, Digital signage · guidance, Entry & exit terminals, Payment systems · EV chargers | "The hardware of arrival." |
| s10 Digital layer | 4.5 | The same city at **night as a glowing grid** (wireframe-like), top view, car light moving; then **four glass panels** fade in around the headline | Panels cycle through 8 sets: Live occupancy · Site 042 (1,284/1,520, B1–B3 rows), ANPR · Entry 02 (3.1 s avg, plate log), Valet operations · Hotel (38 in custody), EV charging · Level 1 (6/8 in use), Revenue · Site 042 (18,420 SAR today), Device health · All sites (212/214 online), Parking duration · Street (1 h 42 m), Steam wash · Active bay (27 washes today) | "One operating system. Every movement." "The physical city, as the Arsann Parking OS sees it." |
| s11 App | 3.5 | Phone floats in the night grid city; the destination is chosen and the camera **flies to that garage** (multi-level, cut open) | Phone: Jeddah · 14:02, Nearby list (Al Andalus Tower · P2 118, Mall car park · L1 236, The Hotel · Valet 38, King Abdulaziz Rd · Street 3), Navigate, Request valet, tabs Find/Pay/Charge/History. List: Find parking, Navigate, Enter, Pay, Request valet vehicle, Manage sessions, EV charging, Receipts · history | "The city in your hand." "Find. Enter. Pay. Request. Charge." "Select a destination on the phone — the city answers." |
| s12 Ticketless | 4.5 | Inside that garage at night, driver's eye view down the entry lane toward Barrier 02 and the guidance board; barrier opens | **5-step bar** along the bottom that fills as you scroll: Vehicle (RUH 4821) → Camera (ANPR 02 · read) → Arsann OS (matched · 0.4 s) → Account (paid · wallet) → Access | "No ticket. No stop. Just arrive." |
| s13 Scale | 3.5 | Back to the dark Kingdom map, cities as small lit clusters, dashed links | Alula, Madinah, Yanbu, Jeddah, Makkah, Riyadh, Abha; counters 100+, 10M+, 8, 24/7 that count up | "Across the Kingdom": Locations, Vehicle interactions a year, Saudi cities, Operations |
| s14 Sectors | 5 | Golden-hour top view of the city; camera hops district to district, one per sector | Counter 01/08 with a dash row | Hospitality (Valet, engineered.), Healthcare (High-throughput parking.), Retail (Guidance to the last bay.), Entertainment (Large-scale traffic management.), Business districts (Ticketless every morning.), Residential (Permits without paper.), Public parking (Smart meters, fair streets.), Events (Arrival at scale.) |
| s15 Future | 4.5 | Back to the desert road at dusk, skyline ahead; then the final card over the road | CTA buttons: Explore Arsann, Our solutions, Our projects, Contact; "Jeddah · Riyadh · Makkah", hello@arsann.sa | "2026 — The same road." "Where the horse walked, the corridor runs." "We don't just manage parking. We orchestrate arrival." "ARSANN — Saudi Arabia." |

Site-wide UI in the reference: top nav (Solutions → s04, Technology → s09, Projects → s13, About → s01, Contact → s15), a sound toggle, EN/AR, and a **Menu with a numbered scene index (01–15)** that jumps to any scene. That index is how the visitor explores freely at the end.

**Faults in the reference we must not copy:** the camera passes through columns in s04 (a column fills the screen); s12 opens on a black screen; the scene lags behind fast scrolling and shows the previous scene for a moment; labels are tiny and low-contrast.

### What the paid parking parts are (owner's question)

- **ANPR** (automatic number plate recognition) is a **camera**, not a sensor. It reads the plate at the entry lane and lets the OS open the barrier.
- **Bay sensors** are separate: a small puck in each bay, with a red or green light above, that reports whether the bay is taken.
- **The guidance on the wall** is the level sign at the entrance and over the lanes. It shows the free spaces per level (L1 47 / L2 113 / L3 FULL), and arrows lead cars to the free bays.
- **Barrier and terminals:** the striped arm plus the entry terminal and the pay station beside it.
- **CCTV:** dome cameras on the ceiling, separate from ANPR.

## 2. Done, partly done, missing

| Owner's list | Ref | Our build today | Status |
|---|---|---|---|
| Origin, Earth, cities | s01–s02 | Earth with shaders, labels, gold arcs | Done; the "Eight cities. One operating standard." message is not on our Earth yet (copy decision) |
| Dive, horse and man | — | Dive over Madinah, heritage desert | Done (shemagh camera fix awaits OK) |
| Car journey, city overview, garage arrival | s03 | Live car scene, garage bay | Done; check the overview labels cover every service (Hotel · Valet, Paid parking, Office tower, Hospital, Street · Meters, EV, Steam wash) |
| Paid parking | s04 | Garage exists; no ANPR pole, barrier with terminals, guidance board, CCTV domes, bay sensor lights | Missing |
| Valet | s05 | — | Missing |
| On-street | s06 | — | Missing |
| EV charging | s07 | — | Missing |
| Steam wash | s08 | — | Missing |
| Hardware of arrival | s09 | — | Missing |
| Digital layer and panels | s10 | — | Missing |
| App | s11 | — | Missing |
| Ticketless flow (vehicle → OS → access) | s12 | — | Missing |
| Numbers | s13 | — | Missing |
| Sectors | s14 | — | Missing |
| Corridor, final card | s15 | — | Missing |
| Menu with scene index and deep links | site | — | Missing |

Also missing for all new scenes: retiming to the new Figma, Arabic copy, sound, and loading and unloading.

## 3. Order and place in the city

Recommended story order. It keeps the reference order with **one change: the ticketless flow comes right after the hardware list**. The visitor sees the parts, then the parts working, then the camera rises into the night city. It also keeps the three garage scenes together, so the garage loads once.

| # | Scene | Place in the city (Blender V11 city) | Made from |
|---|---|---|---|
| 1–4 | Earth, dive, horse, car | as today | done |
| 5 | Paid parking | The garage where the car stops (Al Andalus Tower · P2 podium) | Batch A |
| 6 | Hardware of arrival | Same garage, slow pass past each device | Batch A |
| 7 | No ticket. No stop. | Same garage, entry lane, driver's eye | Batch A |
| 8 | EV charging | Garage edge (off-street) and the street bays outside it (on-street) | Batch A + B |
| 9 | Valet | Hotel block on the boulevard, canopy at the kerb | Batch B |
| 10 | On-street | Boulevard side street, first block after the car's route | Batch B |
| 11 | Steam wash | Open lot behind the garage | Batch B |
| 12 | Digital layer and panels | Whole city at night | Batch C |
| 13 | App | Night city, flying to the chosen garage | Batch C |
| 14 | Scale | Our own Earth/Kingdom view from Scene 01 at night, with counters | Reuse, no new Blender |
| 15 | Sectors | City overview at golden hour, one stop per district | Batch D |
| 16 | Corridor: "Where the horse walked…" | Desert road toward the skyline | Batch D |
| 17 | Final card, menu, free exploring | Same road | Web only |

Placement is a proposal; it is fixed on the city map with the owner on day 1. If a district is missing in the V11 city (hospital, mall, residential), the Blender team adds it in the batch that needs it.

**On the owner's suggestion (EV first, then wash):** EV and wash are short set pieces and good early wins, but Paid parking should come first. The car already ends in that garage, and the same garage dressing serves paid parking, hardware, ticketless and off-street EV. So **batch A = garage (paid parking, hardware, ticketless, EV off-street)**, then **batch B = street (EV on-street, valet, on-street, steam wash)**.

## 4. How each scene is made (the existing pipeline)

1. **Brief (web side, day before):** the shot list, camera beats, labels and the props needed, written against the reference frames above.
2. **Blender (Claude, in the services work copy):** dress the V11 web copy with the props, add one camera rail per scene that starts where the previous one ends, bake lighting, render a **preview video** for approval (rule: video before web export).
3. **Export (web side, from the approved file, read-only):** `export_car_web.py` → `bake_car_web.py` → `pack_car.mjs` → `encode_ktx2.mjs`, giving one manifest and packed stages per batch.
4. **Web integration:** progress store and length, labels (same style as the car labels), copy with the word rise, the HTML panels (hologram panels, phone, 5-step bar, lists, counters, sector cards; these are page UI, as the labels are today), sound, and the performance gate in §6.
5. **Review:** local production build, desktop and phone emulation, then the owner's OK before any push.

Batches let Blender export several scenes at once, so the web side never waits for one prop at a time.

## 5. The 14-day plan (Mon 7 Dec to Mon 21 Dec)

Two lanes, both run by Claude (decision 2026-12-06): **Blender lane** and **web lane**. The owner approves each preview video. The Blender lane is the critical path; every date below assumes its preview is approved the same day.

| Day | Date | Blender lane (Claude) | Web lane (Claude) | Performance (web, every day) |
|---|---|---|---|---|
| 1 | Mon 7 | Approve order, placement, label colour. Start batch A (garage props) | Batch A brief; 17-scene timeline (progress stores, `lengths()`), scene streaming and unloading | Baseline numbers for scenes 1–4 |
| 2 | Tue 8 | Batch A dressing | Menu with scene index and deep links | Shader pre-compile behind the loader |
| 3 | Wed 9 | Batch A rails, bake, **preview video A** | Batch B brief; 5-step flow bar and service lists | Visible-set data from the camera path (§6) on the car scene |
| 4 | Thu 10 | Batch B dressing | **Export and integrate A**: paid parking, hardware, ticketless | Mesh compression in the packer |
| 5 | Fri 11 | Batch B rails, bake, **preview video B** | A finish: copy, labels, sound, phone check. **Review 1** | Draw-call merge for the car overview on phones |
| 6 | Sat 12 | Batch C: night lighting variant of the city | **Export and integrate B**: EV, valet, on-street, wash | |
| 7 | Sun 13 | Batch C rails, **preview video C** | B finish; Batch D brief | Unloading check: memory flat after a full pass |
| 8 | Mon 14 | Batch D: sector stops, corridor road | **Integrate C**: digital layer, 8 panels, app phone. **Figma update due.** **Review 2** | |
| 9 | Tue 15 | Batch D rails, **preview video D** | Scale scene on our Earth view, counters | Night scene on phone |
| 10 | Wed 16 | Fixes from reviews | **Integrate D**: sectors, corridor, final card | |
| 11 | Thu 17 | Fixes | Retime all text to Figma. **Review 3** | Full-pass budget report |
| 12 | Fri 18 | — | Arabic and RTL, sound pass, reduced motion | |
| 13 | Sat 19 | — | Real phones (iPhone and a mid-range Android), fix list | Real-device numbers |
| 14 | Sun 20 | — | Bug bash, owner fixes, freeze | Final report |
| — | Mon 21 | — | Release with the owner's approval, `verify-deploy`, handoff | |

If the Blender lane slips by a day, batch D (sectors and corridor) moves to Thu 17 and the retiming to Fri 18. If it slips more, the cut list is: sectors as a lighter overview with one stop per sector shared between two sectors, then panels with 4 sets instead of 8.

## 6. Performance: game techniques, same quality

Games keep full quality by never drawing, loading or computing what the player cannot see, and by doing expensive work ahead of time. Our camera is on rails, which makes this easier than in a game: we know every frame in advance.

| Technique | What it does | Quality cost | Who |
|---|---|---|---|
| **Precomputed visibility per camera segment** (game "PVS") | From the exported scene, work out which objects are visible on each stretch of the rail; draw only those | None (invisible objects only) | Web, from exported files |
| **Level streaming** | Load the next batch in the background during the current scene; unload the one two scenes back; shared parts kept by reference count | None | Web |
| **Baked lighting and shadows** | Light, AO and shadows baked in Blender into textures; no live shadow maps | None (it is the Blender look) | Blender lane bakes, web uses |
| **GPU-compressed textures (KTX2)** | 4–6× less GPU memory and faster upload; already used on Earth and desert | None visible at the same size | Web (`encode_ktx2.mjs`) |
| **Mesh compression** | Smaller downloads, decoded off the main thread | None | Web (packer) |
| **Instancing and merged static meshes** | Columns, lamps, trees, bays, chargers drawn in one call per kind | None | Web from export, or Blender marks instances |
| **LODs and far impostors** | Simpler meshes far from the rail only | None at the distances used | Blender lane |
| **Shader pre-compile** | Compile all materials behind the loader | None | Web |
| **Spread texture uploads over frames** | No single frozen frame at a hand-off | None | Web |
| **One scene draws at a time** | Hidden canvases stop | None | Web (done for car and desert) |
| **Dynamic resolution only under load** | Lower pixel ratio briefly when a phone drops under ~45 fps | Slight softness, phones only | Web (done) |
| **No per-frame allocations** | No garbage-collection hitches | None | Web |
| **Long cache with hashed file names** | Repeat visits near-instant | None | Web, needs a host or CDN decision (GitHub Pages caches 10 minutes) |

Budgets per new scene: download added ≤ 8 MB; ≥ 55 fps on the M2 Pro at 1512×982; no frame over 50 ms at a hand-off; phone ≥ 30 fps with the same art; GPU memory flat after a full pass (unloading works). A scene is not done until its row is measured.

Today's known numbers (audit 2026-12-05): about 22 MB downloaded for scenes 1–4 (the 53 MB in `public/textures/scene01` is mostly source files not sent to visitors); first-visit shader freeze up to 3 s; car overview about 780 draws on phones.

## 7. Risks

- **Blender lane throughput** is the critical path: four batches in nine days. Mitigation: briefs a day ahead, batches by location, and the cut list in §5.
- **Figma retiming** depends on the owner's update by day 8.
- **Copy** in the reference is a draft from another tool; PM/ARSANN own final English and Arabic.
- **Hosting** for long caching is an owner decision.
- **Real phones** are needed on day 13; without them phone numbers stay emulation-only.

## 8. Decisions needed on day 1

1. Story order, including moving the ticketless flow after the hardware list.
2. City placement in §3, and which districts the Blender lane must add.
3. Label colour: gold (current site) or neon blue (reference).
4. Hosting: stay on GitHub Pages or add long caching.
5. Who writes the Arabic copy.
6. ~~Blender lane availability~~ — Claude runs it (decided 2026-12-06).

## 9. Decisions, 2026-12-06 (owner)

- Plan approved. Work starts now (day 1 brought forward to the evening of 6 December).
- **Claude leads end to end, including the Blender lane; GPT is not involved.**
- New Blender work file approved: `scenes/scene-05-our-services/blender/ARSANN_City_v11_services_work.blend`, copied from `ARSANN_City_v11_car_web.blend` (sha256 `0e850873…`), plus one `.backup.blend`. All other `.blend` files stay read-only. Checksums of the city files before the work: `_backups/2026-12-06-services/city_blends_before.sha256`.
- Method approved: Python scripts build and place the props and cameras, and every step is checked with renders; preview video before any export.
- Defaults until the owner says otherwise: labels gold (as on the site now); hosting stays on GitHub Pages until the performance work shows caching is the bottleneck; Arabic copy drafted by Claude, reviewed by the owner/PM.

## 10. What the V11 city already has (read-only inspection, 2026-12-06)

The city file already holds most service set pieces from the Figma services frame (collection "05 | ARSANN Mobility Services (Figma 72:1514)"), plus the detailed garage the car ends in. Renders: `scenes/scene-05-our-services/blender/preview/existing/`.

| Set piece | In the file | Where (x, y) | State from renders | Needed |
|---|---|---|---|---|
| Garage interior (car's final bay) | Floor, ceiling, walls, columns, 166 luminaires, bay paint, wheel stops, 5 occupancy sensors with status lights, bay edge LEDs, "SMART PARKING · BAY 03 / VEHICLE DETECTED" sign, approach chevrons | x 87–108, y −36 to −6, ceiling 2.7 m | Good, approved look | Level guidance board, CCTV domes |
| Entry: ANPR portal, barriers, pay kiosks | Portal beam with 4 cameras, 3 barrier arms (Barrier 01 animated), kiosks with card readers, lane texts | y −47 to −55 | Good (seen in the car film at frame 172) | Labels only |
| Multi-storey car park | 21 deck slabs, 30 columns, bronze sunscreen | around (67, −38) | Good from the street | — |
| Hotel valet | Canopy, columns, slats, reception desk | around (64, 221) | Canopy enclosed by walls, no drop-off space visible | Open the drive-through, add valet podium and figure |
| Street meters | 4 meters with IoT sensors | spread −144…144 | One meter stands in the road | Move to the kerb, add bay sensors |
| EV charging | Canopy, 5 chargers with screens, cables | around (−94, −14) | Canopy floats over a roof; chargers hidden | Rebuild at ground level beside the car park |
| Steam wash | Building, portal, 3 nozzles | around (−116, 233) | Boxed in by walls, not readable | Rebuild as an open canopy with car and attendant |
| City overview labels | HOTEL VALET, HOSPITAL, CAR PARK, STREET METERS (Blender text) | overview | Good | Add EV and STEAM WASH |

## 11. Batch A brief (garage): paid parking, hardware, ticketless

**Start:** exactly the car film's last camera (frame 240, camera at 98.3, −26.0, 2.05, looking at bay 03).

**Scene 5, Paid parking (about 10 s, 240 frames):** the camera lifts off the car, tilts up to the green bay sensor, then turns and tracks back down the aisle past free and taken bays (edge LEDs, sensor lights) to the entrance. It passes under a new level guidance board, then ends looking out through the entry at the ANPR portal, barriers and pay kiosks against the street.
- Web labels: Bay sensor, Guidance, CCTV, ANPR, Barrier 02, Pay station.
- Service list: Paid parking, Ticketless access, ANPR, Digital payments, Parking guidance, Occupancy management.

**Additions in Blender:**
1. **Level guidance board:** double-sided, hung under the canopy at about (98, −33, 2.3). Rows L1/L2/L3 with counts, green for free and red FULL, matching the existing "SMART PARKING" sign style.
2. **CCTV domes:** three, on the ceiling over the aisle and the entry.
3. **Label anchors:** empties named `label | …`, exported as label points, the same way as the car labels.

**Scene 6, Hardware of arrival, and Scene 7, Ticketless:** these reuse the same garage. Proposal to keep scenes short:
- **Hardware:** a short pass across the entry from outside: portal, barrier, kiosk, guidance and sensors, with the 8-item list.
- **Ticketless:** a second car approaching lane 02 at driver's eye, with the existing barrier opening animation and the 5-step bar.
- Final lengths are decided after the scene 5 preview.

## 12. Status, 2026-12-07 (evening)

- **Live on the local page (branch `services/2026-12-07-batch-a`, not pushed):** Scene 05 Paid parking, Scene 06 Hardware of arrival.
- **Owner decisions:** no preview videos (review on the page, replaces "preview video" in §5 and §9); steady gentle camera like Scene 05; real hardware modelled in Blender;
  garage text in the site typeface; full car models around the garage; bay 03 sign with real margins.
- **Scene 07 Ticketless:** uses entry lane 01 and Barrier 01, the barrier the web already animates per frame; the car does not stop ("No stop"), the barrier
  opens as the plate is read. 5-step bar as in §1 s12. Daylight, like the rest of batch A (no night variant unless the owner asks).
- Handover with the continue prompt: `docs/handoff/HANDOFF_2026-12-07.md`.
- **Update, late 2026-12-07:** Scene 07 Ticketless (ARS-089) and Scene 08 EV charging (ARS-090) built and on the local page. In Scene 08 our own car
  reverses into an EV bay and plugs in (owner). Garage floor unified to one charcoal material; car tyres rest on the floor; wheels spin and steer on the web.
  Next: owner review of 05–08, phone test, then batch B (valet, on-street incl. on-street EV, steam wash).
