import { perf } from '@/lib/perf/flags';
import { quality } from '@/lib/perf/quality';
import { scheduler } from './scheduler';
import { gfx } from './stability';
/** Phones only: if a 3D canvas cannot hold ~45 fps, lower its pixel ratio one step at a time (all geometry, textures and effects stay).
 *  Desktop and mouse devices are never touched. The owner wants full detail on phones (2026-12-05), so sharpness is what gives first.
 *  Call `frame()` right after each render; renders more than 100 ms apart (idle, nothing changed) are not counted. */
export const isPhone = () => typeof window !== 'undefined' && matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 900;
/** ARS-171: `world` names the live world drawn (the desert, the car world): if it stays under 30 fps at its lowest pixel ratio for three
 *  judgements in a row (about 135 frames), the device keeps a record for 14 days and the next visit shows that world as film
 *  (lib/engine/presentation.ts). Nothing changes in this visit: the world is not swapped while the reader is in it. */
export function adaptiveDpr(apply: (dpr: number) => void, start: number, floor = 1, world?: 'desert' | 'car') {
  const phone = isPhone() && perf.on('adaptive');   // Phase 0: off while a fixed-resolution experiment runs
  let dpr = start, last = 0, sum = 0, n = 0, calm = 0, poor = 0;
  // ARS-121: thresholds follow the frame-rate target (22 / 13 ms at 60 fps, as before; 44 / 26 ms when a preset locks 30 fps)
  const k = 60 / quality().fps, slowMs = 22 * k, fastMs = 13 * k, poorMs = 33.4 * k;
  return {
    get dpr() { return dpr; },
    frame() {
      if (!phone) return;
      // ARS-152: while ARSANN Studio holds the engine clock, the resolution goes back to its start and stays (identical captures run to run)
      if (scheduler.frozen) { last = 0; sum = 0; n = 0; if (dpr !== start) { dpr = start; apply(dpr); } return; }
      const now = performance.now(), dt = now - last; last = now;
      if (dt > 100 * k) return;                                   // first render after a pause
      sum += dt; n++;
      if (n < 45) return;                                     // judge over ~45 consecutive frames
      const avg = sum / n; sum = 0; n = 0;
      poor = avg > poorMs && dpr <= floor ? poor + 1 : 0;
      if (world && poor === 3) gfx.slow(world, avg, dpr);
      if (avg > slowMs && dpr > floor) { dpr = Math.max(floor, +(dpr - 0.2).toFixed(2)); calm = 0; apply(dpr); }
      else if (avg < fastMs && dpr < start && ++calm >= 4) { dpr = Math.min(start, +(dpr + 0.2).toFixed(2)); calm = 0; apply(dpr); }   // plenty of headroom for a while: sharpen again
    },
  };
}
