import { perf } from '@/lib/perf/flags';
import { quality } from '@/lib/perf/quality';
/** Phones only: if a 3D canvas cannot hold ~45 fps, lower its pixel ratio one step at a time (all geometry, textures and effects stay).
 *  Desktop and mouse devices are never touched. The owner wants full detail on phones (2026-12-05), so sharpness is what gives first.
 *  Call `frame()` right after each render; renders more than 100 ms apart (idle, nothing changed) are not counted. */
export const isPhone = () => typeof window !== 'undefined' && matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 900;
export function adaptiveDpr(apply: (dpr: number) => void, start: number, floor = 1) {
  const phone = isPhone() && perf.on('adaptive');   // Phase 0: off while a fixed-resolution experiment runs
  let dpr = start, last = 0, sum = 0, n = 0, calm = 0;
  // ARS-121: thresholds follow the frame-rate target (22 / 13 ms at 60 fps, as before; 44 / 26 ms when a preset locks 30 fps)
  const k = 60 / quality().fps, slowMs = 22 * k, fastMs = 13 * k;
  return {
    get dpr() { return dpr; },
    frame() {
      if (!phone) return;
      const now = performance.now(), dt = now - last; last = now;
      if (dt > 100 * k) return;                                   // first render after a pause
      sum += dt; n++;
      if (n < 45) return;                                     // judge over ~45 consecutive frames
      const avg = sum / n; sum = 0; n = 0;
      if (avg > slowMs && dpr > floor) { dpr = Math.max(floor, +(dpr - 0.2).toFixed(2)); calm = 0; apply(dpr); }
      else if (avg < fastMs && dpr < start && ++calm >= 4) { dpr = Math.min(start, +(dpr + 0.2).toFixed(2)); calm = 0; apply(dpr); }   // plenty of headroom for a while: sharpen again
    },
  };
}
