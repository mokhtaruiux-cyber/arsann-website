// Injected before any page script. Counts rAF callbacks, WebGL contexts, draw calls, triangles,
// shader-link stalls, texture/renderbuffer memory, React commits, long tasks, LoAF and layout shifts.
(() => {
  const now = () => performance.now();
  const A = window.__audit = {
    raf: 0, rafKinds: {}, ctx: [], draws: new Map(), tris: new Map(), frames: [], lt: [], loaf: [], cls: [], lcp: [], fcp: 0,
    shader: { links: 0, compiles: 0, stalls: [] }, texBytes: new Map(), rbBytes: new Map(), commits: 0, marks: {}, pinLog: [],
  };
  // ---- React commits (production React still calls the DevTools hook) ----
  let rid = 0;
  window.__REACT_DEVTOOLS_GLOBAL_HOOK__ = { renderers: new Map(), supportsFiber: true, isDisabled: false,
    inject() { return ++rid; }, onCommitFiberRoot() { A.commits++; }, onCommitFiberUnmount() {}, onPostCommitFiberRoot() {}, onScheduleFiberRoot() {}, checkDCE() {}, setStrictMode() {} };
  // ---- rAF accounting ----
  const rAF = window.requestAnimationFrame.bind(window); A.rAF = rAF;
  window.requestAnimationFrame = function (cb) {
    A.raf++;
    const src = String(cb); const k = src.length > 50 ? src.slice(0, 50) : src; A.rafKinds[k] = (A.rafKinds[k] || 0) + 1;
    return rAF(cb);
  };
  // ---- WebGL ----
  const ids = new WeakMap(); const st = new WeakMap(); let nid = 0;
  const cid = gl => { let i = ids.get(gl); if (i === undefined) { i = nid++; ids.set(gl, i); const c = gl.canvas; A.ctx.push({ id: i, at: Math.round(now()), cls: (c.className || c.parentElement?.className || '').toString().slice(0, 40), attrs: gl.getContextAttributes?.() }); st.set(gl, { unit: 0, b: {}, rb: null }); } return i; };
  const BPP = { 0x8058: 4, 0x8C43: 4, 0x1908: 4, 0x881A: 8, 0x8D62: 2, 0x8229: 1, 0x822B: 2, 0x8051: 3, 0x1907: 3, 0x8C41: 3, 0x88F0: 4, 0x81A6: 4, 0x8CAD: 8, 0x81A5: 2, 0x8CAC: 4, 0x8814: 16, 0x822E: 4, 0x8230: 8, 0x9278: 1, 0x9279: 1, 0x9274: .5, 0x9275: .5, 0x83F0: .5, 0x83F1: .5, 0x83F2: 1, 0x83F3: 1, 0x8C4C: .5, 0x8C4D: .5, 0x8C4E: 1, 0x8C4F: 1, 0x8E8C: 1, 0x8E8D: 1, 0x93B0: 1, 0x93D0: 1, 0x8D64: .5, 0x1903: 1, 0x1909: 1, 0x190A: 2 };
  const bpp = f => BPP[f] ?? 4;
  const face = t => (t >= 0x8515 && t <= 0x851A) ? 0x8513 : t;
  const setLevel = (gl, target, level, bytes) => { const s = st.get(gl); const tex = s?.b[s.unit]?.[face(target)]; if (!tex) return; const e = A.texBytes.get(tex) || { ctx: ids.get(gl), levels: {} }; const key = target + ':' + level; e.levels[key] = bytes; A.texBytes.set(tex, e); };
  for (const P of [window.WebGL2RenderingContext?.prototype, window.WebGLRenderingContext?.prototype].filter(Boolean)) {
    const wrap = (name, fn) => { const o = P[name]; if (!o) return; P[name] = function () { return fn.call(this, o, arguments); }; };
    for (const n of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'drawRangeElements']) wrap(n, function (o, a) {
      const i = cid(this); A.draws.set(i, (A.draws.get(i) || 0) + 1);
      if (a[0] === 4) { const count = n === 'drawArrays' || n === 'drawArraysInstanced' ? a[2] : n === 'drawRangeElements' ? a[3] : a[1]; const inst = n === 'drawElementsInstanced' ? a[4] : n === 'drawArraysInstanced' ? a[3] : 1; A.tris.set(i, (A.tris.get(i) || 0) + count / 3 * inst); }
      return o.apply(this, a);
    });
    // program names in the link log: SHADER_NAME, the first custom uniforms and the variant defines that decide three's program cache key
    const shaderName = new WeakMap(), progNames = new WeakMap();
    wrap('shaderSource', function (o, a) { const src = String(a[1]); const m = /#define SHADER_NAME (\S+)/.exec(src); const u = [...src.matchAll(/uniform \w+ (u[A-Z]\w*)/g)].map(x => x[1]).slice(0, 4).join('+'); const defs = ['USE_SHADOWMAP', 'USE_FOG', 'DEPTH_PACKING'].filter(d => src.includes('#define ' + d)).join(','); shaderName.set(a[0], (m ? m[1] : 'ShaderMaterial') + (u ? `[${u}]` : '') + (defs ? `{${defs}}` : '')); return o.apply(this, a); });
    wrap('attachShader', function (o, a) { const l = progNames.get(a[0]) || []; l.push(shaderName.get(a[1]) || '?'); progNames.set(a[0], l); return o.apply(this, a); });
    wrap('linkProgram', function (o, a) { const i = cid(this); A.shader.links++; (A.shader.linkLog ||= []).push({ at: Math.round(now()), ctx: i, sy: Math.round(scrollY), phase: A.label || 'load', name: (progNames.get(a[0]) || ['?']).join(' | ') }); return o.apply(this, a); });
    wrap('compileShader', function (o, a) { A.shader.compiles++; return o.apply(this, a); });
    for (const n of ['getProgramParameter', 'getShaderParameter', 'getProgramInfoLog']) wrap(n, function (o, a) { const t = now(); const r = o.apply(this, a); const d = now() - t; if (d > 2) A.shader.stalls.push({ at: Math.round(t), ms: +d.toFixed(1), fn: n, ctx: ids.get(this), sy: Math.round(scrollY) }); return r; });
    wrap('activeTexture', function (o, a) { cid(this); st.get(this).unit = a[0] - 0x84C0; return o.apply(this, a); });
    wrap('bindTexture', function (o, a) { cid(this); const s = st.get(this); (s.b[s.unit] ||= {})[a[0]] = a[1]; return o.apply(this, a); });
    wrap('texStorage2D', function (o, a) { const [target, levels, fmt, w, h] = a; let b = 0; for (let l = 0; l < levels; l++) b += Math.max(1, w >> l) * Math.max(1, h >> l) * bpp(fmt); setLevel(this, target, 'S', b * (target === 0x8513 ? 6 : 1)); return o.apply(this, a); });
    wrap('texStorage3D', function (o, a) { const [target, levels, fmt, w, h, d] = a; let b = 0; for (let l = 0; l < levels; l++) b += Math.max(1, w >> l) * Math.max(1, h >> l) * d * bpp(fmt); setLevel(this, target, 'S3', b); return o.apply(this, a); });
    wrap('texImage2D', function (o, a) { const [target, level, fmt] = a; let w, h; if (a.length >= 8) { w = a[3]; h = a[4]; } else { const src = a[5]; w = src?.width || src?.videoWidth || 0; h = src?.height || src?.videoHeight || 0; } setLevel(this, target, level, w * h * bpp(fmt)); return o.apply(this, a); });
    wrap('compressedTexImage2D', function (o, a) { const [target, level, fmt, w, h] = a; setLevel(this, target, level, w * h * bpp(fmt)); return o.apply(this, a); });
    wrap('generateMipmap', function (o, a) { const s = st.get(this); const tex = s?.b[s.unit]?.[a[0]]; const e = tex && A.texBytes.get(tex); if (e && !Object.keys(e.levels).some(k => k.endsWith(':S'))) e.mip = true; return o.apply(this, a); });
    wrap('deleteTexture', function (o, a) { A.texBytes.delete(a[0]); return o.apply(this, a); });
    wrap('bindRenderbuffer', function (o, a) { cid(this); st.get(this).rb = a[1]; return o.apply(this, a); });
    wrap('renderbufferStorage', function (o, a) { const rb = st.get(this)?.rb; if (rb) A.rbBytes.set(rb, { ctx: ids.get(this), b: a[2] * a[3] * bpp(a[1]) }); return o.apply(this, a); });
    wrap('renderbufferStorageMultisample', function (o, a) { const rb = st.get(this)?.rb; if (rb) A.rbBytes.set(rb, { ctx: ids.get(this), b: a[3] * a[4] * bpp(a[2]) * Math.max(1, a[1]) }); return o.apply(this, a); });
    wrap('deleteRenderbuffer', function (o, a) { A.rbBytes.delete(a[0]); return o.apply(this, a); });
  }
  // Upload timing (wraps the already-wrapped functions): total and worst single call, with the scroll position.
  A.upload = { ms: 0, calls: 0, worst: [] };
  for (const P of [window.WebGL2RenderingContext?.prototype, window.WebGLRenderingContext?.prototype].filter(Boolean)) for (const n of ['texImage2D', 'texSubImage2D', 'compressedTexImage2D', 'compressedTexSubImage2D', 'texStorage2D', 'generateMipmap', 'bufferData']) {
    const o = P[n]; if (!o) continue; P[n] = function () { const t = now(); const r = o.apply(this, arguments); const d = now() - t; A.upload.ms += d; A.upload.calls++; if (d > 4) A.upload.worst.push({ at: Math.round(t), ms: +d.toFixed(1), fn: n, ctx: ids.get(this), sy: Math.round(scrollY), phase: A.label || 'load' }); return r; };
  }
  A.gpuMem = () => { const by = {}; for (const e of A.texBytes.values()) { let b = Object.values(e.levels).reduce((x, y) => x + y, 0); if (e.mip) b *= 4 / 3; by['tex' + e.ctx] = (by['tex' + e.ctx] || 0) + b; } for (const e of A.rbBytes.values()) by['rb' + e.ctx] = (by['rb' + e.ctx] || 0) + e.b; for (const k in by) by[k] = +(by[k] / 1048576).toFixed(1); by.liveTextures = A.texBytes.size; return by; };
  // ---- observers ----
  const obs = (type, fn) => { try { new PerformanceObserver(l => l.getEntries().forEach(fn)).observe({ type, buffered: true }); } catch { /* unsupported */ } };
  obs('longtask', e => A.lt.push({ at: Math.round(e.startTime), ms: Math.round(e.duration), sy: Math.round(scrollY) }));
  obs('long-animation-frame', e => A.loaf.push({ at: Math.round(e.startTime), ms: Math.round(e.duration), block: Math.round(e.blockingDuration), render: Math.round(e.renderStart ? e.startTime + e.duration - e.renderStart : 0), sy: Math.round(scrollY), scripts: (e.scripts || []).slice(0, 4).map(s => ({ ms: Math.round(s.duration), inv: s.invoker?.slice(0, 60), fn: s.sourceFunctionName, src: (s.sourceURL || '').split('/').pop() + ':' + s.sourceCharPosition, fl: Math.round(s.forcedStyleAndLayoutDuration) })) }));
  obs('layout-shift', e => { if (!e.hadRecentInput) A.cls.push({ at: Math.round(e.startTime), v: +e.value.toFixed(4), src: (e.sources || []).map(s => s.node?.className || s.node?.nodeName).slice(0, 3) }); });
  obs('largest-contentful-paint', e => A.lcp.push({ at: Math.round(e.startTime), el: e.element?.className || e.element?.nodeName, size: e.size }));
  obs('paint', e => { if (e.name === 'first-contentful-paint') A.fcp = Math.round(e.startTime); });
  // ---- milestones ----
  const mark = k => { if (!A.marks[k]) A.marks[k] = Math.round(now()); };
  const poll = () => {
    const c = document.querySelector('.s01-canvas'); if (c?.dataset.shell === 'true') mark('shell'); if (c?.dataset.ready === 'true') mark('earthReady');
    if (document.querySelector('.arsann-loader')) mark('loaderSeen'); else if (A.marks.loaderSeen) mark('loaderGone');
    if (document.querySelector('[data-glb-ready="true"]')) mark('desertActorsReady'); if (document.querySelector('.pin-spacer')) mark('pinSpacer');
    if (document.querySelector('.s02-canvas canvas')) mark('desertCanvas');
    if (!A.marks.desertActorsReady || !A.marks.loaderGone) setTimeout(poll, 20);
  };
  setTimeout(poll, 0);
  // ---- per-frame sampler (original rAF, not counted) ----
  A.start = (label) => {
    A.frames = []; A.label = label; let last = now(), lastRaf = A.raf; const lastD = new Map(A.draws), lastT = new Map(A.tris);
    const stage = document.querySelector('.s01-stage');
    const loop = () => {
      if (gen !== A.gen || !A.running) return;   // a stopped/restarted sampler never keeps a second loop alive
      const t = now(); const dr = {}, tr = {};
      for (const [k, v] of A.draws) { dr[k] = v - (lastD.get(k) || 0); lastD.set(k, v); }
      for (const [k, v] of A.tris) { tr[k] = Math.round(v - (lastT.get(k) || 0)); lastT.set(k, v); }
      const max = Math.max(1, document.documentElement.scrollHeight - innerHeight);
      const top = stage ? Math.round(stage.getBoundingClientRect().top) : 0;
      A.frames.push({ t: Math.round(t), dt: +(t - last).toFixed(2), sy: Math.round(scrollY), P: +(scrollY / max).toFixed(4), raf: A.raf - lastRaf, dr, tr, top, pos: stage ? getComputedStyle(stage).position : '' });
      last = t; lastRaf = A.raf; if (A.running && gen === A.gen) rAF(loop);
    };
    A.running = true; const gen = A.gen = (A.gen || 0) + 1; rAF(loop);
  };
  A.stop = () => { A.running = false; return A.frames.length; };
})();
