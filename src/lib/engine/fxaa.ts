import * as THREE from 'three';
import { FXAAShader } from 'three/examples/jsm/shaders/FXAAShader.js';
import { perf } from '@/lib/perf/flags';

/** ARS-121 Phase 2: FXAA after the frame, for quality presets that turn MSAA off (?qaa=fxaa, lib/perf/quality.ts).
 *
 *  The scene is drawn to the canvas exactly as before, so every scene shader program stays the same (no recompiles, no tone-mapping
 *  change). The finished frame is then copied into a texture (one framebuffer copy) and drawn back through one full-screen FXAA pass.
 *  The copy holds the final sRGB colours, which is what FXAA expects, and the pass writes them unchanged except at edges.
 *  The HTML text and labels are never touched: they are not in the canvas. */
export function createFxaa(renderer: THREE.WebGLRenderer) {
  const size = new THREE.Vector2();
  const material = new THREE.ShaderMaterial({
    name: 'fxaa', uniforms: THREE.UniformsUtils.clone(FXAAShader.uniforms), vertexShader: FXAAShader.vertexShader, fragmentShader: FXAAShader.fragmentShader,
    depthTest: false, depthWrite: false, toneMapped: false,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material); quad.frustumCulled = false;
  const scene = new THREE.Scene(); scene.add(quad);
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  let frame: THREE.FramebufferTexture | null = null;
  return {
    /** call right after the scene was drawn to the canvas, in the same task */
    apply() {
      renderer.getDrawingBufferSize(size);
      if (!frame || frame.image.width !== size.x || frame.image.height !== size.y) {
        frame?.dispose();
        frame = new THREE.FramebufferTexture(size.x, size.y); frame.minFilter = THREE.LinearFilter; frame.magFilter = THREE.LinearFilter;
        material.uniforms.tDiffuse.value = frame; (material.uniforms.resolution.value as THREE.Vector2).set(1 / size.x, 1 / size.y);
      }
      renderer.copyFramebufferToTexture(frame);
      // The quad is opaque (no blending) and covers every pixel, so clearing first changes no pixel. It tells tiled phone GPUs
      // (Mali, Adreno, Apple) not to load the old frame back into tile memory before the pass.
      const clear = renderer.autoClear, shadows = renderer.shadowMap.autoUpdate;
      renderer.autoClear = perf.on('fxclear'); renderer.shadowMap.autoUpdate = false;   // ?perf=nofxclear (diagnostics builds): the pass without the clear
      try { renderer.render(scene, camera); } finally { renderer.autoClear = clear; renderer.shadowMap.autoUpdate = shadows; }
    },
    /** link the FXAA program ahead of its first use (while the canvas is still hidden) */
    compile: () => renderer.compileAsync(scene, camera),
    dispose() { frame?.dispose(); material.dispose(); quad.geometry.dispose(); },
  };
}
