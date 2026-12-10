'use client';
import { useEffect } from 'react';

/** Phase 0 diagnostics panel (ARS-119). Compiled in only when NEXT_PUBLIC_PERF=1, like ARSANN Studio; in a production build the constant is
 *  false and the dynamic import below is dead code, so nothing of the panel ships (check: grep the export for ARSANN_PERF_PHASE0).
 *  Even in a diagnostics build it loads only with ?hud=1. */
const PERF = process.env.NEXT_PUBLIC_PERF === '1';
export function PerfMount() {
  useEffect(() => {
    if (!PERF || new URLSearchParams(location.search).get('hud') !== '1') return;
    let dispose: (() => void) | undefined, dead = false;
    void import('@/lib/perf/hud').then(m => { if (!dead) dispose = m.mountHud(); });
    return () => { dead = true; dispose?.(); };
  }, []);
  return null;
}
