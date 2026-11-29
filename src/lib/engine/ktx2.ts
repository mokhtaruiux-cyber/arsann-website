import type * as THREE from 'three';
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';
import { asset } from '@/lib/asset';

/** One KTX2 (Basis Universal) loader for the whole page (ARS-031): one transcoder download and one worker pool shared by the Earth and the desert.
 *  Separate loaders each fetch and compile the transcoder and start their own workers (three warns: "Multiple active KTX2 loaders").
 *  Reference-counted: the last user's release disposes it. Supported compressed formats are detected with the first renderer; every renderer
 *  on the page runs on the same GPU and WebGL 2 implementation, so the transcoded formats suit all of them. */
let shared: KTX2Loader | null = null;
let users = 0;

export function acquireKTX2(renderer: THREE.WebGLRenderer): { loader: KTX2Loader; release: () => void } {
  if (!shared) shared = new KTX2Loader().setTranscoderPath(asset('/basis/')).detectSupport(renderer);
  users++;
  const loader = shared; let released = false;
  return { loader, release: () => { if (released) return; released = true; users--; if (users === 0 && shared === loader) { loader.dispose(); shared = null; } } };
}
