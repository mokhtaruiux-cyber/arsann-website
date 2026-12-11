// ARS-122: when each WebGL program is linked and first queried (where a phone without KHR_parallel_shader_compile blocks), per canvas,
// while the page scrolls like the bench's normal pass from P0 to P1. node docs/audit/2026-12-11-phase3/harness/linkprobe.mjs <url> <out.json> [P0] [P1] [secondsPerStory]
import { chromium } from '@playwright/test'; import fs from 'node:fs';
const [url, out, P0 = '0', P1 = '0.2', SPS = '90'] = process.argv.slice(2);
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
await ctx.addInitScript(() => {
  Error.stackTraceLimit = 60; const L = window.__links = []; const byProg = new Map();
  const where = gl => { const c = gl.canvas; let n = c, k = 0, cls = ''; while (n && k < 4 && !cls) { cls = (n.className && typeof n.className === 'string') ? n.className : ''; n = n.parentElement; k++; } return cls || c.id || 'canvas'; };
  for (const C of [WebGL2RenderingContext, WebGLRenderingContext]) {
    const P = C.prototype, link = P.linkProgram, attach = P.attachShader, src = P.shaderSource, info = P.getProgramInfoLog;
    const srcOf = new WeakMap();
    P.shaderSource = function (s, text) { srcOf.set(s, text); return src.call(this, s, text); };
    P.attachShader = function (p, s) { const r = byProg.get(p) ?? {}; const t = srcOf.get(s) ?? ''; const m = /#define SHADER_NAME (\S+)/.exec(t); if (m) r.name = m[1]; if (/void main/.test(t)) { const defs = (t.match(/^#define [A-Z_0-9]+.*$/gm) || []).filter(d => !/SHADER_NAME|PI|RECIPROCAL|EPSILON|LOG2|saturate|whiteComplement|HALF_PI|PI2|PI_HALF|OneOver/.test(d)).join(';'); (r.defs ??= []).push(defs.slice(0, 1500)); if (r.name === 'horse.coat.baked' || /SHADER_NAME horse.coat.baked/.test(t)) (r.src ??= []).push(t); } byProg.set(p, r); return attach.call(this, p, s); };
    P.linkProgram = function (p) { const r = byProg.get(p) ?? {}; r.linkAt = performance.now(); r.P = window.__arsann?.progress?.(); r.canvas = where(this); r.fb = !!this.getParameter(this.FRAMEBUFFER_BINDING); r.size = this.drawingBufferWidth + 'x' + this.drawingBufferHeight; r.stack = (new Error().stack || '').split('\n').slice(2, 60).map(x => x.trim().replace(/https?:\/\/[^/]+\/arsann-website\/_next\/static\/chunks\//, '')).join(' < '); r.i = L.length; L.push(r); byProg.set(p, r); return link.call(this, p); };
    P.getProgramInfoLog = function (p) { const r = byProg.get(p); const t0 = performance.now(); const v = info.call(this, p); if (r && r.firstUse == null) { r.firstUse = t0; r.useP = window.__arsann?.progress?.(); r.inCube = !!window.__inCube; r.blockMs = performance.now() - t0; } return v; };
  }
});
await ctx.addInitScript(() => {   // which first uses happen while a mirror capture draws into its cube target
  const iv = setInterval(() => { const r = window.__car?.renderer; if (!r || r.__wrapped) return; r.__wrapped = true; const set = r.setRenderTarget.bind(r);
    r.setRenderTarget = (t, ...a) => { window.__inCube = !!t?.isWebGLCubeRenderTarget; return set(t, ...a); }; clearInterval(iv); }, 200); });
const page = await ctx.newPage();
await page.goto(url); await page.waitForFunction(() => window.__arsann && window.__scrollToTotal, null, { timeout: 120000 }); await page.waitForTimeout(4000);
await page.evaluate(async ([a, b, s]) => { const t0 = performance.now(); await new Promise(done => { const step = () => { const P = +a + (performance.now() - t0) / (s * 1000); window.__scrollToTotal(Math.min(+b, P)); if (P < +b) requestAnimationFrame(step); else done(); }; requestAnimationFrame(step); }); }, [P0, P1, SPS]);
await page.waitForTimeout(3000);
if (process.env.DWELL) await page.waitForFunction(() => { let n = 0; window.__car?.scene?.traverse(o => { if (o.material?.isMeshBasicMaterial && /^mirror/.test(o.material.name)) n++; }); return n > 0; }, null, { timeout: +process.env.DWELL * 1000 }).catch(() => console.log('dwell timeout'));
const links = await page.evaluate(() => window.__links);
fs.writeFileSync(out, JSON.stringify(links, null, 0)); console.log('links', links.length);
await browser.close();
