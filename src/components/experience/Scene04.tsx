'use client';
import { useCallback, useState } from 'react';
import { Scene04Car } from './Scene04Car';
import { Scene04CarLive } from './Scene04CarLive';
import type { Lang } from '@/content/scene01';
import { feature } from '@/lib/engine/features';
import { backendFor, webglGone } from '@/lib/engine/backend';
import { gfx } from '@/lib/engine/stability';

/** Which car scene to show: live 3D everywhere the browser can unpack it, at the same detail on every device.
 *  The earlier image sequence stays as the fallback (and with `?car=old`). */
export function readCarMode(): 'live' | 'frames' {
  if (typeof window === 'undefined') return 'frames';
  if (new URLSearchParams(window.location.search).get('car') === 'old') return 'frames';
  // ARS-165: no WebGL for the rest of this visit: Scene 04 is its film alone (Scene04CarLive then never builds the car world), else its
  // picture sequence (a 2D canvas, like the film)
  // ARS-173: the city as still pictures (lib/film/cityChain.ts, in Scene04CarLive: no WebGL is used) where neither a film nor the live world can be shown
  if (backendFor('s04') === 'still') return 'live';
  if (webglGone()) return backendFor('s04') === 'film' ? 'live' : 'frames';
  if (typeof DecompressionStream === 'undefined') return 'frames';
  // ARS-161 (?p6=-recover): this visit lost a WebGL context while the car world was being prepared or drawn, and Scene 04 is not a film:
  // the rebuilt page gives Scene 04 as its picture sequence (the existing fallback for a lost car canvas) instead of the same build again
  if (feature('recover') && backendFor('s04') !== 'film' && gfx.visitLosses().some(l => l.phase.startsWith('car:'))) return 'frames';
  return 'live';
}

export function Scene04({ mode, onError, lang }: { mode: 'live' | 'frames'; onError: () => void; lang: Lang }) {
  return mode === 'live' ? <Scene04CarLive onError={onError} lang={lang} /> : <Scene04Car />;
}

export function useCarMode() {
  const [mode, setMode] = useState(readCarMode);
  const fail = useCallback(() => setMode('frames'), []);
  return [mode, fail] as const;
}
