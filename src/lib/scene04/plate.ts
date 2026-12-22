import * as THREE from 'three';
import { asset } from '@/lib/asset';

// Owner, 2026-12-21: our car carries Saudi plates front and back, laid out like a private Saudi plate (owner's reference photo):
// Arabic digits and letters on the top row, Latin on the bottom row, and a strip on the right with the palm and swords, "السعودية" and
// K S A. The number is in plateNumber.ts.
import { PLATE, AR_LETTER, AR_DIGIT } from './plateNumber';

// a private plate is about 32 x 16.5 cm (the photo's proportions)
const W_M = 0.32, H_M = 0.165, W = 1024, H = Math.round(W * H_M / W_M);

let fonts: Promise<void> | null = null;
const loadFonts = () => fonts ??= Promise.all([
    new FontFace('ArsannPlateAr', `url(${asset('/fonts/ZaridSansAL-SemiBold.ttf')})`).load(),
    new FontFace('ArsannPlateEn', `url(${asset('/fonts/GeneralSans-Semibold.otf')})`).load(),
]).then(list => { list.forEach(f => document.fonts.add(f)); }).catch(() => undefined);

/** the national emblem in outline: a palm over two crossed curved swords, centred at (x, y), `s` pixels tall */
function emblem(g: CanvasRenderingContext2D, x: number, y: number, s: number) {
    g.save(); g.translate(x, y); g.scale(s / 100, s / 100);
    g.fillStyle = g.strokeStyle = '#1d2a22'; g.lineCap = 'round'; g.lineJoin = 'round';
    // trunk
    g.beginPath(); g.moveTo(-3, 22); g.quadraticCurveTo(-2, -10, -1.5, -28); g.lineTo(1.5, -28); g.quadraticCurveTo(2, -10, 3, 22); g.closePath(); g.fill();
    // fronds
    g.lineWidth = 3.2;
    for (const [dx, dy] of [[-30, -22], [-24, -40], [-10, -48], [10, -48], [24, -40], [30, -22], [-18, -12], [18, -12]]) {
        g.beginPath(); g.moveTo(0, -30); g.quadraticCurveTo(dx * 0.45, dy * 0.95 - 8, dx, dy); g.stroke();
    }
    // two swords, crossed below the palm, blades curving up at the ends
    g.lineWidth = 3.4;
    for (const k of [-1, 1]) {
        g.beginPath(); g.moveTo(-40 * k, 24); g.quadraticCurveTo(0, 46, 40 * k, 34); g.quadraticCurveTo(46 * k, 30, 48 * k, 22); g.stroke();
        g.beginPath(); g.moveTo(-40 * k, 18); g.lineTo(-40 * k, 30); g.stroke();   // hilt guard
    }
    g.restore();
}

