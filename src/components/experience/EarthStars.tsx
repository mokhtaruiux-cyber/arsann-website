'use client';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { scene01Progress } from '@/lib/scene01/progress';
import { scheduler } from '@/lib/engine/scheduler';

/** Star field behind the Earth (owner request 2026-12-05): fine points of varied brightness with a slow twinkle, over the brand background colour,
 *  which stays as it is. The stars follow the camera (infinitely far) and fade out as the camera nears the surface. */
const VERT = `attribute float aSize; attribute float aSeed; attribute vec3 aTint; uniform float uDpr; uniform float uTime; varying float vA; varying vec3 vTint;
void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv;
  float tw = 0.75 + 0.25 * sin(uTime * (0.6 + aSeed * 1.7) + aSeed * 40.0);
  vA = tw; vTint = aTint; gl_PointSize = aSize * uDpr; }`;
const FRAG = `uniform float uFade; varying float vA; varying vec3 vTint;
void main(){ vec2 d = gl_PointCoord - 0.5; float r = dot(d, d) * 4.0; float a = exp(-r * 3.2) * vA * uFade; if (a < 0.004) discard; gl_FragColor = vec4(vTint * a, a); }`;

const ss = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

function makeStars(count: number) {
  let seed = 12345; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  const pos = new Float32Array(count * 3), size = new Float32Array(count), seeds = new Float32Array(count), tint = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const u = rnd() * 2 - 1, t = rnd() * Math.PI * 2, s = Math.sqrt(1 - u * u);
    pos.set([s * Math.cos(t) * 300, u * 300, s * Math.sin(t) * 300], i * 3);
    const b = Math.pow(rnd(), 5);                               // mostly faint, a few bright
    size[i] = 1.2 + b * 2.8; seeds[i] = rnd();
    const k = 0.55 + b * 3.2, warm = rnd();
    tint.set(warm < 0.2 ? [k, k * 0.9, k * 0.75] : warm > 0.85 ? [k * 0.8, k * 0.88, k] : [k, k, k * 0.95], i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  g.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1)); g.setAttribute('aTint', new THREE.BufferAttribute(tint, 3));
  const m = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uDpr: { value: 1 }, uTime: { value: 0 }, uFade: { value: 1 } } });
  const p = new THREE.Points(g, m); p.frustumCulled = false; p.renderOrder = -10; p.name = 'earth stars';
  return p;
}
/** Per frame, outside the component (it mutates three.js objects). */
function updateStars(points: THREE.Points, camera: THREE.Camera, dpr: number) {
  const m = points.material as THREE.ShaderMaterial, prog = scene01Progress.ref.current;
  camera.getWorldPosition(points.position);
  points.scale.setScalar(Math.min(1, ((camera as THREE.PerspectiveCamera).far || 500) * 0.8 / 300));   // always inside the far plane
  m.uniforms.uDpr.value = dpr; m.uniforms.uTime.value = scheduler.ambient();
  m.uniforms.uFade.value = 1 - ss(0.58, 0.78, prog); points.visible = m.uniforms.uFade.value > 0.01;
}

export function EarthStars({ count = 9000 }: { count?: number }) {
  const dpr = useThree(s => s.viewport.dpr);
  const points = useMemo(() => makeStars(count), [count]);
  useEffect(() => () => { points.geometry.dispose(); (points.material as THREE.Material).dispose(); }, [points]);
  useFrame(({ camera }) => updateStars(points, camera, dpr));
  return <primitive object={points} />;
}
