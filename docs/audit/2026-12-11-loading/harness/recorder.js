// In-page recorder (ARS-125), injected before any page script by lifecycle.mjs (Mac) and phone-diag.mjs (phone). See lifecycle.mjs for what it records.
(() => {
  if (window.__life) return;
  const L = window.__life = { ev: [], frames: [], ctxN: 0 };
  const now = () => Math.round(performance.now());
  const pos = () => { try { const a = window.__arsann; return a ? +a.progress().toFixed(5) : null; } catch { return null; } };
  const log = (k, d = {}) => L.ev.push({ t: now(), P: pos(), k, ...d });
  const isHold = n => n.nodeType === 1 && n.classList?.contains('scene-hold');
  new MutationObserver(ms => { for (const m of ms) {
    if (m.type === 'childList') { m.addedNodes.forEach(n => { if (isHold(n)) log('hold-on'); }); m.removedNodes.forEach(n => { if (isHold(n)) log('hold-off'); }); }
    else log('attr', { name: m.attributeName, v: m.target.getAttribute(m.attributeName), el: String(m.target.className || m.target.tagName).slice(0, 40) });
  } }).observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-glb-ready', 'data-ready', 'data-car-cover'] });
  const gc = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, ...a) {
    const r = gc.call(this, type, ...a);
    if (r && /webgl/.test(type) && !this.__life) { const n = this.__life = ++L.ctxN; const where = () => String(this.parentElement?.className || this.parentElement?.tagName || '(detached)').slice(0, 40);
      log('gl-context', { n, type, where: where() });
      this.addEventListener('webglcontextlost', () => log('gl-lost', { n, where: where() }));
      this.addEventListener('webglcontextrestored', () => log('gl-restored', { n })); }
    return r;
  };
  for (const C of [window.WebGL2RenderingContext, window.WebGLRenderingContext].filter(Boolean)) {
    const link = C.prototype.linkProgram, gpp = C.prototype.getProgramParameter;
    C.prototype.linkProgram = function (p) { L.links = (L.links || 0) + 1; return link.call(this, p); };
    C.prototype.getProgramParameter = function (p, q) { const t = performance.now(); const r = gpp.call(this, p, q); const d = performance.now() - t; if (q === 0x8B82 && d > 8) log('link-stall', { ms: +d.toFixed(1) }); return r; };
  }
  for (const k of ['info', 'warn', 'error']) { const f = console[k]; console[k] = function (...a) { const s = a.map(x => typeof x === 'string' ? x : (() => { try { return JSON.stringify(x); } catch { return String(x); } })()).join(' ');
    if (k !== 'info' || /^\[(scene|pvs|car|desert|earth)/i.test(s)) log('console', { level: k, s: s.slice(0, 220) }); return f.apply(this, a); }; }
  try { new PerformanceObserver(l => l.getEntries().forEach(e => log('longtask', { ms: Math.round(e.duration) }))).observe({ type: 'longtask', buffered: true }); } catch { /* not supported */ }
  let last = 0; const fr = t => { if (last) L.frames.push([Math.round(t), +(t - last).toFixed(1), pos()]); last = t; requestAnimationFrame(fr); }; requestAnimationFrame(fr);
})();