/** the plate face, drawn once on a canvas */
function drawPlate(g: CanvasRenderingContext2D) {
    const ar = (px: number) => `600 ${px}px ArsannPlateAr, "Geeza Pro", "Noto Naskh Arabic", sans-serif`;
    const en = (px: number) => `600 ${px}px ArsannPlateEn, "Helvetica Neue", Arial, sans-serif`;
    const round = (x: number, y: number, w: number, h: number, r: number) => { g.beginPath(); g.roundRect(x, y, w, h, r); };
    g.fillStyle = '#0d0d0d'; round(0, 0, W, H, 46); g.fill();                    // black rim
    g.fillStyle = '#f7f7f4'; round(9, 9, W - 18, H - 18, 38); g.fill();          // white face
    const ink = '#111', line = 7, m = 26, stripX = W * 0.805, midY = H * 0.5, splitX = m + (stripX - m) * 0.52;
    g.strokeStyle = ink; g.lineWidth = line; g.lineJoin = 'round';
    round(m, m, W - 2 * m, H - 2 * m, 26); g.stroke();                          // inner frame
    g.beginPath(); g.moveTo(stripX, m); g.lineTo(stripX, H - m); g.stroke();      // strip divider
    g.beginPath(); g.moveTo(m, midY); g.lineTo(stripX, midY); g.stroke();         // rows
    g.beginPath(); g.moveTo(splitX, m); g.lineTo(splitX, H - m); g.stroke();      // digits | letters
    g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle';
    // evenly spaced glyphs, each drawn on its own, so no text shaping reorders them (same visual order as the Latin row below)
    const row = (chars: string[], x0: number, x1: number, y: number, font: string) => {
        g.font = font; const step = (x1 - x0) / chars.length;
        chars.forEach((c, i) => g.fillText(c, x0 + step * (i + 0.5), y));
    };
    const digitsAr = [...PLATE.digits].map(d => AR_DIGIT[+d]), lettersAr = [...PLATE.letters].map(l => AR_LETTER[l]);
    row(digitsAr, m + 22, splitX - 22, m + (midY - m) * 0.56, ar(150));
    row(lettersAr, splitX + 22, stripX - 22, m + (midY - m) * 0.5, ar(140));
    row([...PLATE.digits], m + 22, splitX - 22, midY + (H - m - midY) * 0.53, en(178));
    row([...PLATE.letters], splitX + 22, stripX - 22, midY + (H - m - midY) * 0.53, en(150));
    // the strip: a grey band on its left, the emblem, "السعودية", K S A, and the round inspection sticker
    const sx0 = stripX + line / 2, sx1 = W - m - line / 2, band = (sx1 - sx0) * 0.2;
    g.fillStyle = '#9a9c9c'; g.fillRect(sx0 + 4, m + 14, band, H - 2 * m - 28);
    const cx = (sx0 + band + 8 + sx1) / 2;
    emblem(g, cx, m + 62, 92);
    g.fillStyle = ink; g.font = ar(34); g.fillText('السعودية', cx, m + 140);
    g.font = en(64); ['K', 'S', 'A'].forEach((c, i) => g.fillText(c, cx, m + 200 + i * 66));
    g.fillStyle = '#2c2f33'; g.beginPath(); g.arc(cx, H - m - 52, 34, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#4a4f55'; g.beginPath(); g.arc(cx - 8, H - m - 60, 12, 0, Math.PI * 2); g.fill();
}

/** Front and rear plates for our car, in its own space (+y forward, +z up, metres). Measured on the exported car: the front bumper face
 *  is at y 2.076 (z 0.25-0.50).
 *  Rear (owner, 2026-12-21: "look at back sign and search where it should placed exactly on this tesla car"): a Model 3 carries it on the
 *  rear lower fascia (Tesla's service manual: on the fascia, lined up with its marks), in the leaning panel right under the trunk lid,
 *  whose lip holds the plate lights. On the exported car that panel runs from the bumper's fullest line (z 0.50, y -2.30) up to the
 *  lid's lower edge (z 0.745, y -2.226; the lid overhangs it by 3.6 cm), leaning in 16 degrees, and is within 5 mm of flat across 32 cm.
 *  The plate's top is 2 cm under the lid; before, it sat on the bumper's fullest line (centre z 0.47), lower than on the real car. */
export function addPlates(car: THREE.Object3D, renderer: THREE.WebGLRenderer) {
    const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const face = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.38, metalness: 0 }); face.name = 'Our car | number plate';
    const back = new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.6 }); back.name = 'Our car | number plate holder';
    void loadFonts().then(() => { const g = canvas.getContext('2d'); if (!g) return; drawPlate(g); tex.needsUpdate = true; });
    const plane = new THREE.PlaneGeometry(W_M, H_M), holder = new THREE.BoxGeometry(W_M + 0.014, 0.012, H_M + 0.014);
    const made: THREE.Object3D[] = [];
    for (const [y, z, front, lean] of [[2.088, 0.40, true, 0], [-2.2595, 0.647, false, -0.276]] as const) {
        const at = new THREE.Group(); at.position.set(0, y, z); at.rotation.x = lean;
        const p = new THREE.Mesh(plane, face); p.rotation.set(Math.PI / 2, 0, front ? Math.PI : 0, 'ZXY');   // stood up to face -y, then turned to +y in front
        p.position.y = front ? 0.0005 : -0.0005;
        const h = new THREE.Mesh(holder, back); h.position.y = front ? -0.0065 : 0.0065;
        at.add(h, p); car.add(at); made.push(at);
    }
    return { dispose: () => { made.forEach(o => o.removeFromParent()); plane.dispose(); holder.dispose(); face.dispose(); back.dispose(); tex.dispose(); } };
}
