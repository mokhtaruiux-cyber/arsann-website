import { PROFILE_KEY, setProfileTier, type Tier } from '@/lib/perf/quality';
import { PERF_BUILD } from '@/lib/perf/flags';

/** ARS-121 Phase 2: device profile for ?quality=auto (plan report §3.1).
 *
 *  - Signals: the GPU renderer string, MAX_TEXTURE_SIZE, MAX_SAMPLES, cores, device memory, screen size × DPR, display refresh rate.
 *  - Benchmark (~0.3–1 s, offscreen, its own tiny WebGL2 context, released after): a full-screen shader shaped like ours (value noise,
 *    a texture lookup, a few transcendental ops), blended additively so no pass can be skipped, drawn into a 1024² target, timed with fenceSync/clientWaitSync polling (GPU timer queries
 *    are not available in Chrome for Android). The pass count doubles until one batch takes ≥ 40 ms; the best of three such batches counts (other GPU work only slows a batch). Score: ms per megapixel per pass.
 *  - Cache: localStorage `arsann.profile.v1`, keyed by renderer string and screen; later visits read it synchronously (lib/perf/quality.ts)
 *    so every renderer gets the right preset from its first frame. A profile older than 7 days is measured again. A first visit uses today's values for the Earth (it mounts before the
 *    benchmark ends) and the profile's preset for the desert and car.
 *  Nothing is sent anywhere. */
export type DeviceProfile = {
  key: string; renderer: string; maxTex: number; maxSamples: number; cores: number | null; memoryGB: number | null; screen: string; dpr: number;
  coarse: boolean; refreshHz: number | null; score: number | null; passes: number; benchMs: number; tier: Tier; at: string;
};

/** Thresholds on the benchmark score (ms per megapixel per pass). Measured: Mac M2 Pro 0.15–0.17, vivo V23e 20–22 (Phase 2 report §4).
 *  Ultra keeps a 3× margin over the Mac so a busy desktop is not demoted; High and Medium are provisional until an iPhone and a
 *  mid-range Android are measured. */
export const TIER_LIMITS = { ultra: 0.5, high: 1.2, medium: 3.5 };

export function pickTier(p: Pick<DeviceProfile, 'score' | 'coarse' | 'renderer' | 'maxTex'>): Tier {
  if (p.maxTex < 8192 && p.score === null) return 'low';
  const s = p.score ?? (p.coarse ? 5 : 0.2);   // no benchmark (WebGL2 or fences missing): coarse devices Low, others Ultra
  let t: Tier = s <= TIER_LIMITS.ultra ? 'ultra' : s <= TIER_LIMITS.high ? 'high' : s <= TIER_LIMITS.medium ? 'medium' : 'low';
  if (p.coarse && t === 'ultra') t = 'high';   // phones and tablets never take the desktop preset (today's phone values are High)
  return t;
}

const VS = '#version 300 es\nvoid main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0.,1.);}';
const FS = `#version 300 es
precision highp float; uniform sampler2D t; uniform float k; out vec4 o;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
void main(){vec2 uv=gl_FragCoord.xy/1024.;float v=0.,a=.5;vec2 p=uv*8.+k;for(int i=0;i<4;i++){v+=a*n(p);p*=2.03;a*=.5;}
vec3 c=texture(t,uv*3.+v).rgb;c=pow(c+v,vec3(1.8))*exp(-v);o=vec4(c*.001,.001);}`;

function measureRefresh(): Promise<number | null> {
  return new Promise(res => { const ts: number[] = []; const step = (t: number) => { ts.push(t); if (ts.length < 32) requestAnimationFrame(step); else {
    const d = ts.slice(1).map((v, i) => v - ts[i]).sort((a, b) => a - b); const med = d[d.length >> 1]; res(med > 0 ? Math.round(1000 / med) : null); } };
    requestAnimationFrame(step); setTimeout(() => res(null), 2000); });
}

