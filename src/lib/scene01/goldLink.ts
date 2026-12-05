/** The gold digital link at the end of the desert. Timeline in Scene 03 progress `u`, then Scene 04 progress `q`. */
export const GOLD = {
  ignite: [0.82, 0.915],     // gold runs along the lead from the man's hand to the horse
  breakUp: [0.905, 0.985],   // the lead breaks into gold pixels, hand first
  halter: [0.905, 0.945],    // the halter lights up as the gold arrives
  corridorIn: [0.948, 1.0],  // from the horse into the corridor (u)
  corridorOut: [0.05, 0.14], // the corridor opens on the car (q)
};
/** Where the halter ring is on screen (fractions of the viewport): the corridor opens from this point. */
export const goldAnchor = { x: 0.5, y: 0.5 };
