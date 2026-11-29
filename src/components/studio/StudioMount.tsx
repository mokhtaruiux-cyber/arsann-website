'use client';
import dynamic from 'next/dynamic';
import { installGpuTracker } from './gpuTracker';

/** ARSANN Studio is compiled in only when NEXT_PUBLIC_STUDIO=1 (npm run dev:studio / STUDIO=1 scripts/perf/build.sh). In a production build the
 *  constant is false, the dynamic import and the tracker are dead code, and nothing of the Studio ships (verified by grepping the export for
 *  'ARSANN_STUDIO_V0'). */
const STUDIO = process.env.NEXT_PUBLIC_STUDIO === '1';
if (STUDIO) installGpuTracker();   // before any WebGL context exists, so allocations are complete
const Studio = STUDIO ? dynamic(() => import('./Studio').then(m => m.Studio), { ssr: false }) : null;
export function StudioMount() { return Studio ? <Studio /> : null; }
