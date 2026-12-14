/** Where the car scene's files are, and their background download. Kept apart from carScene.ts so that three.js is not
 *  pulled in just to fetch files. */
import { asset } from '@/lib/asset';
import { sceneFile, sceneManifest } from '@/lib/engine/sceneStore';
import { feature } from '@/lib/engine/features';
import { STORY } from '@/lib/story/scenes';

const DIR = '/models/scene04/';
/** Still pictures of the film (frame numbers), shown while the live scene is on its way. */
export const CAR_STILLS = [0, 60, 100, 130, 170, 200, 239];

export async function carFiles(dir = DIR) {
  const manifest = await sceneManifest(asset(`${dir}manifest.json`));
  const url = (name: string) => asset(`${dir}${name}?v=${manifest.version}`);
  return { manifest, url, file: (name: string, onBytes?: (n: number) => void) => sceneFile(url(name), onBytes) };
}

/** Later scenes filmed in the same city (scripts/export_car_web.py with ARS_ONLY): only their new pieces, camera and label points.
 *  They continue the car film, so they load with it. Order matters: each one's frames follow the previous one's. */
export const LATER_SCENES = [{ id: 'paid', dir: '/models/scene05/' }, { id: 'hardware', dir: '/models/scene06/' }, { id: 'ticketless', dir: '/models/scene07/' }, { id: 'ev', dir: '/models/scene08/' }, { id: 'valet', dir: '/models/scene09/', near: 34 }, { id: 'onstreet', dir: '/models/scene10/', near: 30 }, { id: 'wash', dir: '/models/scene11/', near: 30 }, { id: 'digital', dir: '/models/scene12/', near: 900, labelAt: 205, labelTo: 360 }, { id: 'app', dir: '/models/scene13/', near: 900, labelAt: 110, labelTo: 360 }, { id: 'sectors', dir: '/models/scene15/', near: 900 }, { id: 'corridor', dir: '/models/scene16/' }] as { id: string; dir: string; near?: number; labelAt?: number; labelTo?: number }[];
// near: label fade distance in metres (Scene 09's camera stays back at the canopy; Scene 12 names the service sites from high over the night city).
// labelAt: film frames into the scene before its labels come in (Scene 12: with the rings, ARS-143)
// labelTo: film frames into the scene after which its labels go (Scene 13's garage name ends with Scene 13, ARS-146: its 360 frames, so
// nothing changes inside Scene 13); Scene 15's sector names carry their own windows in scene.json (f0/f1)

let started = false;
/** Download every file of the scene into the browser store, in the order the scene will want them. */
export async function prefetchCar() {
  if (started || (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) return;
  started = true;
  try {
    const { manifest, file } = await carFiles();
    const rank = (n: string) => n.startsWith('still/') ? 0 : n.startsWith('s2') ? 2 : n.startsWith('s3') ? 3 : 1;
    const names = Object.keys(manifest.files).sort((a, b) => rank(a) - rank(b));
    if (!feature('lookahead')) { for (const name of names) await file(name); return; }
    // ARS-125: the later scenes' files before the car's last two stages: the car's first view reads every live later scene (carScene.ts)
    for (const name of names.filter(n => rank(n) <= 1)) await file(name);
    for (const L of LATER_SCENES) {
      if (!STORY.find(s => s.id === L.id)?.live) continue;
      const later = await carFiles(L.dir);
      for (const name of Object.keys(later.manifest.files)) await later.file(name);
    }
    for (const name of names.filter(n => rank(n) > 1)) await file(name);
  } catch (err) {
    started = false;
    console.warn('[scene04] background download stopped; the scene will fetch what is missing', err);
  }
}
