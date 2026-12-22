/** Scroll-to-scene progress maps. Each scene keeps its own 0..1 timeline (camera keys, copy windows, clouds); a warp only decides how much
 *  scroll each part of that timeline takes, so a passage can be made shorter without retiming the scene itself (owner, 2026-12-05:
 *  shorter clouds, a faster landing, less trackpad distance). Knots are [scroll share, scene progress], both rising from [0,0] to [1,1]. */
import { feature } from '@/lib/engine/features';

export type Warp = { f: (u: number) => number; inv: (p: number) => number };

function piecewise(knots: [number, number][], a: 0 | 1, b: 0 | 1) {
  return (x: number) => {
    const v = Math.min(1, Math.max(0, x));
    for (let i = 1; i < knots.length; i++) {
      const k0 = knots[i - 1], k1 = knots[i];
      if (v <= k1[a] || i === knots.length - 1) return k0[b] + (k1[b] - k0[b]) * (k1[a] === k0[a] ? 1 : (v - k0[a]) / (k1[a] - k0[a]));
    }
    return v;
  };
}
export const warp = (knots: [number, number][]): Warp => ({ f: piecewise(knots, 0, 1), inv: piecewise(knots, 1, 0) });
export const IDENTITY: Warp = { f: x => x, inv: x => x };

/** Scene 01: the Earth part keeps 90 % of the scroll, and the white cloud cover at the end (84 % .. 100 %) passes in the last 10 %, about half its previous distance. */
const EARTH_WARP_OLD = warp([[0, 0], [0.9, 0.84], [1, 1]]);
/** ARS-219 (owner 2026-12-21: "hold the last two Earth lines longer"), with the Earth at three scrolls (ARS-217, 150 vh): the scroll is
 *  shared by the lines, not by the globe's travel. Each line's full-on window (lib/scene01/timeline.ts) gets a stretch of scroll in which
 *  the globe barely moves: "Across the Kingdom." (0.64-0.68) 12 vh, "Every place, connected." (0.76-0.79) 18 vh, "Every arrival,
 *  handled." (0.86-0.89) 22 vh (they had 5, 5 and 3 vh). The opening and "Built in Saudi Arabia." take 63 vh (was 114), the clouds
 *  the last 8. ?p12=-threescrolls: the old map with the old length. */
const EARTH_WARP_HOLD = warp([[0, 0], [0.42, 0.58], [0.45, 0.64], [0.53, 0.68], [0.58, 0.76], [0.70, 0.79], [0.75, 0.86], [0.90, 0.89], [0.95, 0.93], [1, 1]]);
export const EARTH_WARP = feature('threescrolls') ? EARTH_WARP_HOLD : EARTH_WARP_OLD;
/** Scene 02, the landing over Riyadh. Owner 2026-12-13: keep the clouds, pass the bare high desert quickly and arrive at the horse and man.
 *  The landing shrank from 150 to 80 vh (lib/story/scenes.ts): the clouds keep about their scroll, the stretch between them and the horse
 *  (marker and gold arcs over empty sand) goes from 100 vh to 18, the final descent to the horse keeps about 40. */
export const DIVE_WARP_OLD = warp([[0, 0], [0.28, 0.25], [0.5, 0.75], [1, 1]]);
/** ARS-211 (owner 2026-12-21: "shorten desert landing and sand material ... land on next screenshot frame instead of first"): the landing
 *  no longer flies down from 12 km over bare sand. The camera starts at DIVE_START of the old descent (high over the horse and man, the
 *  dunes soft below, the same sand and look as the rest of the desert), the Earth's white fades into it with RIYADH marked on it, and it
 *  comes down to the horse as before. The scene's own 0..1 timeline is
 *  kept for everything that listens to it (the desert's fade-in, sound, car preloading, the phone film's frames): only the camera, the
 *  clouds, the marker and the scroll changed. Landing 80 -> 40 vh (lib/story/scenes.ts): the white fades in the first 5 vh, the descent takes 35.
 *  ?p12=-shortdive: the old landing (80 vh, DIVE_WARP_OLD, the 12 km dive). */
export const DIVE_START = 0.79;   // owner, 2026-12-21 (second pass): "remove first desert frames and start from second one": one desert look from the first frame
export const DIVE_WARP_SHORT = warp([[0, 0], [0.12, 0.1], [1, 1]]);
export const DIVE_WARP: Warp = { f: x => (feature('shortdive') ? DIVE_WARP_SHORT : DIVE_WARP_OLD).f(x), inv: p => (feature('shortdive') ? DIVE_WARP_SHORT : DIVE_WARP_OLD).inv(p) };
/** the camera's place in the old descent for a landing progress (the short landing starts at DIVE_START) */
export const diveCamera = (dive: number) => feature('shortdive') ? DIVE_START + (1 - DIVE_START) * dive : dive;
/** Scene 04, the car film (owner 2026-12-07: "camera feeling fix", the flight to the garage gentle, nothing else changed). Measured from the
 *  live camera: the climb to the city view (film frames ~70-100) and the drop to the garage (~140-190) change height by up to 40 % per frame.
 *  Those passages get more scroll (weight 1 + 3 x height-change rate, smoothed over ±10 frames, height changes below 4 m ignored); the drive's
 *  pace, the overview hold and the garage keep exactly their scroll. The car scene grows from 700 to 885 vh (lib/story/scenes.ts).
 *  Knots every 5 film frames; the first 8 % (desert cross-fade) keeps its 56 vh. */
export const CAR_WARP = warp([[0,0],[0.0633,0.08],[0.0785,0.0992],[0.0938,0.1185],[0.109,0.1377],[0.1242,0.157],[0.1395,0.1762],[0.1547,0.1955],[0.1699,0.2147],[0.1852,0.234],[0.2004,0.2532],[0.2156,0.2725],[0.2315,0.2917],[0.2534,0.311],[0.2869,0.3302],[0.3277,0.3495],[0.3657,0.3687],[0.3969,0.3879],[0.4219,0.4072],[0.4419,0.4264],[0.4586,0.4457],[0.4741,0.4649],[0.4893,0.4842],[0.5046,0.5034],[0.5199,0.5227],[0.5352,0.5419],[0.5504,0.5612],[0.5657,0.5804],[0.581,0.5997],[0.5963,0.6189],[0.6125,0.6382],[0.6315,0.6574],[0.6564,0.6767],[0.6909,0.6959],[0.7342,0.7151],[0.7752,0.7344],[0.8027,0.7536],[0.8203,0.7729],[0.8355,0.7921],[0.8507,0.8114],[0.866,0.8306],[0.8812,0.8499],[0.8964,0.8691],[0.9117,0.8884],[0.9269,0.9076],[0.9421,0.9269],[0.9574,0.9461],[0.9726,0.9654],[0.9878,0.9846],[1,1]]);
