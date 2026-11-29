/** Named reference frames: total story progress + frozen ambient time. Used by ARSANN Studio and the golden-frame harness, so the same shot is
 *  reproduced exactly (cloud drift, arc pulses and dive clouds depend on the ambient clock). Progress values match the v1.0 audit screenshots. */
export const AMBIENT_REF = 12;   // seconds: the ambient clock is frozen here for every reference capture
export const REFERENCE_FRAMES: { id: string; label: string; P: number }[] = [
  { id: 'earth-start', label: 'S1 Earth — hero', P: 0.0 },
  { id: 'earth-approach', label: 'S1 Approach', P: 0.13 },
  { id: 'earth-arcs', label: 'S1 Arcs + city labels', P: 0.22 },
  { id: 'earth-network', label: 'S1 Network', P: 0.26 },
  { id: 'earth-clouds', label: 'S1 Cloud cover', P: 0.30 },
  { id: 'earth-dive-handoff', label: 'S1→S2 hand-off', P: 0.338 },
  { id: 'dive', label: 'S2 Dive', P: 0.36 },
  { id: 'dive-landing', label: 'S2 Landing', P: 0.42 },
  { id: 'horse-wide', label: 'S3 Horse wide', P: 0.50 },
  { id: 'horse-face', label: 'S3 Horse face', P: 0.58 },
  { id: 'rein-close', label: 'S3 Hand + golden rope', P: 0.64 },
  { id: 'car-cockpit', label: 'S4 Cockpit', P: 0.72 },
  { id: 'car-boulevard', label: 'S4 Boulevard', P: 0.85 },
  { id: 'car-garage', label: 'S4 Garage', P: 0.97 },
];
