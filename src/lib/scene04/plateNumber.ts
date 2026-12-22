// Owner, 2026-12-21: our car's Saudi plate (made-up number, owner's choice). Drawn on the car by plate.ts; the same number is the
// vehicle line in Scenes 07 and 09 and the ANPR read in the dashboard scene (content/scene05.ts). No three.js here: content imports it.
export const PLATE = { digits: '4821', letters: 'RSD' } as const;

// Latin letter -> Arabic letter on Saudi plates; Arabic-Indic digits for the top row
export const AR_LETTER: Record<string, string> = { A: 'ا', B: 'ب', J: 'ح', D: 'د', R: 'ر', S: 'س', X: 'ص', T: 'ط', E: 'ع', G: 'ق', K: 'ك', L: 'ل', Z: 'م', N: 'ن', H: 'هـ', U: 'و', V: 'ى' };
export const AR_DIGIT = '٠١٢٣٤٥٦٧٨٩';
/** "4821 RSD": as the Latin row reads, left to right */
export const PLATE_EN = `${PLATE.digits} ${PLATE.letters}`;
/** "د س ر ٤٨٢١": as the Arabic row reads, right to left (each Arabic letter stands above its Latin one, so the letters come out in
 *  the opposite order). Wrapped in a right-to-left isolate (U+2067 ... U+2069), so it lays out like the plate, digits on the left,
 *  in whatever direction the text around it runs */
export const PLATE_AR = `\u2067${[...PLATE.letters].reverse().map(l => AR_LETTER[l]).join(' ')} ${[...PLATE.digits].map(d => AR_DIGIT[+d]).join('')}\u2069`;
