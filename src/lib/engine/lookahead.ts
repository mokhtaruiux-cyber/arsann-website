import { asset } from '@/lib/asset';
import { feature } from '@/lib/engine/features';
import { sceneFile } from '@/lib/engine/sceneStore';
import { prefetchCar } from '@/lib/scene04/carFiles';
import { backendFor } from '@/lib/engine/backend';

/** ARS-125: network-only look-ahead (?p4=-lookahead: off, ?perf=nopreload: off).
 *
 *  Before: each scene downloaded its files when it mounted. The desert's model (3.6 MB) started after the loader had closed plus 1.2 s
 *  (8 s on a slow link) and the car world's (13 MB) only when the desert dive began, so the link sat idle while the reader was on the
 *  Earth and a slow phone then waited at the scroll gate (trace, 1.6 Mbps: the desert's model 23 → 43 s, the reader at the gate from 32 s).
 *
 *  Now, once the Earth is ready and the loader has closed, the next scenes' files download in the order the story needs them:
 *    1. the desert's model (Scene 02-03);
 *    2. the car world's first view: its scene file, first stage and stills, then the later scenes' files (the car's first view needs them);
 *    3. the car world's last two stages.
 *  - one file at a time, so the file needed soonest has the whole link;
 *  - into the scene store (Cache Storage): a later visit reads them from there, and a scene asking for a file that is still downloading
 *    shares that download instead of starting a second one (lib/engine/sceneStore.ts);
 *  - nothing is decoded, built, uploaded or drawn here: each scene still prepares when its own rules say so (the car's ARS-103 rule, no
 *    car preparation while the Earth is on screen, is unchanged), only from files that are already in the browser;
 *  - not with Save-Data. */
export const DESERT_MODEL = '/models/scene03/heritage-blender.glb?v=20261205a';
export const desertModelUrl = () => asset(DESERT_MODEL);

let started = false;
export function lookahead() {
  if (started || !feature('lookahead')) return;
  if ((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) return;
  started = true;
  void (async () => {
    // ARS-167: with the desert as film (ARS-173: or as stills) its model is never needed (the film's own files come with its player)
    if (backendFor('desert') === 'realtime') try { await sceneFile(desertModelUrl()); } catch { /* the desert downloads it itself when it mounts */ }
    if (backendFor('s04') === 'realtime') await prefetchCar();   // ARS-173: nor with the city as stills   // ARS-155: with Scene 04 as film the car world downloads only when Scene 05 needs it
  })();
}
