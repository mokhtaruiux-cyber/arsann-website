'use client';
/** From the horse into the car: a gold digital corridor opens at the halter ring, covers the cut and opens on the cockpit.
 *  Drawn on a 2D canvas as a pure function of scroll progress. */
import { useEffect, useRef } from 'react';
import { scene03Progress, scene04Progress } from '@/lib/scene01/progress';
import { GOLD, goldAnchor } from '@/lib/scene01/goldLink';

const ss = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const rnd = (i: number) => { const s = Math.sin(i * 91.7 + 3.1) * 43758.5453; return s - Math.floor(s); };
const FRAMES = 9, STREAKS = 190;

export function GoldCorridor() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current, g = canvas?.getContext('2d'); if (!canvas || !g) return;
    const draw = () => {
      const u = scene03Progress.ref.current, q = scene04Progress.ref.current;
      const open = ss(GOLD.corridorIn[0], GOLD.corridorIn[1], u), out = ss(GOLD.corridorOut[0], GOLD.corridorOut[1], q);
      const strength = open * (1 - out);
      canvas.style.visibility = strength > .004 ? 'visible' : 'hidden';
      if (strength <= .004) return;
      const dpr = Math.min(1.5, window.devicePixelRatio || 1), w = Math.round(canvas.clientWidth * dpr), h = Math.round(canvas.clientHeight * dpr);
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      g.clearRect(0, 0, w, h);
      // distance travelled: scroll moves the visitor down the corridor
      const travel = ss(GOLD.corridorIn[0], 1, u) * 1.6 + q * 14;
      const toCentre = ss(0, .06, q), cx = w * (goldAnchor.x + (.5 - goldAnchor.x) * toCentre), cy = h * (goldAnchor.y + (.5 - goldAnchor.y) * toCentre);
      const reach = Math.hypot(w, h) * (.06 + 1.2 * open * open);
      // warm amber air, deepest at the moment the two scenes swap
      const veil = ss(.55, 1, open) * (1 - out) * .94;
      const air = g.createRadialGradient(cx, cy, 0, cx, cy, reach);
      air.addColorStop(0, `rgba(255,236,170,${Math.min(1, strength * 1.2)})`);
      air.addColorStop(.12, `rgba(214,150,40,${Math.max(veil, strength * .75)})`);
      air.addColorStop(.6, `rgba(128,84,22,${veil})`);
      air.addColorStop(1, `rgba(92,60,16,${veil})`);
      g.fillStyle = air; g.fillRect(0, 0, w, h);
      g.globalCompositeOperation = 'lighter';
      // corridor frames rushing past, and the four floor/ceiling rails that join them
      for (let i = 0; i < FRAMES; i++) {
        const z = ((i / FRAMES - travel * .22) % 1 + 1) % 1, s = .035 / (z * z + .018);
        const hw = w * .24 * s, hh = h * .2 * s, a = strength * Math.min(1, (1 - z) * 3) * Math.min(1, z * 12 + .2);
        if (hw > w * 1.8) continue;
        const line = Math.max(1, 2.6 * dpr * Math.min(3, s * .5));
        g.strokeStyle = `rgba(255,170,40,${a * .28})`; g.lineWidth = line * 5; g.strokeRect(cx - hw, cy - hh, hw * 2, hh * 2);   // glow
        g.strokeStyle = `rgba(255,214,110,${a})`; g.lineWidth = line; g.strokeRect(cx - hw, cy - hh, hw * 2, hh * 2);
        // data blocks riding on the frame
        g.fillStyle = `rgba(255,236,170,${a * .9})`;
        for (let k = 0; k < 6; k++) { const t = rnd(i * 13 + k), side = k % 4, bw = hw * (.05 + .1 * rnd(i * 29 + k)), bh = Math.max(2, line * 2.4);
          if (side < 2) g.fillRect(cx - hw + t * (2 * hw - bw), cy + (side ? hh : -hh) - bh / 2, bw, bh); else g.fillRect(cx + (side > 2 ? hw : -hw) - bh / 2, cy - hh + t * (2 * hh - bw * .6), bh, bw * .6); }
      }
      g.lineWidth = 1.2 * dpr; g.strokeStyle = `rgba(255,190,70,${strength * .5})`; g.beginPath();
      for (const sx of [-1, -.34, .34, 1]) for (const sy of [-1, 1]) { g.moveTo(cx + sx * w * .02, cy + sy * h * .017); g.lineTo(cx + sx * w * .9, cy + sy * h * .75); }
      g.stroke();
      // square data pixels streaming outwards
      for (let i = 0; i < STREAKS; i++) {
        const ang = rnd(i) * Math.PI * 2, z = ((rnd(i + 400) + travel * (.18 + .22 * rnd(i + 800))) % 1);
        const r = z * z * Math.hypot(w, h) * .62, size = dpr * (1.5 + 9 * z * rnd(i + 1200)), a = strength * Math.min(1, z * 4) * (1 - z * .45);
        const x = cx + Math.cos(ang) * r, y = cy + Math.sin(ang) * r;
        g.fillStyle = `rgba(255,${190 + Math.round(55 * rnd(i + 1600))},${70 + Math.round(110 * rnd(i + 2000))},${a})`;
        g.fillRect(x - size / 2, y - size / 2, size, size);
        g.fillStyle = `rgba(255,180,50,${a * .3})`;
        g.fillRect(x - Math.cos(ang) * r * .08 - size / 4, y - Math.sin(ang) * r * .08 - size / 4, size / 2, size / 2);
      }
      g.globalCompositeOperation = 'source-over';
    };
    draw();
    const a = scene03Progress.subscribe(draw), b = scene04Progress.subscribe(draw); window.addEventListener('resize', draw);
    return () => { a(); b(); window.removeEventListener('resize', draw); };
  }, []);
  return <canvas ref={ref} className="s03-corridor" aria-hidden="true" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none', visibility: 'hidden' }} />;
}