async function benchmark(): Promise<{ score: number | null; passes: number; ms: number; renderer: string; maxTex: number; maxSamples: number }> {
  const c = document.createElement('canvas'); c.width = c.height = 1;
  const gl = c.getContext('webgl2', { antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
  if (!gl) return { score: null, passes: 0, ms: 0, renderer: 'no webgl2', maxTex: 0, maxSamples: 0 };
  const dbg = gl.getExtension('WEBGL_debug_renderer_info');
  const renderer = String(dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
  const maxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE) as number, maxSamples = gl.getParameter(gl.MAX_SAMPLES) as number;
  const sh = (type: number, src: string) => { const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const prog = gl.createProgram()!; gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return { score: null, passes: 0, ms: 0, renderer, maxTex, maxSamples };
  const S = 1024;
  const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
  const px = new Uint8Array(64 * 64 * 4); for (let i = 0; i < px.length; i++) px[i] = (i * 2654435761) >>> 24;
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 64, 64, 0, gl.RGBA, gl.UNSIGNED_BYTE, px); gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
  const target = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, target); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, S, S);
  const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, target, 0);
  gl.viewport(0, 0, S, S); gl.useProgram(prog); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.uniform1i(gl.getUniformLocation(prog, 't'), 0); const uk = gl.getUniformLocation(prog, 'k');
  // additive blending: an opaque full-screen pass would let the GPU skip the fragments the next pass covers (Apple hidden-surface removal,
  // Mali forward pixel kill), so only the last pass would be measured; blended passes all have to run
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
  const run = async (passes: number) => {
    const t0 = performance.now();
    for (let i = 0; i < passes; i++) { gl.uniform1f(uk, i * 0.37); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)!; gl.flush();
    for (;;) { const r = gl.clientWaitSync(sync, 0, 0); if (r === gl.ALREADY_SIGNALED || r === gl.CONDITION_SATISFIED) break; if (r === gl.WAIT_FAILED || performance.now() - t0 > 3000) { gl.deleteSync(sync); return -1; } await new Promise(r => setTimeout(r, 1)); }
    gl.deleteSync(sync); return performance.now() - t0;
  };
  const start = performance.now();
  await run(1);   // compile, upload, first-use costs
  let passes = 2, ms = 0;
  for (;;) { ms = await run(passes); if (ms < 0) break; if (ms >= 40 || passes >= 4096 || performance.now() - start > 1500) break; passes *= 2; }
  // best of three equal batches: other work on the GPU (a page still loading, another tab) only ever makes a batch slower
  for (let i = 0; i < 2 && ms > 0 && performance.now() - start < 2000; i++) { const again = await run(passes); if (again > 0) ms = Math.min(ms, again); }
  const total = performance.now() - start;
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return { score: ms > 0 ? +(ms / passes / (S * S / 1e6)).toFixed(4) : null, passes, ms: Math.round(total), renderer, maxTex, maxSamples };
}

let running: Promise<DeviceProfile> | null = null;

/** Profile this device (or reuse the cached profile unless `fresh`), store it, and report the tier to the quality module. */
export function profileDevice(fresh = false): Promise<DeviceProfile> {
  if (running) return running;
  running = (async () => {
    const coarse = matchMedia('(pointer: coarse)').matches, dpr = window.devicePixelRatio || 1, screenStr = `${screen.width}x${screen.height}@${dpr}`;
    fresh ||= new URLSearchParams(location.search).get('profile') === 'fresh';
    if (!fresh) { try { const c = JSON.parse(localStorage.getItem(PROFILE_KEY) ?? 'null') as DeviceProfile | null; if (c && c.screen === screenStr && Date.now() - Date.parse(c.at) < 7 * 864e5) { setProfileTier(c.tier); if (PERF_BUILD) (window as unknown as { __arsannProfile?: DeviceProfile }).__arsannProfile = c; return c; } } catch { /* no cache */ } }
    const [b, refreshHz] = await Promise.all([benchmark(), measureRefresh()]);
    const nav = navigator as Navigator & { deviceMemory?: number };
    const p: DeviceProfile = { key: `${b.renderer}|${screenStr}`, renderer: b.renderer, maxTex: b.maxTex, maxSamples: b.maxSamples, cores: nav.hardwareConcurrency ?? null,
      memoryGB: nav.deviceMemory ?? null, screen: screenStr, dpr, coarse, refreshHz, score: b.score, passes: b.passes, benchMs: b.ms, tier: 'low', at: new Date().toISOString() };
    p.tier = pickTier(p);
    try { localStorage.setItem(PROFILE_KEY, JSON.stringify(p)); } catch { /* private mode: profile again next visit */ }
    setProfileTier(p.tier);
    if (PERF_BUILD) (window as unknown as { __arsannProfile?: DeviceProfile }).__arsannProfile = p;   // diagnostics builds: read by the runner and the panel
    return p;
  })();
  return running;
}
