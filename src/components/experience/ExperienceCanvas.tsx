'use client';
import { Canvas, useThree } from '@react-three/fiber';
import { Suspense, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { pickTier, type Tier } from '@/lib/recon/config';
import { dprRange, readRenderFlags } from '@/lib/renderFlags';
import { scheduler } from '@/lib/engine/scheduler';
import { adopt, perf, perfDpr } from '@/lib/perf/flags';
import { coarse, quality, requestedMode } from '@/lib/perf/quality';
import { Composer, EarthScene, Probe, type ReconProps } from './EarthScene';
import { EarthStars } from './EarthStars';

function ContextLossListener({ onLost }: { onLost?: () => void }) {
  const canvas = useThree(state => state.gl.domElement);
  useEffect(() => {
    const handleLoss = (event: Event) => {
      event.preventDefault();
      onLost?.();
    };
    canvas.addEventListener('webglcontextlost', handleLoss);
    return () => canvas.removeEventListener('webglcontextlost', handleLoss);
  }, [canvas, onLost]);
  return null;
}

/** Slice D: the Earth canvas runs with frameloop="never" and is advanced by the application scheduler in its render phase, once per frame,
 *  after Lenis and the progress publication. Skipped while paused (Scene 02 covers the Earth). After a pause or a hidden tab the R3F clock is
 *  re-based, so the frame probe never sees one fake multi-second frame. */
function SchedulerBridge({ paused }: { paused?: boolean }) {
  const get = useThree(s => s.get); const pausedRef = useRef(!!paused);
  useEffect(() => { pausedRef.current = !!paused; }, [paused]);
  useEffect(() => scheduler.add('render', f => {
    if (pausedRef.current) { scheduler.markSkip('earth'); return; }
    const st = get(); if (f.time - st.clock.elapsedTime > 0.25) st.clock.elapsedTime = f.time - f.dt;
    st.advance(f.time, true); scheduler.markRender('earth');
  }, 10, 'earth'), [get]);
  return null;
}

/** The persistent R3F canvas shell. Future scenes mount their own components inside it; Scene 01 mounts EarthScene.
 *  Picks the quality tier from device capability (GPU limits, pointer, memory, link speed) and reports WebGL context loss. */
export function ExperienceCanvas(props: ReconProps) {
  // ARS-121: ?quality=auto profiles the device (cached after the first visit; ?profile=fresh measures again)
  useEffect(() => { if (requestedMode() === 'auto' && coarse()) void import('@/lib/perf/deviceProfile').then(m => m.profileDevice()); }, []);   // ARS-121: phones and tablets only
  const [tier, setTier] = useState<Tier | null>(null); const [fmt, setFmt] = useState<string | null>(null); const qualityRef = useRef('loading'); const [flags] = useState(readRenderFlags); const [legacyLoop] = useState(() => scheduler.legacy);
  // ARS-121: a quality preset sets the Earth's pixel ratio and composer MSAA; ?quality=legacy keeps the texture tier's rule (1.5 / 2, 0 / 2 samples)
  const [earthQ] = useState(() => quality().mode === 'legacy' ? null : quality().earth);
  return (
    <Canvas frameloop={legacyLoop ? (props.paused ? 'never' : 'always') : 'never'} dpr={perfDpr(dprRange(earthQ ? earthQ.dprMax : tier === 'low' ? 1.5 : 2, flags))} camera={{ position: [0, 6, 26], fov: 35, near: 0.05, far: 500 }} gl={{ antialias: flags.canvasAntialias ?? false,   /* the final pass is a full-screen quad: canvas MSAA only cost GPU time (master plan §25, pixel-identical) */ powerPreference: 'high-performance', preserveDrawingBuffer: !props.projection }} flat
      onCreated={({ gl }) => {
        gl.toneMapping = THREE.AgXToneMapping; gl.toneMappingExposure = 1; gl.setClearColor(new THREE.Color('#1E1E14'), 1); adopt(gl, 'earth', { pixelRatio: false });
        const q = new URLSearchParams(window.location.search); const maxTex = q.get('maxtex') ? +(q.get('maxtex') as string) : gl.capabilities.maxTextureSize;
        const nav = navigator as Navigator & { deviceMemory?: number; connection?: { downlink?: number; effectiveType?: string; saveData?: boolean } };
        const override = props.tier ?? q.get('tier');
        const connection = nav.connection;
        const slow = connection?.saveData || ['slow-2g', '2g', '3g'].includes(connection?.effectiveType ?? '') || (connection?.downlink ?? 10) < 3;
        const conserve = props.projection && slow && override == null;
        setFmt(props.format ?? q.get('fmt') ?? (maxTex < 4096 || conserve ? 'webp' : 'ktx2'));
        setTier(pickTier(maxTex, { coarse: window.matchMedia('(pointer: coarse)').matches, deviceMemory: nav.deviceMemory, downlink: connection?.downlink, override: override ?? (conserve ? 'low' : null) }));
      }}>
      <ContextLossListener onLost={props.onContextLost} />
      {!legacyLoop && <SchedulerBridge paused={props.paused} />}
      <color attach="background" args={['#1E1E14']} />
      {tier && <EarthStars count={tier === 'low' ? 5000 : 9000} />}
      {tier && fmt && <Suspense fallback={null}><EarthScene {...props} format={fmt} tier={tier} qualityRef={qualityRef} /></Suspense>}
      {tier && <Composer exposure={props.exposure ?? 1} samples={perf.off('aa') ? 0 : flags.msaa ?? (earthQ ? earthQ.samples : tier === 'low' ? 0 : 2)} glow={props.sunGlow} nightRef={props.nightRef} />}
      {tier && <Probe onStats={props.onStats} tier={tier} qualityRef={qualityRef} />}
    </Canvas>
  );
}
