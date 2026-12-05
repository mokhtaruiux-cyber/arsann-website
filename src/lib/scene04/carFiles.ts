/** Where the car scene's files are, and their background download. Kept apart from carScene.ts so that three.js is not
 *  pulled in just to fetch files. */
import { asset } from '@/lib/asset';
import { sceneFile, sceneManifest } from '@/lib/engine/sceneStore';

const DIR = '/models/scene04/';
/** Still pictures of the film (frame numbers), shown while the live scene is on its way. */
export const CAR_STILLS = [0, 60, 100, 130, 170, 200, 239];

export async function carFiles() {
  const manifest = await sceneManifest(asset(`${DIR}manifest.json`));
  const url = (name: string) => asset(`${DIR}${name}?v=${manifest.version}`);
  return { manifest, url, file: (name: string, onBytes?: (n: number) => void) => sceneFile(url(name), onBytes) };
}

let started = false;
/** Download every file of the scene into the browser store, in the order the scene will want them. */
export async function prefetchCar() {
  if (started || (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) return;
  started = true;
  try {
    const { manifest, file } = await carFiles();
    const rank = (n: string) => n.startsWith('still/') ? 0 : n.startsWith('s2') ? 2 : n.startsWith('s3') ? 3 : 1;
    for (const name of Object.keys(manifest.files).sort((a, b) => rank(a) - rank(b))) await file(name);
  } catch (err) {
    started = false;
    console.warn('[scene04] background download stopped; the scene will fetch what is missing', err);
  }
}
