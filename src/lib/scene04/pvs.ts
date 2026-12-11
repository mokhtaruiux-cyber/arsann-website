import type * as THREE from 'three';
import { asset } from '@/lib/asset';
import { feature } from '@/lib/engine/features';

/** ARS-120 item 5. On by default (?p1=-pvs: off). Measured on the vivo V23e: car views 1.4-3.6x faster, every car pixel unchanged (Phase 1 report §3.5).
 *
 *  Precomputed visibility along the car film: the camera only ever moves along the film path, so which city pieces can be seen from each film
 *  frame is known in advance (computed offline by window.__perfVis.computePvs in a diagnostics build, lib/perf/visibility.ts). During each
 *  film frame the pieces that cannot be seen from it, or from the samples around it, are left out of the draw, then put back at once.
 *
 *  Never controlled: anything that moves or switches per frame (our car, wheels, barrier, traffic, toggled pieces), shadow casters (a hidden
 *  building can still throw a visible shadow), trails and steam. Mirror captures and the GPU warm-up do not go through this at all.
 *  The table is keyed to the exact object list and film: after any re-export or build change it no longer matches and is ignored.
 *
 *  The table (public/data/pvs-car.json) is a derived file, generated from the approved car GLB exports by `scripts/perf/phase0-desktop.mjs
 *  <diagnostics build> pvs`, never from Blender. Its sources and checksum: docs/audit/2026-12-10-phase1/DERIVATIVES.md. Regenerate it whenever the
 *  car world changes; until then the version check makes the car draw everything, as before. */
/** `versions` (ARS-122): a table merged from several variants of the car world (e.g. ?p3=-onepalette, whose batches have other ids) lists
 *  each variant's version; `ids` is then the union of their ids, and each scene uses the ones it has. */
export type PvsTable = { version: string; versions?: string[]; step: number; from: number; samples: number; ids: string[]; runs: number[][] };

/** FNV-1a of the sorted unique ids and the film length (the same function makes the table) */
export function pvsVersion(ids: string[], frames: number) {
  let x = 2166136261;
  for (const c of ids.join('|') + '#' + frames) { x ^= c.charCodeAt(0); x = Math.imul(x, 16777619) >>> 0; }
  return x.toString(16);
}

/** Objects with a unique stable id (carScene userData.vid), sorted by id. Ids that are not unique are never controlled. */
export function uniqueIds(scene: THREE.Object3D) {
  const byId = new Map<string, THREE.Object3D | null>();
  scene.traverse(o => { const v = o.userData.vid; if (typeof v === 'string') byId.set(v, byId.has(v) ? null : o); });
  return byId;
}

const controllable = (o: THREE.Object3D) => {
  const m = o as THREE.Mesh, g: string = o.userData.group ?? '';
  return !!m.isMesh && !m.castShadow && !o.userData.tog && o.userData.vid !== 'fleet' && !/^(car|bar|w\d+|traffic)/.test(g);
};

export function makePvs(scene: THREE.Scene, table: PvsTable, frames: number) {
  const byId = uniqueIds(scene);
  const ids = [...byId.keys()].filter(v => byId.get(v)).sort();
  const v = pvsVersion(ids, frames);
  if (v !== table.version && !table.versions?.includes(v)) return null;
  const list: { o: THREE.Object3D; runs: number[] }[] = [];
  table.ids.forEach((v, i) => { const o = byId.get(v); if (o && controllable(o)) list.push({ o, runs: table.runs[i] }); });
  const seen = (runs: number[], lo: number, hi: number) => { for (let k = 0; k < runs.length; k += 2) if (runs[k] <= hi && runs[k + 1] >= lo) return true; return false; };
  const hidden: THREE.Object3D[] = [];
  // ARS-122 W5 (?p3=-pvsmemo: off): the pieces that cannot be seen from samples lo…hi, kept while the film stays there (light trails,
  // traffic and steam keep the page drawing the same film frame); found again only when the samples change
  const memo = feature('pvsmemo'), out: THREE.Object3D[] = [];
  let outLo = NaN, outHi = NaN;
  return {
    controlled: list.length,
    /** leave out what cannot be seen from `frame` (± one sample); returns how many pieces were left out */
    hide(frame: number) {
      const s = (frame - table.from) / table.step, lo = Math.floor(s) - 1, hi = Math.ceil(s) + 1;
      if (memo) {
        if (lo !== outLo || hi !== outHi) { out.length = 0; for (const c of list) if (!seen(c.runs, lo, hi)) out.push(c.o); outLo = lo; outHi = hi; }
        for (const o of out) if (o.visible) { o.visible = false; hidden.push(o); }
        return hidden.length;
      }
      for (const c of list) if (c.o.visible && !seen(c.runs, lo, hi)) { c.o.visible = false; hidden.push(c.o); }
      return hidden.length;
    },
    restore() { for (const o of hidden) o.visible = true; hidden.length = 0; },
  };
}

export async function loadPvs(scene: THREE.Scene, frames: number) {
  try {
    const r = await fetch(asset('/data/pvs-car.json'));
    if (!r.ok) { console.info('[pvs] no visibility table in this build'); return null; }
    const p = makePvs(scene, await r.json() as PvsTable, frames);
    console.info(p ? `[pvs] on: ${p.controlled} pieces controlled` : '[pvs] the table does not match this scene: off');
    return p;
  } catch (e) { console.warn('[pvs] off', e); return null; }
}
