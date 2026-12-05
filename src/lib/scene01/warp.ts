/** Scroll-to-scene progress maps. Each scene keeps its own 0..1 timeline (camera keys, copy windows, clouds); a warp only decides how much
 *  scroll each part of that timeline takes, so a passage can be made shorter without retiming the scene itself (owner, 2026-12-05:
 *  shorter clouds, a faster landing, less trackpad distance). Knots are [scroll share, scene progress], both rising from [0,0] to [1,1]. */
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
export const EARTH_WARP = warp([[0, 0], [0.9, 0.84], [1, 1]]);
/** Scene 02, the landing over Madinah: the clouds break quickly, the MADINAH marker and its gold lines keep most of the scroll,
 *  then a short descent straight to the horse (it reads as one desert, not two). */
export const DIVE_WARP = warp([[0, 0], [0.1, 0.17], [0.77, 0.69], [1, 1]]);
