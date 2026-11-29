/** Reversible rendering experiments for the Earth canvas (ARS-005). With no URL parameters every value is null and production behaviour is unchanged.
 *  ?aa=0|1      canvas (default framebuffer) antialias. The final pass is a full-screen quad, so this MSAA only costs memory and resolve bandwidth.
 *  ?dprmax=1.5  upper bound of the device pixel ratio used by the canvas and the HDR composer target.
 *  ?msaa=0|2|4  samples of the half-float HDR composer target (default: 0 on the low tier, 4 otherwise).
 *  Defaults change only after a measured, visually approved decision (see docs/ARSANN_CINEMATIC_WEBGL_MASTER_PLAN.md). */
export type RenderFlags = { canvasAntialias: boolean | null; dprMax: number | null; msaa: number | null };

export function readRenderFlags(): RenderFlags {
  if (typeof window === 'undefined') return { canvasAntialias: null, dprMax: null, msaa: null };
  const q = new URLSearchParams(window.location.search);
  const num = (k: string) => { const v = q.get(k); if (v === null || v === '') return null; const n = Number(v); return Number.isFinite(n) && n > 0 ? n : n === 0 ? 0 : null; };
  const aa = q.get('aa');
  return { canvasAntialias: aa === '0' ? false : aa === '1' ? true : null, dprMax: num('dprmax'), msaa: num('msaa') };
}

/** DPR range for R3F: the tier default, optionally capped. */
export function dprRange(tierMax: number, flags: RenderFlags): [number, number] {
  const max = flags.dprMax ? Math.min(tierMax, flags.dprMax) : tierMax;
  return [Math.min(1, max), max];
}
