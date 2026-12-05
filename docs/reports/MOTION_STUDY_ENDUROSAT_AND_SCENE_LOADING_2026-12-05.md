# Text motion study (endurosat.com/space-service) and scene loading

Studied 2026-12-05 from the live page and its public script. We reuse the technique and timing values, not their code or assets.

## Their stack
GSAP + ScrollTrigger + SplitText, Lenis smooth scroll, a fixed stage with tall "spacer" sections, a manifest-based asset preloader (per-asset `preload` flag, manifest dependencies). We already ship GSAP 3.15 (includes SplitText) and Lenis.

## Core pattern: two timelines per text block
1. **Enter (time-based, not scrubbed).** Plays when the section starts: `scrollTrigger {start:'top top', end:'bottom top', toggleActions:'play none none reset'}`. The reveal always runs at full speed, even if the user scrolls fast.
2. **Leave (scroll-scrubbed).** `scrub: true`, positions below are fractions of the section scroll.

Text is split into lines/words with a clip mask, so words rise from behind a hard edge.

## Keyframes (GSAP values)
| Use | From → to | Duration | Ease | Stagger | Start |
|---|---|---|---|---|---|
| Container lift | y 60 → 0 px | 0.6 s | power3.out | - | 0 |
| Big title, word rise | y 150% → 0 | 0.8 s | expo.out | 0.06-0.08 | 0 |
| Subtitle, word rise | y 150% → 0 | 0.8 s | expo.out | 0.06 | 0.1 |
| Compact title | y 150% → 0 | 0.6 s | power2.out | 0.04 | 0 |
| Lines, vertical | y 150% → 0 (+ opacity 0→1, 0.3 s) | 0.6 s | expo.out | 0.04 | 0.2 |
| Lines, horizontal | x 150 (or 80/50) → 0 (+ opacity, 0.3 s) | 0.6 s | power3.out | 0.04 | 0; subtitle +0.1 |
| Letter colour sweep (on enter) | color #161B21 → #fff | 0.4 s | power1 | 0.01 per char | 0 |
| Letter colour sweep (scrubbed reading) | from #161B21 | scrub, end 'bottom 10%' | power1.out | 0.015 per char | - |
| Leave, title lines | y 0 → -150% | 0.25 | power2.in | 0.02 | at 0.73 |
| Leave, title opacity | 1 → 0 | 0.22 | - | 0.04 | at 0.70 |
| Leave, subtitle lines | y 0 → -150% | 0.25 | power2.in | 0.02 | at 0.83 |
| Leave, horizontal variant | masks x 0 → -80 | scrub | - | - | late |
| Block fade (scrubbed) | opacity 0→1 in 0.15; 1→0 in 0.3 near the end | scrub | none | - | - |

## Mapping to ARSANN (proposal, not applied yet - needs owner approval of the look)
| ARSANN text | Treatment |
|---|---|
| Scene 1 hero title and supporting line | Word rise (title) + subtitle +0.1 s; leave with lines up before the clouds |
| "A journey begins." / year | Word rise, expo.out |
| Scene 3 heritage copy | Horizontal lines; Arabic enters from the opposite side |
| Rein / "Arsann" meaning | Scrubbed colour sweep |
| Car and parking messages | Compact title preset |

Arabic: split by **words and lines only**, never characters (letter splitting breaks Arabic joining). Reduced motion: opacity only. Wait for `document.fonts.ready` before splitting (`autoSplit: true`).

## Scene loading ("no scene arrives unready")
Problem found: the loader waited only for the Earth. The desert mounted 2.5 s later (never eagerly on slow links), the car frames started late, and a failed desert model was not retried.

Implemented on branch `feature/scene-readiness-2026-12-05`:
1. A readiness registry (`src/lib/engine/readiness.ts`): each scene reports when it can draw.
2. Everything is fetched in story order in the background: Earth → desert → car. Slow links also preload, later and one frame at a time for the car.
3. Scroll gate: if the visitor reaches a scene that is not ready, the picture holds at the hand-off (under Scene 1's cloud cover, or on the last desert shot) with a small "preparing" indicator, then glides on.
4. The gate gives up after 15 s, so nobody is ever trapped.
5. The desert model retries three times.
