/** ARS-120 (Phase 1, item 3): renderer hand-off state shared between scenes.
 *  carFading: the live car canvas is fading in over the desert (first 8 % of Scene 04; the car holds film frame 0 there). The desert then keeps
 *  its last drawn frame on screen instead of drawing again, so a phone draws one 3D scene during the cross-fade instead of two.
 *  Off with ?p1=-handoff. */
export const handoff = { carFading: false };
