/** Makes the horse scene's sand carry the whole dive: the same textures run to the horizon, large dune forms fade in with
 *  altitude, and the edge of the close-up patch dissolves when seen from high above. At walking height nothing changes. */
import * as THREE from 'three';

/** `value` 0 at the walking-scene camera heights, 1 from a few hundred metres up. */
export const altitude = { value: 0 };

export function farDunes(material: THREE.Material, patchCentre?: THREE.Vector2) {
  const previous = material.onBeforeCompile, key = material.customProgramCacheKey();
  material.onBeforeCompile = (shader, renderer) => {
    previous.call(material, shader, renderer);
    shader.uniforms.uHigh = altitude;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vFd;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvFd = (modelMatrix * vec4(transformed, 1.0)).xz;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
      varying vec2 vFd; uniform float uHigh;
      float fdHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float fdNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(fdHash(i), fdHash(i + vec2(1., 0.)), f.x), mix(fdHash(i + vec2(0., 1.)), fdHash(i + 1.), f.x), f.y); }
      // long, gently bent wind ridges with a lit face and a shorter shaded slip face; fades out before it can alias
      float fdRidges(vec2 w, float len) {
        vec2 p = vec2(.80 * w.x + .60 * w.y, -.60 * w.x + .80 * w.y) / len;
        float s = fract(p.x + (fdNoise(p * vec2(.9, .45)) - .5) * .9);
        float face = smoothstep(0., .68, s) - smoothstep(.68, .84, s) * 1.4 + smoothstep(.84, 1., s) * .4;
        float patchy = smoothstep(.25, .75, fdNoise(p * vec2(.55, .8) + 7.));
        return (face - .35) * patchy * (1. - smoothstep(.10, .30, fwidth(p.x)));
      }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
      float fdT = fdRidges(vFd, 70.) * .16 + fdRidges(vFd.yx + 37., 460.) * .20 + (fdNoise(vFd / 2600.) - .5) * .26 + (fdNoise(vFd / 340.) - .5) * .09;
      diffuseColor.rgb *= 1. + uHigh * fdT;`);
    if (patchCentre) shader.fragmentShader = shader.fragmentShader.replace('#include <dithering_fragment>',
      `#include <dithering_fragment>\ngl_FragColor.a *= 1. - uHigh * smoothstep(22., 66., length(vFd - vec2(${patchCentre.x.toFixed(1)}, ${patchCentre.y.toFixed(1)})));`);
  };
  material.customProgramCacheKey = () => `${key}|far-dunes-${patchCentre ? 'patch' : 'horizon'}`; material.needsUpdate = true;
}

/** Give the horizon plane the close-up patch's own material. The patch is exported without texture coordinates, so the plane
 *  drops its own too and both resolve to exactly the same sand colour. */
export function horizonSand(patch: THREE.Mesh, plane: THREE.Mesh) {
  const material = (patch.material as THREE.MeshStandardMaterial).clone();
  if (!patch.geometry.getAttribute('uv')) plane.geometry.deleteAttribute('uv');
  material.vertexColors = false;
  (plane.material as THREE.Material).dispose(); plane.material = material; farDunes(material);
}
