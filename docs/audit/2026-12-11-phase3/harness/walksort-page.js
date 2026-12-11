window.__wsBench = async (ids, { nocull = false, n = 400 } = {}) => {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const cps = window.__perfBench.CHECKPOINTS.filter(c => c.renderer === 'car');
  window.__arsann.jump(window.__perfBench.storyP(cps.find(c => c.id === ids[0])));
  for (let i = 0; i < 120 && !window.__car?.timings?.fullMs; i++) await sleep(500);
  const car = window.__car, r = car.renderer, sm = r.shadowMap, scene = car.scene;
  const cells = []; scene.traverse(o => { if (o.isGroup && /^cell /.test(o.name)) cells.push(o); });
  const obr = scene.onBeforeRender;
  if (nocull) scene.onBeforeRender = function (...a) { obr.apply(this, a); cells.forEach(g => { g.visible = true; }); };
  let t0 = null, walk = []; const R = r.render, SM = sm.render;
  r.render = function (s, c) { if (s === scene) t0 = performance.now(); return R.apply(this, arguments); };
  sm.render = function () { if (t0 != null) { walk.push(performance.now() - t0); t0 = null; } return SM.apply(this, arguments); };
  const med = a => +(a.reduce((s, v) => s + v, 0) / a.length).toFixed(4);
  const out = { cells: cells.length, nocull };
  try {
    for (const id of ids) {
      window.__arsann.jump(window.__perfBench.storyP(cps.find(c => c.id === id))); await sleep(2500);
      for (let i = 0; i < 20; i++) car.render(car.lastFrame());
      walk = []; const tot = [];
      for (let i = 0; i < n; i++) { const a = performance.now(); car.render(car.lastFrame()); r.getContext().finish?.(); tot.push(performance.now() - a); }
      let vis = 0; scene.traverseVisible(o => { if (o.isMesh) vis++; });
      out[id] = { walkSortMs: med(walk), renderMs: med(tot), visibleMeshes: vis, calls: r.info.render.calls };
    }
  } finally { r.render = R; sm.render = SM; scene.onBeforeRender = obr; }
  return out;
};
