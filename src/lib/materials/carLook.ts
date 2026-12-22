import type * as THREE from 'three';
import { attachLibrary, libraryManifest, type LibraryHandle, type LibraryOptions } from './library';

/** ARS-199 (on by default since ARS-205; ?p12=-materials for the look before): which car-world materials take which library material. First test only: Clean Asphalt on
 *  the roads (Scene 04 onwards), plan projection, detail mode (the road keeps its colour and roughness as the average). Every further
 *  choice is the owner's, per scene, seen side by side in ARSANN Studio (master plan §49.2). */
export const CAR_LOOK: [RegExp, string, LibraryOptions][] = [
  // the procedural ripple bump is off under the library (carScene.ts), so the map carries the grain alone. Owner, 2026-12-21 ("pave look
  // like small repetitive tiles?"): at normal 2.5 the 2.1 m tile showed as a grid of squares; 1.5 with detile keeps the grain, no grid
  [/asphalt/i, 'clean_asphalt', { projection: 'plan', mode: 'detail', normal: 1.5, detile: 1 }],
  // ARS-200: the same pairs as the Blender work copies (docs/MATERIALS_LIBRARY.md §6), for the names the web export carries.
  // Not in the web export under their Blender names: "Pure white architectural precast" and floor_tiles_02.
  [/^Landscaped median \| grass and soil$/, 'sparse_grass', { projection: 'plan', mode: 'detail', detile: 1 }],
  [/^marble_01$/, 'marble_01', { projection: 'box', mode: 'detail' }],
  [/^marble_tiles$/, 'marble_tiles', { projection: 'box', mode: 'detail' }],
  // the city's precast walls ("Pure white architectural precast" in Blender) are exported as "T wall 0-4" (owner, 2026-12-21)
  [/^T wall \d+$/, 'concrete_wall_001', { projection: 'box', mode: 'detail' }],
  // owner, 2026-12-21: Blender's floor_tiles_02 ("Horizon block paving", ".001" "Continuous desert site"), the ceiling slats ("Canopy
  // bronze soffit rib", walnut; ".001" is the car's dashboard and is left alone) and the bollards ("FC | bollard | powder coated graphite")
  [/^floor_tiles_02(\.001)?$/, 'floor_tiles_02', { projection: 'plan', mode: 'detail', detile: 1 }],
  [/^Warm open pore walnut$/, 'oak_veneer_01', { projection: 'box', mode: 'detail' }],
  // owner, 2026-12-21: "Keep graphite, shinier" (authored roughness 0.38, metalness 0.5). Lower roughness and more metalness alone
  // only darkened them (nothing to reflect in the car world): the room reflection is what reads as shine
  [/^FC \| powder coated graphite$/, 'metal049a', { projection: 'box', mode: 'detail', shine: 0.45, metal: 0.85, reflect: 1 }],
  // the entrance bollards of Scene 07 (Blender "Entrance bollard") are this one, with the luminaire housings, impact bases and
  // expansion joints (authored roughness 0.39, metalness 0.38); ".001" is a parking sensor body and is left alone
  [/^Charcoal \/ anodized metal$/, 'metal049a', { projection: 'box', mode: 'detail', shine: 0.45, metal: 0.85, reflect: 1 }],
  // owner, 2026-12-21 ("are you sure pave material used across all scenes?"): the paving had none; its slab grid and tones are drawn
  // in carScene.ts (GROUND) and stay. Cement and kerbs: Concrete048; limestone pavers: Marble 01, as Blender uses it for limestone
  [/^FC \| RZ cement (pavers|slabs large)$/, 'concrete048', { projection: 'plan', mode: 'detail', detile: 1 }],
  [/^FC \| (RZ )?kerb stone$/, 'concrete048', { projection: 'box', mode: 'detail' }],
  [/^FC \| limestone paver (light|mid|warm)$/, 'marble_01', { projection: 'plan', mode: 'detail', detile: 1 }],
  // owner, 2026-12-21 ("go get materials please for ... limestone facades, board-formed concrete and the car-wash pad"): each keeps its own
  // authored colour (detail mode), so one stone serves the warm, pearl and rose limestones and the sandstone
  [/^(Warm Najdi limestone \| honed|KC V8 \| warm limestone podium|Pearl \/ honed limestone|Riyadh limestone|FC \| B limestone|VALET \| honed limestone|FC \| garage limestone wall|Parking \| warm stone facade panels|T far stone|FC \| FD stone pilaster|Rose sandstone \| natural)$/,
    'travertine009', { projection: 'box', mode: 'detail' }],
  [/^(Original fine mottled cast concrete|Pearl precast concrete \| fine aggregate|FC \| garage precast column|FC \| garage ceiling concrete)$/, 'concrete046', { projection: 'box', mode: 'detail' }],
  [/^Board formed concrete$/, 'wood_textured_concrete', { projection: 'box', mode: 'detail' }],
  [/^S11 \| wash pad concrete$/, 'concrete048', { projection: 'plan', mode: 'detail', detile: 1 }],
  // owner, 2026-12-21 ("add details and materials not look dummy shapes"): the town kit (lib/scene04/townKit.ts). Plaster walls as the
  // city's precast walls, limestone trim and shop cladding, concrete roofs, oak doors and mashrabiya, powder-coated metal
  [/^town kit \| (K wall|lod main)$/, 'concrete_wall_001', { projection: 'box', mode: 'detail' }],
  [/^town kit \| K (trim|stone)$/, 'travertine009', { projection: 'box', mode: 'detail' }],
  [/^town kit \| K roof$/, 'concrete048', { projection: 'box', mode: 'detail' }],
  [/^town kit \| K wood$/, 'oak_veneer_01', { projection: 'box', mode: 'detail' }],
  [/^town kit \| K metal$/, 'metal049a', { projection: 'box', mode: 'detail', shine: 0.6, metal: 0.7, reflect: 0.6 }],
];

/** true when a car-world material has a library material in CAR_LOOK (its procedural bump then gives way to the real map) */
export const hasCarLook = (name: string) => CAR_LOOK.some(([re]) => re.test(name));

/** attach the library materials of CAR_LOOK to the car world's materials (before their first compile); [] without the web files */
export async function carLibraryLook(renderer: THREE.WebGLRenderer, materials: THREE.Material[]): Promise<LibraryHandle[]> {
  const man = await libraryManifest(); if (!man) { console.info('[materials] no public/materials/manifest.json in this build (npm run materials)'); return []; }
  const out: LibraryHandle[] = [];
  for (const m of materials) {
    const std = m as THREE.MeshStandardMaterial;
    if (!std.isMeshStandardMaterial || std.transparent) continue;
    const hit = CAR_LOOK.find(([re]) => re.test(m.name)); const entry = hit && man.materials[hit[1]];
    if (hit && entry) out.push(attachLibrary(renderer, std, hit[1], entry, hit[2]));
  }
  return out;
}
