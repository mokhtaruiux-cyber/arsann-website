/** Development-only WebGL tracker for ARSANN Studio (estimated GPU allocations, contexts, program links). Installed only in Studio builds.
 *  Estimates are allocation-level (texStorage/texImage/renderbufferStorage sizes); driver overhead and canvas back buffers are not included. */
export type GpuTracker = { contexts: number; lost: number; links: { at: number; name: string; ctx: number; frame: number }[]; mem: () => Record<string, number>; uploadMs: number;
  /** ms the page waited in blocking program/shader status queries (where a link that is not finished stalls the main thread); waits over 4 ms */
  waitMs: number; waits: { at: number; ms: number; frame: number }[] };
declare global { interface Window { __gpuTracker?: GpuTracker } }

export function installGpuTracker() {
  if (typeof window === 'undefined' || window.__gpuTracker) return;
  const ids = new WeakMap<object, number>(); let nid = 0; const bound = new WeakMap<object, { unit: number; b: Record<number, Record<number, WebGLTexture | null>>; rb: WebGLRenderbuffer | null }>();
  const tex = new Map<WebGLTexture, { ctx: number; bytes: Record<string, number>; mip?: boolean }>(); const rbs = new Map<WebGLRenderbuffer, { ctx: number; bytes: number }>();
  const shaderName = new WeakMap<WebGLShader, string>(); const progShaders = new WeakMap<WebGLProgram, string[]>();
  const BPP: Record<number, number> = { 0x8058: 4, 0x8C43: 4, 0x1908: 4, 0x881A: 8, 0x8D62: 2, 0x8229: 1, 0x822B: 2, 0x8051: 3, 0x1907: 3, 0x88F0: 4, 0x81A6: 4, 0x8CAD: 8, 0x8814: 16, 0x9278: 1, 0x9274: .5, 0x83F0: .5, 0x83F1: .5, 0x83F2: 1, 0x83F3: 1, 0x8E8C: 1, 0x93B0: 1, 0x8D64: .5, 0x1903: 1, 0x1909: 1, 0x190A: 2 };
  const T: GpuTracker = { contexts: 0, lost: 0, links: [], uploadMs: 0, waitMs: 0, waits: [], mem: () => {
    const by: Record<string, number> = {}; for (const e of tex.values()) { let b = Object.values(e.bytes).reduce((x, y) => x + y, 0); if (e.mip) b *= 4 / 3; by[`ctx${e.ctx} textures`] = (by[`ctx${e.ctx} textures`] ?? 0) + b; }
    for (const e of rbs.values()) by[`ctx${e.ctx} renderbuffers`] = (by[`ctx${e.ctx} renderbuffers`] ?? 0) + e.bytes;
    for (const k in by) by[k] = +(by[k] / 1048576).toFixed(1); return by; } };
  window.__gpuTracker = T;
  const id = (gl: object) => { let i = ids.get(gl); if (i === undefined) { i = nid++; ids.set(gl, i); bound.set(gl, { unit: 0, b: {}, rb: null }); T.contexts++; (gl as WebGL2RenderingContext).canvas.addEventListener?.('webglcontextlost', () => { T.lost++; }); } return i; };
  const frameNo = () => (window as unknown as { __engine?: { frame: { frame: number } } }).__engine?.frame.frame ?? -1;
  for (const P of [window.WebGL2RenderingContext?.prototype, window.WebGLRenderingContext?.prototype].filter(Boolean) as unknown as Record<string, unknown>[]) {
    const wrap = (n: string, f: (this: WebGL2RenderingContext, o: (...a: unknown[]) => unknown, a: unknown[]) => unknown) => { const o = P[n] as ((...a: unknown[]) => unknown) | undefined; if (!o) return; P[n] = function (this: WebGL2RenderingContext, ...a: unknown[]) { return f.call(this, o.bind(this), a); }; };
    const setBytes = (gl: WebGL2RenderingContext, target: number, key: string, bytes: number) => { const s = bound.get(gl); const t = s?.b[s.unit]?.[(target >= 0x8515 && target <= 0x851A) ? 0x8513 : target]; if (!t) return; const e = tex.get(t) ?? { ctx: ids.get(gl) ?? -1, bytes: {} }; e.bytes[key] = bytes; tex.set(t, e); };
    wrap('activeTexture', function (o, a) { id(this); bound.get(this)!.unit = (a[0] as number) - 0x84C0; return o(...a); });
    wrap('bindTexture', function (o, a) { id(this); const s = bound.get(this)!; (s.b[s.unit] ||= {})[a[0] as number] = a[1] as WebGLTexture; return o(...a); });
    wrap('texStorage2D', function (o, a) { const [t, levels, fmt, w, h] = a as number[]; let b = 0; for (let l = 0; l < levels; l++) b += Math.max(1, w >> l) * Math.max(1, h >> l) * (BPP[fmt] ?? 4); setBytes(this, t, 'S', b * (t === 0x8513 ? 6 : 1)); return o(...a); });
    wrap('texImage2D', function (o, a) { const t0 = performance.now(); const [t, level, fmt] = a as number[]; let w = 0, h = 0; if (a.length >= 8) { w = a[3] as number; h = a[4] as number; } else { const src = a[5] as { width?: number; height?: number }; w = src?.width ?? 0; h = src?.height ?? 0; } setBytes(this, t, String(level), w * h * (BPP[fmt] ?? 4)); const r = o(...a); T.uploadMs += performance.now() - t0; return r; });
    wrap('compressedTexImage2D', function (o, a) { const [t, level, fmt, w, h] = a as number[]; setBytes(this, t, String(level), w * h * (BPP[fmt] ?? 4)); return o(...a); });
    wrap('texSubImage2D', function (o, a) { const t0 = performance.now(); const r = o(...a); T.uploadMs += performance.now() - t0; return r; });
    wrap('generateMipmap', function (o, a) { const s = bound.get(this); const t = s?.b[s.unit]?.[a[0] as number]; const e = t && tex.get(t); if (e && !('S' in e.bytes)) e.mip = true; return o(...a); });
    wrap('deleteTexture', function (o, a) { tex.delete(a[0] as WebGLTexture); return o(...a); });
    wrap('bindRenderbuffer', function (o, a) { id(this); bound.get(this)!.rb = a[1] as WebGLRenderbuffer; return o(...a); });
    wrap('renderbufferStorage', function (o, a) { const rb = bound.get(this)?.rb; if (rb) rbs.set(rb, { ctx: ids.get(this) ?? -1, bytes: (a[2] as number) * (a[3] as number) * (BPP[a[1] as number] ?? 4) }); return o(...a); });
    wrap('renderbufferStorageMultisample', function (o, a) { const rb = bound.get(this)?.rb; if (rb) rbs.set(rb, { ctx: ids.get(this) ?? -1, bytes: (a[3] as number) * (a[4] as number) * (BPP[a[2] as number] ?? 4) * Math.max(1, a[1] as number) }); return o(...a); });
    wrap('deleteRenderbuffer', function (o, a) { rbs.delete(a[0] as WebGLRenderbuffer); return o(...a); });
    wrap('shaderSource', function (o, a) { const m = /#define SHADER_NAME (\S+)/.exec(String(a[1])); shaderName.set(a[0] as WebGLShader, m ? m[1] : 'ShaderMaterial'); return o(...a); });
    wrap('attachShader', function (o, a) { const l = progShaders.get(a[0] as WebGLProgram) ?? []; l.push(shaderName.get(a[1] as WebGLShader) ?? '?'); progShaders.set(a[0] as WebGLProgram, l); return o(...a); });
    const timed = (n: string) => wrap(n, function (o, a) { const t0 = performance.now(); const r = o(...a); const ms = performance.now() - t0; T.waitMs += ms; if (ms > 4) { T.waits.push({ at: Math.round(t0), ms: +ms.toFixed(1), frame: frameNo() }); if (T.waits.length > 200) T.waits.shift(); } return r; });
    timed('getProgramParameter'); timed('getShaderParameter'); timed('getProgramInfoLog');
    wrap('linkProgram', function (o, a) { T.links.push({ at: Math.round(performance.now()), name: (progShaders.get(a[0] as WebGLProgram) ?? ['?'])[0], ctx: id(this), frame: frameNo() }); if (T.links.length > 400) T.links.shift(); return o(...a); });
  }
  // contexts created through getContext (counts the boot probe as well)
  const gc = HTMLCanvasElement.prototype.getContext as (this: HTMLCanvasElement, ...a: unknown[]) => unknown;
  HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, ...a: unknown[]) { const c = gc.apply(this, a); if (c && /webgl/.test(String(a[0]))) id(c as object); return c; } as typeof HTMLCanvasElement.prototype.getContext;
}
