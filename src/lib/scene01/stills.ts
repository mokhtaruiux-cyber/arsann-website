/** ARS-166 (owner 2026-12-16, master plan §46.17): the pictures the story without WebGL shows under Scenes 01-03, recorded from today's
 *  live scenes by scripts/film/stills.mjs (the clean build, Ultra, Mac Chrome with the GPU; only the 3D: the text, header and city names
 *  stay live on the page). Two sets: portrait for phones (a 360x720 CSS window at 3x) and wide for wider screens (1280x720 at 1.5x),
 *  both shown centred and covering the screen. `at` is where the picture was taken: Scene 01's own progress (its six states) for the
 *  Earth, the fraction of the dive's or the horse walk's share of the scroll for Scenes 02 and 03. `labels`: where the live label layer
 *  anchored each city in that picture, in the capture window's CSS pixels, and how far it faced the camera [id, x, y, facing]. */
export type Still = { name: string; scene: 1 | 2 | 3 | 14; at: number; labels?: [string, number, number, number][] };
export type StillSet = { dir: string; css: [number, number]; stills: Still[] };

export const STILLS: { portrait: StillSet; wide: StillSet } = {
  portrait: { dir: 'portrait', css: [360, 720], stills: [
    { name: 's1-000', scene: 1, at: 0 },
    { name: 's1-015', scene: 1, at: 0.15 },
    { name: 's1-040', scene: 1, at: 0.4 },
    { name: 's1-065', scene: 1, at: 0.65, labels: [['tabuk', 195.9, 328.5, 0.376], ['alula', 208.2, 344.1, 0.376], ['madinah', 223.3, 361.3, 0.376], ['yanbu', 209.7, 363.9, 0.376], ['jeddah', 219.5, 382, 0.376], ['riyadh', 285.2, 356, 0.376], ['abha', 247.4, 401.7, 0.376]] },
    { name: 's1-085', scene: 1, at: 0.85, labels: [['tabuk', 184.7, 313.8, 0.4], ['alula', 202.2, 336.8, 0.4], ['madinah', 223.3, 361.7, 0.4], ['yanbu', 204.5, 365.5, 0.4], ['jeddah', 218.1, 391.2, 0.4], ['makkah', 226.3, 392.7, 0.4], ['riyadh', 309.1, 354.4, 0.4], ['abha', 255.8, 418.7, 0.4]] },
    { name: 's1-100', scene: 1, at: 1 },
    { name: 's2-020', scene: 2, at: 0.2 },
    { name: 's2-050', scene: 2, at: 0.5 },
    { name: 's2-085', scene: 2, at: 0.85 },
    { name: 's3-010', scene: 3, at: 0.1 },
    { name: 's3-040', scene: 3, at: 0.4 },
    { name: 's3-070', scene: 3, at: 0.7 },
    { name: 's3-095', scene: 3, at: 0.95 },
    // ARS-173: Scene 14, the Kingdom at night, after the dark lifts (at: Scene 14's own progress); the story without WebGL
    { name: 's14-030', scene: 14, at: 0.3, labels: [['tabuk', 185.1, 314.1, 0.4], ['alula', 202.4, 336.9, 0.4], ['madinah', 223.3, 361.6, 0.4], ['yanbu', 204.6, 365.5, 0.4], ['jeddah', 218.2, 391, 0.4], ['makkah', 226.2, 392.4, 0.4], ['riyadh', 308.4, 354.5, 0.4], ['abha', 255.6, 418.3, 0.4]] },
    { name: 's14-060', scene: 14, at: 0.6, labels: [['tabuk', 189, 318.4, 0.4], ['alula', 204.5, 339, 0.4], ['madinah', 223.3, 361.5, 0.4], ['yanbu', 206.4, 365, 0.4], ['jeddah', 218.6, 388.5, 0.4], ['riyadh', 300.2, 355, 0.4], ['abha', 252.9, 414.1, 0.4]] },
    { name: 's14-090', scene: 14, at: 0.9, labels: [['tabuk', 191.2, 321, 0.4], ['alula', 205.6, 340.2, 0.4], ['madinah', 223.3, 361.4, 0.4], ['yanbu', 207.4, 364.7, 0.4], ['jeddah', 218.9, 387, 0.4], ['riyadh', 295.7, 355.3, 0.4], ['abha', 251.3, 411.4, 0.4]] },
  ] },
  wide: { dir: 'wide', css: [1280, 720], stills: [
    { name: 's1-000', scene: 1, at: 0 },
    { name: 's1-015', scene: 1, at: 0.15 },
    { name: 's1-040', scene: 1, at: 0.4 },
    { name: 's1-065', scene: 1, at: 0.65, labels: [['tabuk', 696.5, 247.8, 0.4], ['alula', 740.2, 303.5, 0.4], ['madinah', 793.9, 364.5, 0.4], ['yanbu', 745.5, 374, 0.4], ['jeddah', 780.4, 438.3, 0.4], ['makkah', 801.5, 441.8, 0.4], ['riyadh', 1014.2, 345.8, 0.4], ['abha', 879.7, 508.4, 0.4]] },
    { name: 's1-085', scene: 1, at: 0.85, labels: [['tabuk', 656.9, 195.9, 0.4], ['alula', 719, 277.5, 0.4], ['madinah', 794, 365.9, 0.4], ['yanbu', 727.1, 379.7, 0.4], ['jeddah', 775.6, 471, 0.4], ['makkah', 804.5, 476, 0.4], ['riyadh', 1098.7, 340.3, 0.4], ['abha', 909.6, 568.6, 0.4]] },
    { name: 's1-100', scene: 1, at: 1 },
    { name: 's2-020', scene: 2, at: 0.2 },
    { name: 's2-050', scene: 2, at: 0.5 },
    { name: 's2-085', scene: 2, at: 0.85 },
    { name: 's3-010', scene: 3, at: 0.1 },
    { name: 's3-040', scene: 3, at: 0.4 },
    { name: 's3-070', scene: 3, at: 0.7 },
    { name: 's3-095', scene: 3, at: 0.95 },
    // ARS-173: Scene 14 (see above)
    { name: 's14-030', scene: 14, at: 0.3, labels: [['tabuk', 658, 197, 0.4], ['alula', 719.6, 277.9, 0.4], ['madinah', 794, 365.8, 0.4], ['yanbu', 727.6, 379.5, 0.4], ['jeddah', 775.7, 470.3, 0.4], ['makkah', 804.4, 475.3, 0.4], ['riyadh', 1096.4, 340.3, 0.4], ['abha', 908.8, 567.4, 0.4]] },
    { name: 's14-060', scene: 14, at: 0.6, labels: [['tabuk', 672.1, 212.2, 0.4], ['alula', 727, 285.2, 0.4], ['madinah', 794, 365.2, 0.4], ['yanbu', 733.9, 377.7, 0.4], ['jeddah', 777.3, 461.5, 0.4], ['makkah', 803.4, 466.1, 0.4], ['riyadh', 1067.4, 342.2, 0.4], ['abha', 899.2, 552.5, 0.4]] },
    { name: 's14-090', scene: 14, at: 0.9, labels: [['tabuk', 679.8, 221.2, 0.4], ['alula', 731.1, 289.6, 0.4], ['madinah', 794, 364.9, 0.4], ['yanbu', 737.4, 376.7, 0.4], ['jeddah', 778.3, 456.1, 0.4], ['makkah', 802.9, 460.4, 0.4], ['riyadh', 1051.2, 343.3, 0.4], ['abha', 893.6, 542.9, 0.4]] },
  ] },
};
