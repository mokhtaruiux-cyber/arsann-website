'use client';
import { useCallback, useState } from 'react';
import { Scene04Car } from './Scene04Car';
import { Scene04CarLive } from './Scene04CarLive';
import type { Lang } from '@/content/scene01';

/** Which car scene to show: live 3D everywhere the browser can unpack it, at the same detail on every device.
 *  The earlier image sequence stays as the fallback (and with `?car=old`). */
export function readCarMode(): 'live' | 'frames' {
  if (typeof window === 'undefined') return 'frames';
  if (new URLSearchParams(window.location.search).get('car') === 'old') return 'frames';
  return typeof DecompressionStream === 'undefined' ? 'frames' : 'live';
}

export function Scene04({ mode, onError, lang }: { mode: 'live' | 'frames'; onError: () => void; lang: Lang }) {
  return mode === 'live' ? <Scene04CarLive onError={onError} lang={lang} /> : <Scene04Car />;
}

export function useCarMode() {
  const [mode, setMode] = useState(readCarMode);
  const fail = useCallback(() => setMode('frames'), []);
  return [mode, fail] as const;
}
