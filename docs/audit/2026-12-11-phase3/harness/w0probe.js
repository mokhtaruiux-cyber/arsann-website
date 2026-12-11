// W0 probe (ARS-122): split the car world's per-frame main-thread cost. Runs inside the page; returns a promise.
// For N frames (one per rAF), forces one car render and times: car.render total, renderer.render (scene / fxaa quad),
// shadow pass, per-draw work (renderBufferDirect: program, uniforms, state, draw), and counts draws and scene objects.
(async (N) => {
  const car = window.__car, r = car.renderer, main = car.camera;
  const now = () => performance.now();
  const acc = { frames: 0, carMs: 0, sceneRenderMs: 0, quadMs: 0, shadowMs: 0, drawMainMs: 0, drawShadowMs: 0, drawsMain: 0, drawsShadow: 0, onBeforeMs: 0 };
  const per = []; const cls = { prog: [0, 0], mat: [0, 0], same: [0, 0] }; let lastProg = null, lastMat = null; const progs = new Set(), mats = new Set();
  const scn = car.scene, oUMW = scn.updateMatrixWorld; let umw = 0;
  scn.updateMatrixWorld = function (...a) { if (!mine) return oUMW.apply(this, a); const t = now(); try { return oUMW.apply(this, a); } finally { umw += now() - t; } };
  const oRender = r.render, oRBD = r.renderBufferDirect, oShadow = r.shadowMap.render;
  let inShadow = false, nRender = 0, mine = false;
  r.render = function (scene, camera) { if (!mine) return oRender.call(this, scene, camera); const t = now(); const res = oRender.call(this, scene, camera); const d = now() - t; if (nRender++ === 0) acc.sceneRenderMs += d; else acc.quadMs += d; return res; };
  r.shadowMap.render = function (...a) { if (!mine) return oShadow.apply(this, a); const t = now(); inShadow = true; try { return oShadow.apply(this, a); } finally { inShadow = false; acc.shadowMs += now() - t; } };
  r.renderBufferDirect = function (...a) { if (!mine) return oRBD.apply(this, a); const t = now(); const res = oRBD.apply(this, a); const d = now() - t;
    if (inShadow) { acc.drawShadowMs += d; acc.drawsShadow++; } else { acc.drawMainMs += d; acc.drawsMain++;
      const mat = a[3], prog = r.properties.get(mat).currentProgram; const k = prog !== lastProg ? 'prog' : mat !== lastMat ? 'mat' : 'same';
      cls[k][0]++; cls[k][1] += d; lastProg = prog; lastMat = mat; progs.add(prog); mats.add(mat); }
    return res; };
  const frame = () => new Promise(res => requestAnimationFrame(() => { nRender = 0; lastProg = null; lastMat = null; mine = true; const t = now(); try { car.render(car.lastFrame()); } finally { mine = false; } const d = now() - t; acc.carMs += d; per.push(d); acc.frames++; res(); }));
  try { for (let i = 0; i < 5; i++) await frame(); umw = 0; for (const k in acc) acc[k] = 0; per.length = 0; for (const k in cls) cls[k] = [0, 0]; progs.clear(); mats.clear(); for (let i = 0; i < N; i++) await frame(); }
  finally { scn.updateMatrixWorld = oUMW; r.render = oRender; r.renderBufferDirect = oRBD; r.shadowMap.render = oShadow; }
  let objs = 0, meshes = 0, visibleMeshes = 0, autoM = 0; car.scene.traverse(o => { objs++; if (o.matrixAutoUpdate) autoM++; if (o.isMesh || o.isPoints || o.isLine) { meshes++; let v = o.visible; for (let p = o.parent; v && p; p = p.parent) v = p.visible; if (v) visibleMeshes++; } });
  const f = acc.frames, m = x => +(x / f).toFixed(3);
  per.sort((a, b) => a - b);
  return { frames: f, carMs: m(acc.carMs), carP50: +per[f >> 1].toFixed(2), sceneRenderMs: m(acc.sceneRenderMs), quadMs: m(acc.quadMs), shadowMs: m(acc.shadowMs),
    drawMainMs: m(acc.drawMainMs), drawShadowMs: m(acc.drawShadowMs), drawsMain: m(acc.drawsMain), drawsShadow: m(acc.drawsShadow),
    ownJsMs: m(acc.carMs - acc.sceneRenderMs - acc.quadMs), walkSortMs: m(acc.sceneRenderMs - acc.shadowMs - acc.drawMainMs), shadowWalkMs: m(acc.shadowMs - acc.drawShadowMs),
    umwMs: m(umw), autoMatrix: autoM, objs, meshes, visibleMeshes, progs: progs.size, mats: mats.size, byKind: Object.fromEntries(Object.entries(cls).map(([k, [n, t]]) => [k, { n: +(n / f).toFixed(1), ms: +(t / f).toFixed(3), us: n ? Math.round(t * 1000 / n) : 0 }])), programs: r.info.programs?.length, multiDraw: !!r.getContext().getExtension('WEBGL_multi_draw') };
})
