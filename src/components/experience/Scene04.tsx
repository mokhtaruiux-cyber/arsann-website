'use client';
import { useCallback, useState } from 'react';
import { Scene04Car } from './Scene04Car';
import { Scene04CarLive } from './Scene04CarLive';

/** Which car scene to show: live 3D everywhere the browser can unpack it, at the same detail on every device.
 *  The earlier image sequence stays as the fallback (and with `?car=old`). */
export function readCarMode(): 'live' | 'frames' {
  if (typeof window === 'undefined') return 'frames';
  if (new URLSearchParams(window.location.search).get('car') === 'old') return 'frames';
  return typeof DecompressionStream === 'undefined' ? 'frames' : 'live';
}

export function Scene04({ mode, onError }: { mode: 'live' | 'frames'; onError: () => void }) {
  return mode === 'live' ? <Scene04CarLive onError={onError} /> : <Scene04Car />;
}

export function useCarMode() {
  const [mode, setMode] = useState(readCarMode);
  const fail = useCallback(() => setMode('frames'), []);
  return [mode, fail] as const;
}
