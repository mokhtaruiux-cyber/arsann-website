/** ARS-175 (master plan §47.10): a technical event for the controlled beta's measurements (lib/beta/telemetry.ts): a film that cannot
 *  play, a still that does not load, a gate that ran out of time. A beta build only (NEXT_PUBLIC_BETA_METRICS set at build time): in every
 *  other build `ON` is false at compile time and a call does nothing. Details are engine facts (a film id, an error message), never
 *  anything about the visitor. */
const ON = !!process.env.NEXT_PUBLIC_BETA_METRICS;

export type Note = { ms: number; kind: string; d?: string };
const list: Note[] = [];

export function note(kind: string, d?: string) {
  if (!ON || list.length >= 60) return;
  list.push({ ms: Math.round(performance.now()), kind, ...(d ? { d: d.slice(0, 100) } : {}) });
}

export const notes = (): readonly Note[] => list;
