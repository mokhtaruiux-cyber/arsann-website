import { feature } from '@/lib/engine/features';
/** Scene files are kept in the browser (Cache Storage), so a scene is downloaded once and can be fetched in the background
 *  before the visitor reaches it. Each file URL carries the scene's version; a new version replaces the old copies.
 *  Where the browser offers no storage (private modes, plain http), files are simply downloaded. */
const STORE = 'arsann-scenes';
const running = new Map<string, Job>();
type Job = { file: Promise<Blob>; got: number; listeners: Set<(bytes: number) => void> };

const open = async () => { try { return 'caches' in globalThis ? await caches.open(STORE) : null; } catch { return null; } };

type Manifest = { version: string; files: Record<string, number> };
const manifests = new Map<string, Promise<Manifest>>();
/** The list of a scene's files. Always asked from the network first; the stored copy serves when it cannot be reached.
 *  ARS-125 (?p4=-lookahead: as before): asked once per page; later callers share that answer (it was asked again by each caller). */
export function sceneManifest(url: string): Promise<Manifest> {
  if (!feature('lookahead')) return fetchManifest(url);
  let m = manifests.get(url);
  if (!m) { m = fetchManifest(url); manifests.set(url, m); m.catch(() => manifests.delete(url)); }
  return m;
}
async function fetchManifest(url: string): Promise<Manifest> {
  const cache = await open();
  try {
    const r = await fetch(url, { cache: 'no-cache' });
    if (!r.ok) throw new Error(`${url}: ${r.status}`);
    await cache?.put(url, r.clone()).catch(() => {});
    return await r.json();
  } catch (err) {
    const kept = await cache?.match(url);
    if (kept) return kept.json();
    throw err;
  }
}

async function load(url: string, job: Job): Promise<Blob> {
  const cache = await open(), count = (n: number) => { job.got += n; job.listeners.forEach(l => l(n)); };
  const kept = await cache?.match(url).catch(() => undefined);
  if (kept) { const blob = await kept.blob(); count(blob.size); return blob; }
  const r = await fetch(url);
  if (!r.ok || !r.body) throw new Error(`${url}: ${r.status}`);
  const reader = r.body.getReader(), parts: BlobPart[] = [];
  for (;;) { const { done, value } = await reader.read(); if (done) break; parts.push(value); count(value.length); }
  const blob = new Blob(parts, { type: r.headers.get('content-type') ?? '' });
  if (cache) {
    try {
      const path = url.split('?')[0];
      for (const old of await cache.keys()) if (old.url !== new URL(url, location.href).href && old.url.split('?')[0] === new URL(path, location.href).href) await cache.delete(old);
      await cache.put(url, new Response(blob, { headers: { 'content-type': blob.type } }));
    } catch { /* storage full or refused: the file is still used */ }
  }
  return blob;
}

/** One file, from the store or the network. Two callers asking at once share a single download. */
export function sceneFile(url: string, onBytes?: (bytes: number) => void): Promise<Blob> {
  let job = running.get(url);
  if (!job) {
    const made = { got: 0, listeners: new Set<(bytes: number) => void>() } as Job;
    made.file = load(url, made).finally(() => running.delete(url));
    running.set(url, job = made);
  }
  if (onBytes) { if (job.got) onBytes(job.got); job.listeners.add(onBytes); }
  return job.file;
}
