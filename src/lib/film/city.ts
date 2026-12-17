/** ARS-173 (master plan §47.6): the city (Scenes 04-16) is one car world along one continuous camera path, with one timeline in car frames.
 *  For the films it is cut at the scene boundaries: one film per scene (films/catalog.json "city"), played by the one film player
 *  (lib/film/filmPlayer.ts) through lib/film/cityChain.ts. A scene without a film yet, or whose film cannot play here, shows its own
 *  still pictures (public/stills, city-stills.json). Scene 14 is the Earth (no car frames); Scene 17 holds Scene 16's last frame.
 *
 *  The ranges are the car world's own segments (lib/scene04/carScene.ts `segments`, Scene 04 = frames 0-239 before them). The film
 *  recorder saves the world's segments with every recording (scripts/film/record.mjs meta.segments), so this table is checked against
 *  the world each time a film is made. */
import VERSIONS from './versions.json';

export type CitySeg = { id: string; scene: string; from: number; to: number };
export const CITY: CitySeg[] = [
  { id: 's04', scene: 'car', from: 0, to: 239 },
  { id: 's05', scene: 'paid', from: 240, to: 479 },
  { id: 's06', scene: 'hardware', from: 480, to: 719 },
  { id: 's07', scene: 'ticketless', from: 720, to: 959 },
  { id: 's08', scene: 'ev', from: 960, to: 1199 },
  { id: 's09', scene: 'valet', from: 1200, to: 1743 },
  { id: 's10', scene: 'onstreet', from: 1744, to: 2260 },
  { id: 's11', scene: 'wash', from: 2261, to: 2748 },
  { id: 's12', scene: 'digital', from: 2749, to: 3108 },
  { id: 's13', scene: 'app', from: 3109, to: 3468 },
  { id: 's15', scene: 'sectors', from: 3469, to: 4018 },
  { id: 's16', scene: 'corridor', from: 4019, to: 4348 },
];

/** the segment that shows car frame c (each scene owns the frames that round into its range) */
export function segAt(c: number) {
  const r = Math.round(c);
  for (let i = 0; i < CITY.length; i++) if (r <= CITY[i].to) return i;
  return CITY.length - 1;
}

/** a film of this scene exists in this build (its manifest's version is in versions.json) */
export const hasFilm = (id: string) => id in (VERSIONS as Record<string, string>);

/** the city scene a story scene shows (Scene 17 holds Scene 16's last view; Scene 14 is the Earth, none) */
export function cityScene(storyId: string) {
  if (storyId === 'final') return CITY.findIndex(s => s.scene === 'corridor');
  return CITY.findIndex(s => s.scene === storyId);
}
