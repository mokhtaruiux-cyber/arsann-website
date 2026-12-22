/** Scene 04 live car scene: the web export of the Blender car scene (public/models/scene04, written by scripts/export_car_web.py
 *  and scripts/pack_car.mjs) drawn as a pure function of story progress. Golden-hour sky and long ground shadows are baked
 *  (scripts/bake_car_web.py); geometry arrives in three stages; off-screen and far detail is skipped. */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { carAudio } from './carAudio';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createFxaa } from '@/lib/engine/fxaa';
import { carFiles, LATER_SCENES } from './carFiles';
import { createSteam } from './steam';
import { createDataLayer, type DataPath, type DataRing } from './dataLayer';
import { decodeStageAsync, bakeStageAsync, bakeTownAsync, dropStage, kept as keptByWorker, type Decoded } from './unpack';
import { STORY } from '@/lib/story/scenes';
import { overrides } from '@/lib/engine/registry';
import { carLibraryLook, hasCarLook } from '@/lib/materials/carLook';
import { addPlates } from './plate';
import { libraryManifest, type LibraryHandle } from '@/lib/materials/library';
import { createTrails, type TrailPath } from './lightTrails';
import { adopt, perf, PERF_BUILD } from '@/lib/perf/flags';
import { feature, featureAsked } from '@/lib/engine/features';
import { gfx } from '@/lib/engine/stability';
import { desktopUltra, quality } from '@/lib/perf/quality';
import { batchKey, folded, cellKey, digestArrays, type BakeJob, type BakedBatch } from './bakeCore';
import { fetchTable, isTownMaterial, makeTownStream, type TownStream } from './townStream';
import { buildTownKit, fetchPlacements, isHousePiece, kitKeys } from './townKit';
import { asset } from '@/lib/asset';

/** ARS-162 (?p6=-pacedcar): while a car world is prepared under a budget (Scene 04 as film: the live world is for Scene 05), each pause
 *  between two pieces of the build also waits for the page's pacer (the reader not scrolling the film, or near Scene 05) */
let pacer: (() => Promise<void>) | null = null;
const breathe = async () => { await new Promise<void>(r => setTimeout(r, 0)); if (pacer) await pacer(); };
/** ARS-111: name any piece of the build that blocked the page for more than 30 ms (a `car:` performance measure, read by the audit harness). */
const slow = (label: string, start: number) => { const end = performance.now(); if (end - start > 30) performance.measure(`car:${label}`, { start, end }); };
/** The files are gzipped; a server may already have undone that, so look at the first bytes. */
const gunzip = async (blob: Blob) => {
    const head = new Uint8Array(await blob.slice(0, 2).arrayBuffer());
    if (head[0] !== 0x1f || head[1] !== 0x8b)
        return blob.arrayBuffer();
    return new Response(blob.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
};
type GeomData = Decoded['geoms'] extends Map<number, infer G> ? G : never;
/** Owner, 2026-12-21 ("a bug in the car front glass"): the exported glass of our car stops about 12 cm above the bottom of the windscreen
 *  opening, so a light, untinted band of the cabin showed under a straight line. Its open bottom edge (the boundary of the glass's
 *  largest outline, within 3 cm of its front, +y in the car's own space) is continued 12 cm down the slope of the glass, under the
 *  bonnet, in the same mesh and material. The Blender files are not touched. */
function closeWindscreen(d: GeomData, length = 0.12): GeomData {
    const { position: p, index: ix, normal: nr, uv } = d, nv = p.length / 3;
    const key = (a: number, b: number) => a < b ? a * nv + b : b * nv + a;
    const uses = new Map<number, number>();
    for (let t = 0; t < ix.length; t += 3) for (let e = 0; e < 3; e++) { const k = key(ix[t + e], ix[t + (e + 1) % 3]); uses.set(k, (uses.get(k) ?? 0) + 1); }
    // outlines: vertices joined by open edges; the largest one is the glass's outer edge
    const next = new Map<number, number[]>();
    for (let t = 0; t < ix.length; t += 3) for (let e = 0; e < 3; e++) { const a = ix[t + e], b = ix[t + (e + 1) % 3];
        if (uses.get(key(a, b)) === 1) { (next.get(a) ?? next.set(a, []).get(a)!).push(b); (next.get(b) ?? next.set(b, []).get(b)!).push(a); } }
    const loop = new Map<number, number>(), size: number[] = [];
    for (const s of next.keys()) { if (loop.has(s)) continue; const st = [s]; let n = 0;
        while (st.length) { const v = st.pop()!; if (loop.has(v)) continue; loop.set(v, size.length); n++; st.push(...next.get(v)!); } size.push(n); }
    const outer = size.indexOf(Math.max(...size));
    let front = -Infinity; for (let v = 0; v < nv; v++) front = Math.max(front, p[v * 3 + 1]);
    const at = (v: number) => new THREE.Vector3(p[v * 3], p[v * 3 + 1], p[v * 3 + 2]);
    // open edges along the front, in their triangle's order, with the direction away from the triangle's third corner (down the glass)
    const edges: [number, number][] = [], down = new Map<number, THREE.Vector3>();
    for (let t = 0; t < ix.length; t += 3) for (let e = 0; e < 3; e++) {
        const a = ix[t + e], b = ix[t + (e + 1) % 3], c = ix[t + (e + 2) % 3];
        if (uses.get(key(a, b)) !== 1 || loop.get(a) !== outer || p[a * 3 + 1] < front - 0.03 || p[b * 3 + 1] < front - 0.03) continue;
        edges.push([a, b]);
        const A = at(a), E = at(b).sub(A), T = at(c).sub(A), out = T.sub(E.clone().multiplyScalar(T.dot(E) / E.lengthSq())).negate().normalize();
        for (const v of [a, b]) (down.get(v) ?? down.set(v, new THREE.Vector3()).get(v)!).add(out);
    }
    let span = 0; for (const [a, b] of edges) span += Math.abs(p[a * 3] - p[b * 3]);
    if (span < 1) return d;   // not the glass this was made for: leave it as exported
    const ends = [...down.keys()], extra = new Map(ends.map((v, k) => [v, nv + k]));
    const P = new Float32Array(p.length + ends.length * 3), N = new Int8Array(nr.length + ends.length * 3), U = uv ? new Float32Array(uv.length + ends.length * 2) : null;
    P.set(p); N.set(nr); U?.set(uv!);
    ends.forEach((v, k) => { const q = at(v).addScaledVector(down.get(v)!.normalize(), length), o = nv + k;
        P.set([q.x, q.y, q.z], o * 3); N.set(nr.subarray(v * 3, v * 3 + 3), o * 3); if (U) U.set(uv!.subarray(v * 2, v * 2 + 2), o * 2); });
    const I = nv + ends.length > 65535 ? new Uint32Array(ix.length + edges.length * 6) : new Uint16Array(ix.length + edges.length * 6);
    I.set(ix);
    edges.forEach(([a, b], k) => { const a2 = extra.get(a)!, b2 = extra.get(b)!; I.set([b, a, a2, b, a2, b2], ix.length + k * 6); });
    return { position: P, normal: N, uv: U, index: I } as GeomData;
}

/** Owner, 2026-12-21 ("barrier must be rounded not squared .. with metallic metal material"): the exported barrier arms are box pieces
 *  (0.62 m long, 18 x 16 cm, red and white in turn). Each becomes a tube of the same length along its longest side, 16 cm across,
 *  centred where the box was; the pieces still meet end to end, so the arm is one round, banded pole. The Blender files are not touched. */
function roundBar(box: THREE.BufferGeometry) {
    box.computeBoundingBox();
    const b = box.boundingBox!, size = b.getSize(new THREE.Vector3()), centre = b.getCenter(new THREE.Vector3());
    const axis = size.x >= size.y && size.x >= size.z ? 'x' : size.y >= size.z ? 'y' : 'z';
    const across = axis === 'x' ? Math.min(size.y, size.z) : axis === 'y' ? Math.min(size.x, size.z) : Math.min(size.x, size.y);
    const tube = new THREE.CylinderGeometry(across / 2, across / 2, size[axis], 20, 1, false);   // along y
    if (axis === 'x') tube.rotateZ(Math.PI / 2); else if (axis === 'z') tube.rotateX(Math.PI / 2);
    tube.deleteAttribute('uv');
    return tube.translate(centre.x, centre.y, centre.z);
}

export type CarScene = Awaited<ReturnType<typeof createCarScene>>;

/** ARS-191: a one-frame glitch in an exported scene. At frame i the car's body stands about 1 m above the road (its wheels do not) and
 *  the camera that follows it tips up about 5 degrees. The frame is replaced by one with the car halfway between frames i-1 and i+1 and
 *  the camera's rotation halfway between theirs (camera position and lens as exported). Nothing on disk changes; matrices are row-major. */
function smoothFrame(frames: { cam: number[]; car: number[] }[], i: number) {
  const read = (n: number, key: 'cam' | 'car') => { const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(); new THREE.Matrix4().fromArray(frames[n][key]).transpose().decompose(p, q, s); return { p, q, s }; };
  const write = (p: THREE.Vector3, q: THREE.Quaternion, s: THREE.Vector3) => new THREE.Matrix4().compose(p, q, s).transpose().toArray();
  if (!frames[i - 1] || !frames[i] || !frames[i + 1]) return;
  const at = read(i, 'cam'), a = read(i - 1, 'car'), b = read(i + 1, 'car');
  frames[i] = { ...frames[i], cam: write(at.p, read(i - 1, 'cam').q.slerp(read(i + 1, 'cam').q, 0.5), at.s), car: write(a.p.lerp(b.p, 0.5), a.q.slerp(b.q, 0.5), a.s.lerp(b.s, 0.5)) };
}

/** Owner, 2026-12-21 ("edit car path to turn on pave road not stone area"; again, with screenshots: "first fix car turn position as agreed
 *  before to be on pav not on stone area"): Scene 09, scene frames 104-236. The car comes down the garage drive (Blender x 93.5, heading
 *  south), turns right onto the cross street, drives west and turns right onto the road north (x 47). As exported:
 *  - along the cross street it drove at y -71.5. The garage forecourt's limestone paving covers the street's asphalt down to y -70.5
 *    (x 65-131), so the car's right side ran 7 cm from the stone and its mirror over it (frames 140-185);
 *  - both turns were long sweeps (about 9.5 m and 6.6 m radius) that cut the inside corners: the forecourt's corner at the drive
 *    (x 88.9, y -70.5) and the pavement's kerb corner at the road north (x 48.9, y -67.2), 17 cm from the car's side.
 *  Here the same drive and road north are joined through the middle of the westbound lane (y -72.75: between the centre line, y -75,
 *  and the stone), with 5 m turns (a Model 3's own turning circle). The car's side keeps at least 1.3 m from the stone along the
 *  street and about 0.9 m and 1.3 m from the two corners; the outer sweeps stay on asphalt (both checked). Each frame keeps its share of
 *  the distance travelled, its height, pitch and roll; the heading follows the new line; the camera is as exported. Matrices are
 *  row-major, Blender z up; the files on disk are untouched. */
function reshapePath(frames: { car: number[] }[], a: number, b: number, corners: { x: number; y: number; r: number }[]) {
    if (!frames[a] || !frames[b]) return;
    const at = (f: number) => [frames[f].car[3], frames[f].car[7]] as [number, number];
    const done: number[] = [0];
    for (let f = a + 1; f <= b; f++) { const [x0, y0] = at(f - 1), [x1, y1] = at(f); done.push(done[done.length - 1] + Math.hypot(x1 - x0, y1 - y0)); }
    const old = done[done.length - 1];
    // the new line: straight legs between the corners, each corner rounded to its radius
    type Piece = { len: number; at: (d: number) => [number, number, number, number] };   // x, y, heading x, heading y
    const pts: [number, number][] = [at(a), ...corners.map(c => [c.x, c.y] as [number, number]), at(b)];
    const pieces: Piece[] = [];
    let from: [number, number] = pts[0];
    for (let i = 1; i < pts.length - 1; i++) {
        const K = pts[i], P = pts[i - 1], N = pts[i + 1], r = corners[i - 1].r;
        const lu = Math.hypot(K[0] - P[0], K[1] - P[1]), lv = Math.hypot(N[0] - K[0], N[1] - K[1]);
        const u = [(K[0] - P[0]) / lu, (K[1] - P[1]) / lu], v = [(N[0] - K[0]) / lv, (N[1] - K[1]) / lv];
        const turn = Math.acos(Math.max(-1, Math.min(1, u[0] * v[0] + u[1] * v[1]))), side = Math.sign(u[0] * v[1] - u[1] * v[0]) || 1, t = r * Math.tan(turn / 2);
        const s0: [number, number] = [K[0] - u[0] * t, K[1] - u[1] * t], centre = [s0[0] - side * u[1] * r, s0[1] + side * u[0] * r];
        const f0 = from, leg = Math.hypot(s0[0] - f0[0], s0[1] - f0[1]);
        if (leg < 0 || Math.hypot(N[0] - K[0], N[1] - K[1]) < t) return;   // not the path this was made for: leave it as exported
        pieces.push({ len: leg, at: d => [f0[0] + u[0] * d, f0[1] + u[1] * d, u[0], u[1]] });
        pieces.push({ len: r * turn, at: d => { const ph = side * d / r, c = Math.cos(ph), sn = Math.sin(ph), rx = s0[0] - centre[0], ry = s0[1] - centre[1];
            return [centre[0] + rx * c - ry * sn, centre[1] + rx * sn + ry * c, u[0] * c - u[1] * sn, u[0] * sn + u[1] * c]; } });
        from = [K[0] + v[0] * t, K[1] + v[1] * t];
    }
    const end = pts[pts.length - 1], f1 = from, lastLen = Math.hypot(end[0] - f1[0], end[1] - f1[1]), w = [(end[0] - f1[0]) / lastLen, (end[1] - f1[1]) / lastLen];
    pieces.push({ len: lastLen, at: d => [f1[0] + w[0] * d, f1[1] + w[1] * d, w[0], w[1]] });
    const total = pieces.reduce((n, p) => n + p.len, 0);
    if (!(old > 0) || !(total > 0)) return;
    for (let f = a; f <= b; f++) {
        let d = done[f - a] / old * total, k = 0;
        while (k < pieces.length - 1 && d > pieces[k].len) d -= pieces[k++].len;
        const [x, y, dx, dy] = pieces[k].at(Math.min(d, pieces[k].len));
        const m = frames[f].car, turn = Math.atan2(-dx, dy) - Math.atan2(m[4], m[0]), c = Math.cos(turn), sn = Math.sin(turn), out = m.slice();
        for (let j = 0; j < 3; j++) { out[j] = c * m[j] - sn * m[4 + j]; out[4 + j] = sn * m[j] + c * m[4 + j]; }
        out[3] = x; out[7] = y;
        frames[f] = { ...frames[f], car: out };
    }
}

export async function createCarScene(canvas: HTMLCanvasElement, signal: AbortSignal, { onStage, pace }: { onStage?: (stage: number) => void; pace?: () => Promise<void> } = {}) {
    const small = Math.min(screen.width, screen.height) < 900 && matchMedia('(pointer: coarse)').matches;
    const t0 = performance.now();
    pacer = pace ?? null; signal.addEventListener('abort', () => { pacer = null; gfx.setPhase('idle'); });
    gfx.setPhase('car:files');   // ARS-161: what the GPU work is at each moment, recorded with a lost context (lib/engine/stability.ts)
    const store = await carFiles();
    const pack = async (name: string) => gunzip(await store.file(name));
    const json = await pack('scene.json.gz'), tp = performance.now();
    const data: any = JSON.parse(new TextDecoder().decode(json)); slow('parse scene.json', tp);
    await breathe();   // ARS-103: let a frame through between parses (the whole build was one 0.7 s task on a phone)
    // ---- later scenes in the same city (Scene 05 …): their new pieces, camera frames and label points continue the car film
    const carFrames = data.frames.length;
    const laterStages: [number, ArrayBuffer][] = [];
    data.points = [] as { name: string; p: number[]; from: number; to: number; near: number }[];
    const steamPts: { name: string; kind: 'jet' | 'vent'; p: number[]; d: number[]; reach: number }[] = [...(data.steam ?? [])];   // ARS-109
    const dataPaths: DataPath[] = [], dataRings: DataRing[] = [];   // ARS-143: Scene 12's data layer (route lines, service rings)
    const clears: { name: string; p: number[]; h: number[]; from: number }[] = [];   // ARS-147: Scene 16's clearing box (film frame it starts at)
    const clearBatches: [THREE.Mesh, number][] = [];   // merged batches of the city's pieces inside a clearing box, and that box's index
    const segments: { id: string; from: number; to: number }[] = [];   // film frames of each later scene
    // ARS-125 (?p4=-lookahead: one file after another, as before): every live later scene's files are asked for at once (shared with the
    // look-ahead's downloads, or read from the store); they are still unpacked and merged one scene after another, in the same order
    const laterLive = LATER_SCENES.filter(L => STORY.find(s => s.id === L.id)?.live);
    const baseMaterials = data.materials.length;   // Scene 04's own; later scenes' materials come after (see bakeShadows: short shadows)
    const asked = feature('lookahead') ? new Map(laterLive.map(L => [L.dir, carFiles(L.dir).then(f => { const got = new Map(['scene.json.gz', 's1.bin.gz', 's2.bin.gz', 's3.bin.gz'].map(n => [n, f.file(n)])); got.forEach(g => g.catch(() => {})); return got; })])) : null;
    asked?.forEach(a => a.catch(() => {}));
    for (const L of laterLive) {
        const files = await carFiles(L.dir), early = await asked?.get(L.dir), unzip = async (n: string) => gunzip(await (early?.get(n) ?? files.file(n)));
        const d: any = JSON.parse(new TextDecoder().decode(await unzip('scene.json.gz')));
        await breathe();
        const nMat = data.materials.length, nGeom = data.geoms.length, base = 10 * (laterStages.length / 3 + 1), from = data.frames.length;
        data.materials.push(...d.materials);
        data.geoms.push(...d.geoms.map((g: any) => ({ ...g, mat: g.mat + nMat, s: g.s + base })));
        data.instances.push(...d.instances.map((it: any) => ({ ...it, g: it.g + nGeom })));
        // pieces that switch on inside a later scene (e.g. Scene 08's charging cable) are hidden through everything before it
        for (const k of Object.keys(d.vis)) if (!(k in data.vis)) data.vis[k] = new Array(from).fill(0);
        // owner, 2026-12-21 ("cable still on floor after car moved from charge to next scene"): Scene 08 added the cable's contact shadow; the
        // scenes exported after it do not list it, so it kept its last state (on) to the end. A piece a later scene does not list follows the
        // piece it belongs to (VIS_WITH) when that scene lists it, and only otherwise keeps its last state
        const VIS_WITH: Record<string, string> = { 'EV | cable contact shadow': 'EV | charging cable our car' };
        for (const [k, v] of Object.entries(data.vis) as [string, number[]][]) data.vis[k] = v.concat(d.vis[k] ?? d.vis[VIS_WITH[k]] ?? new Array(d.frames.length).fill(v[v.length - 1]));
        data.frames.push(...d.frames);
        // ARS-191 (?p11=+spikefix, candidate): Scene 09, scene frame 95: the car hops 1 m up for one frame and the camera follows it
        if (L.id === 'valet' && feature('spikefix')) smoothFrame(data.frames, from + 95);
        if (L.id === 'valet') reshapePath(data.frames, from + 104, from + 236, [{ x: 93.5, y: -72.75, r: 5 }, { x: 47, y: -72.75, r: 5 }]);   // owner, 2026-12-21: on the road, off the stone
        await breathe();
        segments.push({ id: L.id, from, to: data.frames.length - 1 });
        // ARS-146: a label with its own window (f0/f1, film frames into its scene: Scene 15's sector names) is shown only then
        data.points.push(...(d.labels ?? []).map((l: any) => ({ ...l, from: from + (l.f0 ?? L.labelAt ?? 0), to: l.f1 != null ? from + l.f1 : L.labelTo == null ? Infinity : from + L.labelTo, near: L.near ?? 16 })));
        steamPts.push(...(d.steam ?? []));
        dataPaths.push(...(d.paths ?? [])); dataRings.push(...(d.rings ?? []));
        clears.push(...(d.clears ?? []).map((c: any) => ({ ...c, from: from + (c.f0 ?? 0) })));
        for (const st of [1, 2, 3]) laterStages.push([st + base, await unzip(`s${st}.bin.gz`)]);
    }
    const q = quality().car;   // ARS-121: pixel ratio, MSAA and shadow size come from the quality preset (?quality=legacy: as before)
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: q.msaa, powerPreference: 'high-performance' });
    // sharp on high-density screens: ?cardpr=<n> overrides for measurement
    const dprFlag = Number(new URLSearchParams(location.search).get('cardpr')) || 0;
    renderer.setPixelRatio(dprFlag ? Math.min(window.devicePixelRatio || 1, dprFlag) : q.dpr);
    renderer.toneMapping = THREE.AgXToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    adopt(renderer, 'car');
    // ARS-122 W5 (?p3=-freeze: off): a piece that never moves keeps the matrix it was placed with (three.js rebuilt 2,500 of them per frame:
    // 1.5-7 ms on the vivo). Its world matrix still follows its parent (the car's groups are moved by setting their own matrix).
    const FREEZE = feature('freeze');
    let castersChanged = () => {};   // ARS-122 W1: new meshes joined the scene (set further down when the shadow map is drawn on demand)
    /** call when the piece joins its final parent: updateMatrix() also marks its world matrix for one recompute under that parent */
    const settle = <T extends THREE.Object3D>(o: T) => { if (FREEZE) { o.updateMatrix(); o.matrixAutoUpdate = false; } return o; };
    const fxaa = q.fxaa ? createFxaa(renderer) : null; void fxaa?.compile();   // ARS-121: FXAA instead of MSAA when the preset asks (lib/engine/fxaa.ts)
    const scene = new THREE.Scene();
    const bake = JSON.parse(await (await store.file('bake.json')).text());
    const loader = new THREE.TextureLoader();
    const image = async (name: string, srgb: boolean) => {
        const file = await store.file(name);
        // ARS-112: decode to an ImageBitmap off the main thread, already flipped and colour-converted the way three.js would upload an
        // <img> (sRGB: browser default; data: none), so the upload is a plain copy (ground.webp from an <img> was a 90 ms upload on a phone).
        if (typeof createImageBitmap === 'function') {
            try {
                const bmp = await createImageBitmap(file, { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: srgb ? 'default' : 'none' });
                const t = new THREE.Texture(bmp); t.flipY = false; t.needsUpdate = true;
                t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
                return t;
            } catch { /* older browser: the <img> path below */ }
        }
        const local = URL.createObjectURL(file);
        try {
            const t = await loader.loadAsync(local);
            await (t.image as HTMLImageElement).decode?.().catch(() => {});   // ARS-111: decode off the main thread now, not inside the first upload
            t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
            return t;
        } finally { URL.revokeObjectURL(local); }
    };
    const skyTex = await image('sky.webp', true);
    skyTex.mapping = THREE.EquirectangularReflectionMapping;
    scene.background = skyTex;
    scene.backgroundIntensity = bake.skyScale;
    const pmrem = new THREE.PMREMGenerator(renderer);
    const env = pmrem.fromEquirectangular(skyTex);
    scene.environment = env.texture;
    const PMREM_KT = feature('ktenv');
    pmrem.dispose();
    scene.environmentIntensity = 0.75;
    scene.fog = new THREE.Fog(0xbf9585, 480, 6200);
    const groundMap = await image('ground.webp', false);
    groundMap.anisotropy = renderer.capabilities.getMaxAnisotropy();
    const camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.08, 20000);
    const Z_UP = new THREE.Matrix4().makeRotationX(-Math.PI / 2); // Blender is Z-up
    const world = new THREE.Group();
    world.matrixAutoUpdate = false;
    world.matrix.copy(Z_UP);
    scene.add(world);
    // ARS-122 W5: frozen pieces (settle()) are not even visited by three.js: below `world` (whose own matrix never changes after the first frame) only children that
    // move, hold children, or were just placed are updated; a forced or first update still goes through everything as before.
    // The scene itself must stop recomposing its (identity) matrix: three.js then marks it changed and recomputes every world matrix below it in every frame.
    world.matrixWorldNeedsUpdate = true;
    // ARS-122 W1 (?p3=-shadowwalk: off): the street's pieces (none of them casts a shadow) sit in one group of their own, under `world` with
    // an identity matrix (the same world matrices, draw order and ids), which the sun's shadow pass skips: three.js otherwise visits all
    // ~2,400 of them to find the ~40 that cast (1.3 ms per shadow pass on the vivo)
    const statics = feature('shadowwalk') ? new THREE.Group() : world;
    if (statics !== world) { statics.matrixAutoUpdate = false; statics.name = 'street'; world.add(statics); }
    const walk = THREE.Object3D.prototype.updateMatrixWorld;
    const fast = (g: THREE.Object3D) => { g.updateMatrixWorld = function (this: THREE.Object3D, force?: boolean) {
        if (force || this.matrixWorldNeedsUpdate) return walk.call(this, force);
        const list = this.children;
        for (let i = 0, n = list.length; i < n; i++) { const c = list[i]; if (c.matrixAutoUpdate || c.matrixWorldNeedsUpdate || c.children.length) c.updateMatrixWorld(false); }
    }; };
    if (FREEZE) { scene.matrixAutoUpdate = false; fast(world); if (statics !== world) fast(statics); }
    // ARS-122 W5 (?p3=-cellcull: off): the street's pieces sit in 250 m cells, each with a sphere holding every piece's own bounding sphere;
    // before each draw of the scene a cell outside the camera's frustum is hidden whole, so three.js does not test its pieces one by one.
    // Exact: a piece whose cell lies outside a frustum plane lies outside it too, so three.js would have left it out. Every camera that
    // draws the scene (the film camera, each mirror face) culls with its own frustum; the warm-up camera is left alone.
    const CELLCULL = feature('cellcull') && statics !== world, CELL = 250;
    const cullCells = new Map<string, { g: THREE.Group; spheres: THREE.Sphere[]; s: THREE.Sphere }>();
    const pieceSphere = (o: THREE.Object3D) => {
        const m = o as THREE.Mesh & { boundingSphere?: THREE.Sphere | null; computeBoundingSphere?: () => void };
        if (m.frustumCulled === false || !(m.isMesh || (o as THREE.Points).isPoints)) return null;
        if (m.boundingSphere !== undefined) { if (m.boundingSphere === null) m.computeBoundingSphere!(); }
        else if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere();
        const local = m.boundingSphere ?? m.geometry.boundingSphere;
        if (!local) return null;
        if (o.matrixAutoUpdate) o.updateMatrix();
        return local.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(Z_UP, o.matrix));   // statics is world (Z_UP) with an identity matrix
    };
    /** a street piece joins its cell (or the street group itself when it cannot be bounded or is larger than a cell) */
    const addStatic = (o: THREE.Object3D) => {
        const sp = CELLCULL ? pieceSphere(o) : null;
        if (!sp || sp.radius > CELL) { statics.add(o); return; }
        const k = `${Math.floor(sp.center.x / CELL)},${Math.floor(sp.center.z / CELL)}`;
        let cell = cullCells.get(k);
        if (!cell) { const g = new THREE.Group(); g.matrixAutoUpdate = false; g.name = `cell ${k}`; statics.add(g); if (FREEZE) fast(g); cell = { g, spheres: [], s: new THREE.Sphere() }; cullCells.set(k, cell); }
        cell.g.add(o); cell.spheres.push(sp);
        const box = new THREE.Box3(); for (const q of cell.spheres) { box.expandByPoint(q.center.clone().addScalar(-q.radius)); box.expandByPoint(q.center.clone().addScalar(q.radius)); }
        box.getCenter(cell.s.center); cell.s.radius = Math.max(...cell.spheres.map(q => cell!.s.center.distanceTo(q.center) + q.radius)) * (1 + 1e-6);
    };
    const cullFrustum = new THREE.Frustum(), cullMatrix = new THREE.Matrix4();
    const cullCellsFor = (cam: THREE.Camera) => {
        if (!cullCells.size) return;
        cullFrustum.setFromProjectionMatrix(cullMatrix.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse), cam.coordinateSystem, (cam as THREE.PerspectiveCamera & { reversedDepth?: boolean }).reversedDepth);
        for (const c of cullCells.values()) c.g.visible = cullFrustum.intersectsSphere(c.s);
    };
    // ARS-122 W2 (?p3=-instmerge: off): the street's instanced pieces are cut into cells (250 m; the far city's boxes 900 m) so that what is
    // far or off screen is skipped, but then every cell of every geometry is a draw of its own (city overview: ~320 draws of ~12 materials).
    // Each cell's InstancedMesh stays in the scene as a stand-in that the camera does not draw (layer 0 off): the PVS, the distance limits,
    // the cell culling and the warm-up still set and use its visibility as before. Before each draw of the scene, the instances of the
    // stand-ins that three.js would have drawn (shown, and the same bounding-sphere frustum test) are copied into one InstancedMesh per
    // geometry and material: the same triangles, matrices and material, one draw. The copy is made again only when that set changes.
    const INSTMERGE = feature('instmerge');
    type Merge = { mesh: THREE.InstancedMesh; parts: THREE.InstancedMesh[]; spheres: THREE.Sphere[]; on: Uint8Array; fresh: boolean };
    const merges: Merge[] = [], IDENTITY = new THREE.Matrix4();
    const mergeInstanced = (list: THREE.Object3D[]) => {
        if (!INSTMERGE) return;
        const byKey = new Map<string, THREE.InstancedMesh[]>();
        for (const o of list) {
            const m = o as THREE.InstancedMesh, mat = m.material as THREE.Material;
            if (!m.isInstancedMesh || m.userData.group !== 'static' || m.userData.tog || m.castShadow || !m.frustumCulled || m.instanceColor
                || Array.isArray(m.material) || mat.transparent || Object.keys(m.geometry.morphAttributes).length || !m.matrix.equals(IDENTITY)) continue;
            const k = `${m.geometry.uuid}|${mat.id}|${m.receiveShadow ? 1 : 0}`;
            (byKey.get(k) ?? byKey.set(k, []).get(k)!).push(m);
        }
        for (const parts of byKey.values()) {
            if (parts.length < 2) continue;
            const spheres = parts.map(o => pieceSphere(o)!);
            if (spheres.some(sp => !sp)) continue;
            const mesh = new THREE.InstancedMesh(parts[0].geometry, parts[0].material, parts.reduce((n, o) => n + o.count, 0));
            mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
            mesh.count = 0; mesh.frustumCulled = false; mesh.castShadow = false; mesh.receiveShadow = parts[0].receiveShadow;
            mesh.userData.group = 'static'; mesh.name = `merged ${parts[0].userData.vid ?? ''}`;
            // for the draw order only (three sorts a material's draws by distance): around all its stand-ins, in the same local space
            const box = new THREE.Box3(); for (const o of parts) { const b = o.boundingSphere!; box.expandByPoint(b.center.clone().addScalar(-b.radius)); box.expandByPoint(b.center.clone().addScalar(b.radius)); }
            mesh.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
            parts.forEach(o => o.layers.disable(0));
            statics.add(settle(mesh));
            merges.push({ mesh, parts, spheres, on: new Uint8Array(parts.length), fresh: true });
        }
    };
    const mergeFrustum = new THREE.Frustum(), mergeMatrix = new THREE.Matrix4();
    const shownChain = (o: THREE.Object3D | null) => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
    /** before each draw of the scene: the instances of the stand-ins three.js would draw for `cam`, the film camera or a mirror face, each
     *  with its own frustum (the faces used to take every shown one: 24 % more triangles in the two captures, 81.5 M instead of 65.9 M) */
    const fillMerges = (cam: THREE.Camera) => {
        mergeFrustum.setFromProjectionMatrix(mergeMatrix.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse), cam.coordinateSystem, (cam as THREE.PerspectiveCamera & { reversedDepth?: boolean }).reversedDepth);
        for (const g of merges) {
            let changed = g.fresh; g.fresh = false;
            for (let i = 0; i < g.parts.length; i++) {
                const on = shownChain(g.parts[i]) && mergeFrustum.intersectsSphere(g.spheres[i]) ? 1 : 0;
                if (g.on[i] !== on) { g.on[i] = on; changed = true; }
            }
            if (!changed) continue;
            const dst = g.mesh.instanceMatrix.array as Float32Array; let n = 0;
            for (let i = 0; i < g.parts.length; i++) if (g.on[i]) { const o = g.parts[i]; dst.set((o.instanceMatrix.array as Float32Array).subarray(0, o.count * 16), n * 16); n += o.count; }
            g.mesh.count = n; g.mesh.visible = n > 0; g.mesh.instanceMatrix.clearUpdateRanges(); if (n) g.mesh.instanceMatrix.addUpdateRange(0, n * 16); g.mesh.instanceMatrix.needsUpdate = true;
        }
    };
    const textures: THREE.Texture[] = [];
    const texture = async (name: string) => {
        const t = await image(name, true);
        t.anisotropy = renderer.capabilities.getMaxAnisotropy();
        textures.push(t);
        return t;
    };
    const weave = await texture('tex/shemagh_weave.jpg');
    weave.wrapS = weave.wrapT = THREE.RepeatWrapping;
    const maps = new Map(await Promise.all(data.materials.filter((d: any) => d.tex).map(async (d: any) => [d.tex, await texture(d.tex)] as [string, THREE.Texture])));
    const NOISE = `
    float h31(vec3 p){ p = fract(p*0.3183099 + 0.1); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
    float vnoise(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.0-2.0*f);
      return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x), mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
                 mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x), mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z); }
    float jl(float c, float p, float w){ float d = abs(fract(c/p+0.5)-0.5)*p, f = fwidth(c)+1e-5;   // joint line every p metres
      return (1.0 - smoothstep(w*0.5, w*0.5+f, d)) * clamp(w/f*1.5, 0.0, 1.0); }
    float aa(vec3 p){ return clamp(1.5 - length(fwidth(p))*2.0, 0.0, 1.0); }   // fade detail smaller than a pixel`;
    // bump + tone noise; layers = [scale vec3, height in metres], tone = [scale, amount]
    // ARS-076: junction mouths cut out of the boulevard's paving strips and kerbs (three.js world x/z ranges); filled by openJunction() below
    const CUT = { value: Array.from({ length: 16 }, () => new THREE.Vector4()) }, CUTS = { value: 0 };
    const CUTOUT = 'for (int i = 0; i < 16; i++) { if (i >= uCuts) break; vec4 r = uCut[i]; if (vP.x > r.x && vP.x < r.y && vP.z > r.z && vP.z < r.w) discard; }';
    const detail = (m: any, { layers, tone, space = 'position', extra = '', cat = 'building', flat = false }: any) => {
        if (perf.off(`detail.${cat}`)) return;   // Phase 0 switch (diagnostics builds only)
        if (flat) m.userData.flatGround = true;   // bakeShadows: its slab edges take the ground's baked shadow too
        const bumps = layers.map(([sc, h]: any) => `{ vec3 q = vP*vec3(${sc.map((v: number) => v.toFixed(2)).join(',')}); H += (vnoise(q)-0.5)*${h.toFixed(5)}*aa(q); }`).join('\n');
        m.onBeforeCompile = (sh: any) => {
            sh.uniforms.weaveMap = { value: weave }; sh.uniforms.uCut = CUT; sh.uniforms.uCuts = CUTS;
            sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vP; varying vec3 vN;')
                .replace('#include <begin_vertex>', `#include <begin_vertex>
          vN = objectNormal;
          ${space === 'world' ? `vec4 wp = vec4(position,1.0);
          #ifdef USE_INSTANCING
            wp = instanceMatrix*wp;
          #endif
          vP = (modelMatrix*wp).xyz;
          vec3 on = objectNormal;
          #ifdef USE_INSTANCING
            on = mat3(instanceMatrix)*on;
          #endif
          vN = normalize(mat3(modelMatrix)*on);` : 'vP = position;'}`);
            sh.fragmentShader = sh.fragmentShader
                .replace('#include <common>', '#include <common>\nvarying vec3 vP; varying vec3 vN; uniform sampler2D weaveMap; uniform vec4 uCut[16]; uniform int uCuts;' + NOISE)
                .replace('#include <color_fragment>', `#include <color_fragment>
          ${tone ? `diffuseColor.rgb *= 1.0 + (vnoise(vP*${tone[0].toFixed(2)})*0.65 + vnoise(vP*${(tone[0] * 4).toFixed(2)})*0.35 - 0.5)*${tone[1].toFixed(3)};` : ''}
          ${extra}`)
                .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
          ${flat ? '{ normal = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz); nonPerturbedNormal = normal; }' : ''}`)
                .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          { float H = 0.0;
            ${bumps}
            vec3 sp = -vViewPosition, sx = dFdx(sp), sy = dFdy(sp);
            vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
            float det = dot(sx, r1);
            normal = normalize(abs(det)*normal - sign(det)*(dFdx(H)*r1 + dFdy(H)*r2)); }`);
        };
        m.customProgramCacheKey = () => bumps + space + extra + (tone || '') + (flat ? '|flat' : '');
    };
    // paving: slabs in the world plan with a tone per slab
    const pavers = (s: number, jw: number) => `{ vec2 g = vP.xz/${s.toFixed(2)};
    diffuseColor.rgb *= 0.84 + 0.32*h31(vec3(floor(g), 1.0));
    diffuseColor.rgb *= 1.0 - 0.55*max(jl(vP.x, ${s.toFixed(2)}, ${jw.toFixed(3)}), jl(vP.z, ${s.toFixed(2)}, ${jw.toFixed(3)})); }`;
    const GROUND: [RegExp, any][] = [
        [/cement pavers/i, { layers: [[[70, 70, 70], 0.002]], tone: [0.5, 0.4], extra: CUTOUT + pavers(0.6, 0.014) }],
        [/cement slabs/i, { layers: [[[60, 60, 60], 0.002]], tone: [0.5, 0.4], extra: pavers(1.5, 0.018) }],
        [/grass/i, { layers: [[[30, 30, 30], 0.02]], tone: [0.4, 0.8] }],
        [/road paint/i, { layers: [[[45, 45, 45], 0.002]], tone: [6.0, 0.5] }],
        [/kerb stone/i, { layers: [[[60, 60, 60], 0.002]], tone: [2.0, 0.3], extra: CUTOUT + 'diffuseColor.rgb *= 1.0 - 0.5*jl(vP.z, 1.0, 0.025);' }],
        [/asphalt|road|tarmac|lane/i, { layers: [[[38, 38, 38], 0.012], [[7, 7, 7], 0.006]], tone: [0.35, 0.35] }],
        [/limestone|paver|sett|stone|marble|kerb|curb|concrete|cement|plaster|pavement|sidewalk|plaza/i, { layers: [[[60, 60, 60], 0.003], [[9, 9, 9], 0.004]], tone: [1.3, 0.22] }],
    ];
    // joints = block width, course height, line width, darkening (walls use height, floors and ceilings the plan)
    const joints = (bw: number, ch: number, jw: number, dk: number) => `{ bool flatF = abs(normalize(vN).y) > 0.5;
    float u = flatF ? vP.x : vP.x + vP.z, v = flatF ? vP.z : vP.y;
    diffuseColor.rgb *= 1.0 - ${dk.toFixed(2)}*max(jl(u, ${bw.toFixed(2)}, ${jw.toFixed(3)}), jl(v, ${ch.toFixed(2)}, ${jw.toFixed(3)})); }`;
    const NAMED: Record<string, any> = {
        'FC | garage ceiling concrete': { layers: [[[25, 25, 25], 0.0015], [[3, 3, 3], 0.001]], tone: [0.9, 0.3], extra: joints(2.4, 1.2, 0.025, 0.4) },
        'FC | garage limestone wall': { layers: [[[60, 60, 60], 0.002]], tone: [1.8, 0.24], extra: joints(1.2, 0.6, 0.014, 0.45) },
        'FC | garage power floated floor': { layers: [[[90, 90, 90], 0.0006]], tone: [0.6, 0.45], extra: joints(5.9, 6.0, 0.02, 0.5) },
        'FC | garage precast column': { layers: [[[140, 140, 140], 0.0015]], tone: [2.5, 0.2], extra: joints(40.0, 1.5, 0.012, 0.3) },
    };
    const materials: any[] = data.materials.map((d: any) => {
        const physical = d.kind === 'skin' || d.name.startsWith('Shemagh') || d.name.includes('Ivory cotton');
        const m: any = new (physical ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial)({ roughness: d.r, metalness: d.m, side: THREE.DoubleSide });
        m.name = d.name;
        m.color.setRGB(d.c[0], d.c[1], d.c[2]);
        // the Blender garage colours are cooled to offset its warm sky; the page lights are neutral already
        const NEUTRAL: Record<string, [number, number, number]> = { 'FC | garage ceiling concrete': [0.24, 0.23, 0.21], 'FC | garage limestone wall': [0.46, 0.40, 0.31], 'FC | garage precast column': [0.46, 0.42, 0.35] };
        if (NEUTRAL[d.name])
            m.color.setRGB(...NEUTRAL[d.name]);
        if (/asphalt/i.test(d.name)) {
            m.color.multiplyScalar(0.45);
            m.roughness = Math.max(m.roughness, 0.9);
        }
        if (d.e.some((v: number) => v > 0))
            m.emissive.setRGB(d.e[0], d.e[1], d.e[2]);
        if (/^live barrier /.test(d.name)) {   // owner, 2026-12-21: painted metal (roundBar): the sky in it, a tight highlight
            m.metalness = 0.6;
            m.roughness = 0.28;
        }
        const map = d.tex && maps.get(d.tex);
        if (d.name.startsWith('KT |')) { // Kingdom Centre: silver reflective curtain wall and satin silver edges
            // ARS-122 W7: the prefiltered sky the scene already has (the same PMREMGenerator conversion of the same sky.webp that three made
            // again, lazily, for an equirectangular envMap: inside the first compile, where the vivo then waited 0.84 s for every queued link)
            m.envMap = PMREM_KT ? env.texture : skyTex;
            m.envMapIntensity = bake.skyScale;
            if (d.name.includes('reflective glass')) {
                m.color.setRGB(0.66, 0.67, 0.68);
                m.metalness = 1.0;
                m.roughness = 0.07;
                // silver mirror glass: floor joints, pane-to-pane variation, gold on the faces turned to the low sun
                detail(m, { layers: [], space: 'world', cat: 'building', extra: 'diffuseColor.rgb *= 1.0 - max(0.36*jl(vP.y, 4.0, 0.22), 0.2*jl(vP.x, 1.6, 0.06)); diffuseColor.rgb *= 0.9 + 0.2*h31(floor(vec3(vP.x/1.6, vP.y/4.0, vP.z/1.6))); diffuseColor.rgb *= mix(vec3(1.0), vec3(1.45, 1.02, 0.55), smoothstep(-0.35, 0.85, dot(normalize(vN), vec3(-0.838, 0.0, -0.545))));' });
            }
        }
        else if (NAMED[d.name]) {
            detail(m, { ...NAMED[d.name], space: 'world', cat: 'building' });
        }
        else if (d.kind === 'screen') {
            m.color.setRGB(0.004, 0.005, 0.006);
            m.emissive.setRGB(1, 1, 1);
            m.emissiveMap = map;
            m.roughness = 0.25;
            m.toneMapped = false;
        }
        else if (d.kind === 'skin') {
            m.map = map;
            m.color.setRGB(0.86, 0.83, 0.81);
            m.roughness = 0.55;
            m.specularIntensity = 0.5;
            m.sheen = 0.25;
            m.sheenRoughness = 0.6;
            m.sheenColor.setRGB(0.5, 0.12, 0.06);
            detail(m, { layers: [[[420, 420, 420], 0.0005]], tone: [60, 0.1], cat: 'cloth' });
        }
        else if (map) {
            m.map = map;
            m.color.setRGB(1, 1, 1);
            if (d.kind === 'alpha')
                m.alphaTest = 0.4;
        }
        else if (d.name.startsWith('Shemagh')) {
            m.color.setRGB(1, 1, 1);
            m.roughness = 0.88;
            m.sheen = 0.25;
            m.sheenRoughness = 0.5;
            m.sheenColor.setRGB(0.5, 0.45, 0.42);
            detail(m, { layers: [[[9, 9, 4], 0.006], [[500, 500, 500], 0.0006]], cat: 'cloth', extra: `
        { vec3 w = pow(abs(normalize(vN)), vec3(4.0)); w /= w.x+w.y+w.z; vec3 p = vP*22.0;
          diffuseColor.rgb *= texture2D(weaveMap,p.yz).rgb*w.x + texture2D(weaveMap,p.xz).rgb*w.y + texture2D(weaveMap,p.xy).rgb*w.z; }` });
        }
        else if (d.name.includes('Ivory cotton')) {
            m.color.setRGB(0.76, 0.73, 0.66);
            m.roughness = 0.85;
            m.sheen = 0.35;
            m.sheenRoughness = 0.4;
            m.sheenColor.setRGB(0.8, 0.77, 0.7);
            detail(m, { layers: [[[9, 9, 4], 0.014], [[28, 28, 12], 0.0012], [[650, 650, 650], 0.0006]], tone: [5, 0.14], cat: 'cloth' });
        }
        else if (!d.e.some((v: number) => v > 0) && d.a >= 0.99) {
            const g = GROUND.find(([re]) => re.test(d.name));
            // ARS-201: with a library material (the materials switch) the real map replaces the procedural bump (on the roads it read as
            // water ripples in low sun); the tone and the slab joints stay
            if (g)
                // owner, 2026-12-21 ("unify this separate line"): where Scene 09's side street meets the cross street there is a 5 cm groove (the
                // cross street's bevelled edge). Its walls, the two slabs' edges, are vertical, so they took no baked ground shadow and showed as a
                // warm line in the shaded street. The city's roads are level: every asphalt face is lit, and shadowed, as level road
                detail(m, { ...g[1], ...(feature('materials') && hasCarLook(d.name) ? { layers: [] } : {}), space: 'world', cat: 'road', flat: /asphalt/i.test(d.name) });
        }
        if (d.a < 0.99) {
            m.transparent = true;
            m.opacity = Math.max(d.a, 0.14);
            m.depthWrite = false;
        }
        if (d.name === 'Our car | tinted glass') m.side = THREE.FrontSide;   // ARS-109: seen from outside only; the cockpit camera looks out through it
        return m;
    });
    // the overview labels and arcs are overlay graphics: flat colour, no lighting or haze
    data.materials.forEach((d: any, i: number) => {
        const flat = d.name === 'ARSANN label chip' ? [0.012, 0.01, 0.008] : d.name === 'ARSANN gold line' ? [0.95, 0.55, 0.1] : /^ARSANN gold/.test(d.name) ? [1, 0.4, 0.012] : null;
        if (!flat)
            return;
        materials[i].dispose();
        materials[i] = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, toneMapped: false, fog: false });
        materials[i].color.setRGB(flat[0], flat[1], flat[2]);
        materials[i].name = d.name;
    });
    // Long golden-hour shadows were computed once in Blender; the page only looks them up by position.
    const [bx0, bx1, by0, by1] = bake.area;
    // Owner, 2026-12-21 ("unify this separate line and check this wide paint mark"): the bake (7 Dec) predates the later scenes' exports
    // (13 Dec). Scene 09 laid a side street, level with the cross street (0.125 m), where the bake still had the desert 0.225 m lower, so the
    // cross street's edge left a 0.9 m baked shadow (the sun is 14 degrees up) beside its stop line: a dark band and a line across the
    // junction. On the ground of a later scene's pieces a shadow is kept only if the bake is dark 1.2 m towards the sun too: the shadow of
    // anything lower than about 0.3 m goes, buildings' and trees' long shadows stay. Scene 04's own ground is unchanged.
    const sunB = new THREE.Vector2(data.sun.dir[0], data.sun.dir[1]).normalize();   // Blender x, y (the bake's plan) towards the sun
    const SHORT = 1.2;   // m
    const bakeShadows = (m: any, ground: boolean, later = false) => {
        if (m.isMeshBasicMaterial || m.transparent || m.userData.baked) return;
        m.userData.baked = true;
        const before = m.onBeforeCompile, key = m.customProgramCacheKey();
        m.onBeforeCompile = (sh: any, r: any) => {
            before.call(m, sh, r);
            sh.uniforms.bakeMap = { value: groundMap };
            sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vBk; varying float vUp;')
                .replace('#include <begin_vertex>', `#include <begin_vertex>
              { vec4 w = vec4(position, 1.0); vec3 n = objectNormal;
              #ifdef USE_INSTANCING
                w = instanceMatrix * w; n = mat3(instanceMatrix) * n;
              #endif
                vBk = (modelMatrix * w).xyz; vUp = normalize(mat3(modelMatrix) * n).y; }`);
            sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vBk; varying float vUp; uniform sampler2D bakeMap;')
                .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
              { vec2 uv = vec2((vBk.x - (${bx0.toFixed(1)})) / ${(bx1 - bx0).toFixed(1)}, (-vBk.z - (${by0.toFixed(1)})) / ${(by1 - by0).toFixed(1)});
                vec2 e = smoothstep(vec2(0.0), vec2(0.04), uv) * smoothstep(vec2(0.0), vec2(0.04), 1.0 - uv);
                float k = e.x * e.y * (1.0 - smoothstep(${ground ? '0.8, 1.6' : '3.0, 12.0'}, vBk.y))${ground && !m.userData.flatGround ? ' * smoothstep(0.35, 0.75, abs(vUp))' : ''};
                vec2 b = texture2D(bakeMap, uv).rg;${ground && later ? `
                b = max(b, texture2D(bakeMap, uv + vec2(${(sunB.x * SHORT / (bx1 - bx0)).toFixed(6)}, ${(sunB.y * SHORT / (by1 - by0)).toFixed(6)})).rg);` : ''}
                float sunK = mix(1.0, b.r, k${ground ? '' : ' * 0.85'}), skyK = ${ground ? 'mix(1.0, 0.35 + 0.65 * b.g, k)' : '1.0'};
                reflectedLight.directDiffuse *= sunK; reflectedLight.directSpecular *= sunK;
                reflectedLight.indirectDiffuse *= skyK; reflectedLight.indirectSpecular *= skyK; }`);
        };
        m.customProgramCacheKey = () => key + (ground ? '|bakeG' : '|bakeM') + (ground && later ? 'L' : '');
    };
    if (feature('materials')) void libraryManifest();
    // §50.6 (?p12=-townstream: off): the stand-in town by area needs the visibility table before the stages build (with the table off, as the
    // film recorder runs, or without one, the town is built whole, as before)
    const townTable = feature('townstream') && feature('pvs') ? fetchTable(asset('/data/pvs-car.json')) : Promise.resolve(null);   // ARS-199: asked early, so it is in before the materials are attached below
    // §50: the stand-in houses that kit buildings replace are folded away while the stages are decoded (unpackCore.ts)
    const kitHouses = feature('townkit') ? await fetchPlacements(asset('/models/town-kit/placements.json')) : null;
    if (kitHouses?.houses.length)
        data.hide = { inst: data.instances.flatMap((it: any, i: number) => isHousePiece(data.materials[data.geoms[it.g].mat].name) ? [i] : []), keys: kitKeys(kitHouses) };
    const first = await decodeStageAsync(data, 1, await pack('s1.bin.gz'), feature('workerbuild'));
    gfx.setPhase('car:build');
    const tFetched = performance.now();
    const geometries: THREE.BufferGeometry[] = [];
    let slice = performance.now();
    let doing = '';
    // ARS-120 (item 4 sizing): main-thread time of the geometry build by kind of step (geoms, place, merge, measure), excluding the yields
    const buildCpu: Record<string, number> = {}; let mark = slice, bakeDigest = 2166136261;
    const rest = async () => {
        const now = performance.now(), kind = doing.split(' ')[0] || 'other'; buildCpu[kind] = (buildCpu[kind] ?? 0) + now - mark; mark = now;
        slow(doing, slice);
        if (now - slice > 6) {
            await breathe();
            signal.throwIfAborted();
            slice = mark = performance.now();
        }
    };
    // free the copy in main memory once the graphics card has it: matters on phones
    const release = function (this: any) { this.array = null; };
    const keep = (geo: THREE.BufferGeometry) => {
        geo.computeBoundingSphere();
        geometries.push(geo);
        return geo;
    };
    const finish = (geo: THREE.BufferGeometry) => { for (const a of [...Object.values(geo.attributes), geo.index]) (a as THREE.BufferAttribute | null)?.onUpload(release); };
    const groups: Record<string, THREE.Group> = { static: statics, car: new THREE.Group(), bar: new THREE.Group() };
    for (const key of ['car', 'bar']) {
        groups[key].matrixAutoUpdate = false;
        world.add(groups[key]);
    }
    const plates = addPlates(groups.car, renderer);   // owner, 2026-12-21: Saudi plates front and back (plate.ts)
    // our car's four wheels (roll + steering), placed relative to the car in every frame (frames[i].w)
    const WHEELS = (data.frames[0].w ?? []).length;
    for (let k = 0; k < WHEELS; k++) {
        const w = new THREE.Group(); w.matrixAutoUpdate = false; groups[`w${k}`] = w; groups.car.add(w);
    }
    // ARS-106 moving traffic: the exporter sends one sedan (near and far copies, in the car's own space) and where each car starts;
    // the template groups stay hidden, and each car is an instance driven along its lane by the ambient clock (see drive()).
    const TRAFFIC: { cars: [number, number, number, number, number][]; span: [number, number]; speed: [number, number]; near: number; paints: number[][] } | undefined = data.traffic;
    if (TRAFFIC)
        for (const key of ['traffic', 'trafficFar']) { const g = new THREE.Group(); g.visible = false; groups[key] = g; world.add(g); }
    const toggled: [THREE.Object3D, number[]][] = [];
    /** Overview labels: the text is drawn by the page (sharp, in the site's font); the 3D text and its dark chip are not drawn. */
    const markers = new Map<string, { mesh: THREE.InstancedMesh; vis: number[] }>();
    // Gold arcs and marker pins are redrawn as thin light trails (lightTrails.ts); the exported tubes only give their ends and height.
    const arcs = new Map<string, { box: THREE.Box3; vis: number[] }>();
    let trails: ReturnType<typeof createTrails> | null = null;
    const casts = (mat: any) => !mat.transparent && !mat.emissive?.getHex() && !/grass blade|T leaf|road paint|T window|^ARSANN/.test(mat.name);
    let pending: [THREE.Mesh, string][] = [];
    // ARS-075/076 (owner, 2026-12-05): the boulevard's 9 m paving strips (both sides) ran across the mouths of the side streets
    // ("this part must be road, not pavement"). Website-only fix, the Blender file is untouched: as the city loads, measure the strips and
    // every side street that meets them (Blender coordinates: x east, y north, z up) and lay that street's own asphalt across the strip.
    const STEP = 0.25, Y0 = -345, NY = 2921, PROBE = 38, KERB = 0.8;   // KERB: the kerb stones either side of a strip lie within 0.8 m of it   // sample lines run along the strips' length, 7 m outside each strip
    const sides = [1, -1] as const;
    const J = {
        edge: new Map<number, number[][]>(),                                    // side → measured [inner, outer] strip edges (|x|)
        stripTop: -Infinity,
        street: new Map<number, { top: Float32Array; mat: Int16Array }>(sides.map(sd => [sd, { top: new Float32Array(NY).fill(-Infinity), mat: new Int16Array(NY).fill(-1) }])),
        made: new Set<string>(),
    };
    /** Sample points (x, y) inside the geometry's triangles seen from above: index → surface height there. */
    /** Sample points (x, y) inside the geometry's triangles seen from above: index → surface height there.
     *  ARS-112: the points sit in a 1 m grid, so a triangle only tests the points under it, and the scan yields between chunks
     *  (it tested every point against every triangle: 31 ms + 72 ms in one go on a phone). */
    const cover = async (geo: THREE.BufferGeometry, pts: [number, number][], each: (k: number, z: number) => void) => {
        const pos = geo.getAttribute('position'), idx = geo.getIndex(); if (!pos?.array) return;
        geo.computeBoundingBox(); const b = geo.boundingBox!;
        const grid = new Map<number, number[]>(), cell = (cx: number, cy: number) => (cx + 8192) * 16384 + (cy + 8192);
        let live = 0;
        pts.forEach(([x, y], k) => { if (x < b.min.x || x > b.max.x || y < b.min.y || y > b.max.y) return; live++;
            const c = cell(Math.floor(x), Math.floor(y)); (grid.get(c) ?? grid.set(c, []).get(c)!).push(k); });
        if (!live) return;
        const n = idx ? idx.count : pos.count, v = (k: number) => idx ? idx.getX(k) : k;
        for (let t = 0; t < n; t += 3) {
            if (t % 6144 === 0) await rest();
            const a = v(t), c = v(t + 1), d = v(t + 2), ax = pos.getX(a), ay = pos.getY(a), bx = pos.getX(c), by = pos.getY(c), cx = pos.getX(d), cy = pos.getY(d);
            const den = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy); if (Math.abs(den) < 1e-9) continue;
            const x0 = Math.min(ax, bx, cx), x1 = Math.max(ax, bx, cx), y0 = Math.min(ay, by, cy), y1 = Math.max(ay, by, cy);
            for (let gx = Math.floor(x0); gx <= Math.floor(x1); gx++) for (let gy = Math.floor(y0); gy <= Math.floor(y1); gy++) {
                const list = grid.get(cell(gx, gy)); if (!list) continue;
                for (const k of list) {
                    const [x, y] = pts[k];
                    if (x < x0 || x > x1 || y < y0 || y > y1) continue;
                    const l1 = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / den, l2 = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / den;
                    if (l1 >= -1e-6 && l2 >= -1e-6 && l1 + l2 <= 1 + 1e-6) each(k, l1 * pos.getZ(a) + l2 * pos.getZ(c) + (1 - l1 - l2) * pos.getZ(d));
                }
            }
        }
    };
    const ACROSS = sides.flatMap(sd => [-150, -75, 0, 75, 150].flatMap(y => Array.from({ length: 121 }, (_, i) => [sd * (12 + i * STEP), y] as [number, number])));
    const ALONG = new Map(sides.map(sd => [sd, Array.from({ length: NY }, (_, i) => [sd * PROBE, Y0 + i * STEP] as [number, number])]));
    const measure = async (geo: THREE.BufferGeometry, m: number) => {
        const name = materials[m].name;
        if (/RZ cement pavers/.test(name)) {
            const hits = new Map<string, number[]>();
            await cover(geo, ACROSS, (k, z) => { const [x, y] = ACROSS[k]; const key = `${Math.sign(x)}|${y}`; (hits.get(key) ?? hits.set(key, []).get(key)!).push(Math.abs(x)); J.stripTop = Math.max(J.stripTop, z); });
            for (const [key, xs] of hits) { const sd = +key.split('|')[0]; (J.edge.get(sd) ?? J.edge.set(sd, []).get(sd)!).push([Math.min(...xs) - STEP / 2, Math.max(...xs) + STEP / 2]); }
        }
        else if (/RZ asphalt cross street/.test(name)) {
            for (const sd of sides) { const st = J.street.get(sd)!; await cover(geo, ALONG.get(sd)!, (k, z) => { if (z > st.top[k]) { st.top[k] = z; st.mat[k] = m; } }); }
        }
    };
    const openJunction = () => {
        for (const sd of sides) {
            const edges = (J.edge.get(sd) ?? []).filter(([a, b]) => b - a > 4 && b - a < 14).sort((p, q) => p[0] - q[0]); if (!edges.length || !isFinite(J.stripTop)) continue;
            const [inner, outer] = edges[edges.length >> 1], st = J.street.get(sd)!;
            for (let k = 0; k < NY;) {                                          // each run of street samples is one side street's mouth
                if (st.mat[k] < 0) { k++; continue; }
                const k0 = k; let top = -Infinity; while (k < NY && st.mat[k] >= 0) top = Math.max(top, st.top[k++]);
                const y0 = Y0 + k0 * STEP - STEP / 2, y1 = Y0 + (k - 1) * STEP + STEP / 2, key = `${sd}|${Math.round(y0)}`;
                if (J.made.has(key) || k >= NY || k0 === 0) continue;                 // a run touching the ends may be cut off: leave it
                J.made.add(key); if (!(y1 - y0 > 6 && y1 - y0 < 30)) continue;      // not a side street's width (a lot, a frontage road): leave it
                if (CUTS.value >= 16) continue;
                const a = inner - KERB, b = outer + KERB, mesh = new THREE.Mesh(keep(new THREE.PlaneGeometry(b - a, y1 - y0)), materials[st.mat[k0]]);
                mesh.position.set(sd * (a + b) / 2, (y0 + y1) / 2, top + 0.004);   // level with the side street; the strip and kerbs are cut away here
                CUT.value[CUTS.value++].set(sd > 0 ? a : -b, sd > 0 ? b : -a, -y1, -y0);   // three.js world: x = Blender x, z = -Blender y
                mesh.receiveShadow = true; mesh.name = 'junction road (ARS-075)'; mesh.userData.vid = `j${key}`; mesh.userData.group = 'static'; pending.push([mesh, 'static']);
                if (process.env.NODE_ENV !== 'production') console.info('[scene04] junction opened', { side: sd, x: [inner, outer], y: [+y0.toFixed(2), +y1.toFixed(2)] });
            }
        }
    };
    const toMeasure: [THREE.BufferGeometry, number][] = [];
    const add = (geo: THREE.BufferGeometry, m: number, group: string, n: number) => {
        if (!n) toMeasure.push([geo, m]);   // ARS-112: scanned at the end of build(), a little per task
        const mesh = n ? new THREE.InstancedMesh(geo, materials[m], n) : new THREE.Mesh(geo, materials[m]);
        mesh.castShadow = group !== 'static' && casts(materials[m]);
        mesh.receiveShadow = true;
        mesh.userData.group = group;   // ARS-120: with userData.vid, a stable id for the visibility audit
        pending.push([mesh, group]);
        return mesh;
    };
    // Small, rarely repeated pieces are baked together per material, which turns thousands of draw calls into a few hundred.
    // [material, furthest distance it is drawn at from a low camera, from a high camera]
    const ghosts = new Set<string>();   // ids kept for fully folded batches (below, after each stage's merge)
    const LIMITS: [RegExp, [number, number]][] = [[/grass blade/i, [45, 45]], [/T leaf b/, [140, 300]], [/T leaf/, [260, 450]], [/T window/, [450, 700]],
        [/T roof|T water tank/, [180, 600]], [/T wall/, [1200, 1200]], [/Cycad|leaflet/i, [220, 420]], [/aluminium|black finished iron|chrome|g100m6|alcantara/i, [150, 150]]];
    const limitFor = (name: string) => LIMITS.find(([re]) => re.test(name))?.[1] ?? null;
    const cells: { mesh: THREE.Object3D; centre: THREE.Vector3; radius: number; max: [number, number] }[] = [];   // { mesh, centre, radius, max }
    const register = (mesh: any, max: [number, number] | null) => {
        if (!max) return;
        const s = mesh.isInstancedMesh || mesh.isBatchedMesh ? mesh.boundingSphere : (mesh.geometry.computeBoundingSphere(), mesh.geometry.boundingSphere);
        cells.push({ mesh, centre: s.center.clone().applyMatrix4(Z_UP), radius: s.radius, max });
    };
    /** Split a list into square cells so that whatever is off screen or far away is skipped. */
    const byCell = (list: ArrayLike<unknown>, size: number, xy: (item: any, i: number) => number[]) => {
        const out = new Map<string, number[]>();
        Array.from(list).forEach((item, i) => { const [x, y] = xy(item, i); const k = cellKey(x, y, size); if (!out.has(k)) out.set(k, []); out.get(k)!.push(i); });
        return [...out.values()];
    };
    // which materials belong to the street and which to the moving car
    const moving = new Set<number>(), still = new Set<number>();
    for (const it of data.instances) (it.group === 'static' ? still : moving).add(data.geoms[it.g].mat);
    const detailed = new Set(materials.filter(m => m.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile));
    still.forEach(i => { if (!moving.has(i)) bakeShadows(materials[i], true, i >= baseMaterials); });
    moving.forEach(i => { if (!still.has(i)) bakeShadows(materials[i], false); });
    /** ARS-076: discard a (shadow-baked) material's fragments below 12 m inside the opened junction mouths. */
    const cutOut = (m: any) => {
        if (!m.userData.baked || m.userData.cut) return; m.userData.cut = true;
        const before = m.onBeforeCompile, k0 = m.customProgramCacheKey();
        m.onBeforeCompile = (sh: any, r: any) => { before.call(m, sh, r); sh.uniforms.uCut = CUT; sh.uniforms.uCuts = CUTS;
            sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec4 uCut[16]; uniform int uCuts;')
                .replace('#include <lights_fragment_end>', `if (vBk.y < 12.0) { vec3 vP = vBk; ${CUTOUT} }\n#include <lights_fragment_end>`); };
        m.customProgramCacheKey = () => k0 + '|cut';
    };
    materials.forEach((m: any) => { if (/^T lamp/.test(m.name)) cutOut(m); });   // street lamp heads (their poles are in the static palette)
    // ARS-199 (on by default since ARS-205; ?p12=-materials: off): the materials library (lib/materials) on the materials CAR_LOOK names, after their own
    // patches and before the first compile; the maps load in the background and blend in when they are all in
    const library: LibraryHandle[] = feature('materials') ? await carLibraryLook(renderer, materials) : [];
    // a world dropped while it loads ends by throwing (signal.throwIfAborted), so dispose() below never runs for it: release here too
    // (ARS-200; seen as every library material attached twice after React's dev double mount). detach() is safe to call twice.
    const dropLibrary = () => library.forEach(h => h.detach());
    if (signal.aborted) dropLibrary(); else signal.addEventListener('abort', dropLibrary, { once: true });
    const palette = new Map<string, number>();
    // ARS-122 W3a (?p3=-onepalette: off): one palette material per group; each part brings its roughness and metalness on its vertices
    // ('rm', flat: an index into a table holding exactly the value its own material had as a uniform), so ~20 palette materials and their
    // batches fold into a few. The distance-limited street materials (walls, roofs, tanks, dark windows, leaves...) join a second static
    // palette: their batches stay apart per distance class (and cell) and are still culled by distance (register()).
    const ONE_PALETTE = feature('onepalette') && (!desktopUltra() || featureAsked('onepalette'));   // phone presets only (features.ts)
    const RM_SIZE = 32, RM = { value: Array.from({ length: RM_SIZE }, () => new THREE.Vector2()) }, rmSlots = new Map<string, number>();
    /** the table slot of this roughness and metalness (null when the table is full: the material keeps its own) */
    const rmSlot = (r: number, m: number) => {
        const k = `${r}|${m}`;
        if (!rmSlots.has(k)) { if (rmSlots.size === RM_SIZE) return null; RM.value[rmSlots.size].set(r, m); rmSlots.set(k, rmSlots.size); }
        return rmSlots.get(k)!;
    };
    const perVertexRM = (m: any) => {
        const before = m.onBeforeCompile, k0 = m.customProgramCacheKey();
        m.onBeforeCompile = (sh: any, r: any) => { before.call(m, sh, r); sh.uniforms.uRM = RM;
            sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nattribute float rm; uniform vec2 uRM[${RM_SIZE}]; flat varying vec2 vRM;`)
                .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRM = uRM[int(rm)];');
            sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nflat varying vec2 vRM;')
                .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vRM.x;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vRM.y;'); };
        m.customProgramCacheKey = () => k0 + '|rm';
    };
    // ARS-200: a material with a library material attached keeps its own batches (merged into a palette it would lose the library look)
    const libraryLook = new Set<THREE.Material>(library.map(h => h.material));
    const plainLook = (m: any) => m.type === 'MeshStandardMaterial' && !m.map && !m.transparent && !m.envMap && !m.emissive.getHex()
        && !detailed.has(m) && !libraryLook.has(m) && !/^ARSANN|^mirror|^Sedan paint \| instanced|road paint/.test(m.name);
    const plain = (m: any) => plainLook(m) && !/^T window|grass|T leaf|T roof|T water|T wall/.test(m.name) && !limitFor(m.name);
    /** W3a: a distance-limited static-only piece of plain look joins the 'static|lim' palette (same baked ground shading, no junction cut-out) */
    const limitClass = (i: number) => {
        const m = materials[i], li = LIMITS.findIndex(([re]) => re.test(m.name));
        return ONE_PALETTE && li >= 0 && still.has(i) && !moving.has(i) && plainLook(m) ? li : -1;
    };
    const shared = (m: any, group: string) => {
        const rough = Math.round(m.roughness * 4) / 4, metal = Math.round(m.metalness * 2) / 2, key = ONE_PALETTE ? group : `${group}|${rough}|${metal}`;
        if (!palette.has(key)) {
            const p = new THREE.MeshStandardMaterial({ roughness: rough, metalness: metal, vertexColors: true, side: THREE.DoubleSide });
            p.name = 'palette'; bakeShadows(p, group.startsWith('static'));
            if (group === 'static') cutOut(p);   // ARS-076: street furniture that stood on the paving strip goes with it inside an opened junction
            if (ONE_PALETTE) perVertexRM(p);
            palette.set(key, materials.push(p) - 1);
        }
        return palette.get(key)!;
    };
    const place = new THREE.Matrix4();
    /** ARS-112: mergeGeometries() in pieces. Same result for these parts (indexed, same plain attributes), but it copies one part at a time
     *  and yields between them (a palette batch of 178 parts was 38 ms in one go on a phone). Anything else falls back to mergeGeometries. */
    const mergeSliced = async (parts: THREE.BufferGeometry[]) => {
        const names = Object.keys(parts[0].attributes);
        const plainAttr = (a: unknown): a is THREE.BufferAttribute => a instanceof THREE.BufferAttribute && !(a instanceof THREE.InterleavedBufferAttribute);
        if (parts.some(p => !p.index || p.groups.length || Object.keys(p.morphAttributes).length || Object.keys(p.attributes).length !== names.length || names.some(n => !plainAttr(p.attributes[n]))))
            return mergeGeometries(parts, false);
        let nv = 0, ni = 0;
        for (const p of parts) { nv += p.attributes.position.count; ni += p.index!.count; }
        const out = new THREE.BufferGeometry();
        for (const n of names) {
            const first = parts[0].attributes[n] as THREE.BufferAttribute, Ctor = first.array.constructor as new (len: number) => THREE.TypedArray;
            const arr = new Ctor(nv * first.itemSize); let o = 0;
            for (const p of parts) { const src = (p.attributes[n] as THREE.BufferAttribute).array; arr.set(src, o); o += src.length; await rest(); }
            out.setAttribute(n, new THREE.BufferAttribute(arr, first.itemSize, first.normalized));
        }
        const idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni); let o = 0, base = 0;
        for (const p of parts) {
            const src = p.index!.array;
            for (let i = 0; i < src.length; i++) { idx[o + i] = src[i] + base; if ((i & 0xffff) === 0xffff) await rest(); }
            o += src.length; base += p.attributes.position.count; await rest();
        }
        out.setIndex(new THREE.BufferAttribute(idx, 1));
        return out;
    };
    /** Turn one decoded stage into meshes. */
    const build = async ({ geoms, rows: placements }: Decoded, stage = 0) => {
        slice = mark = performance.now(); doing = 'geoms';
        const made = new Map<number, THREE.BufferGeometry>(), batches = new Map<string, { m: number; group: string; parts: THREE.BufferGeometry[]; merged?: THREE.BufferGeometry }>(), baked = new Set<number>(), kept = new Set<number>();
        for (const [id, d0] of geoms) {
            const d = materials[data.geoms[id].mat]?.name === 'Our car | tinted glass' ? closeWindscreen(d0) : d0;
            const geo = new THREE.BufferGeometry();
            geo.setAttribute('position', new THREE.BufferAttribute(d.position, 3));
            geo.setAttribute('normal', new THREE.BufferAttribute(d.normal, 3, true));
            if (d.uv) geo.setAttribute('uv', new THREE.BufferAttribute(d.uv, 2));
            geo.setIndex(new THREE.BufferAttribute(d.index, 1));
            made.set(id, keep(geo));
            await rest();   // ARS-111: the bounding spheres of a whole stage were one 0.2 s task on a phone
        }
        const jobs: BakeJob[] = [], bars = new Map<string, THREE.BufferGeometry[]>();
        for (const [index, rows] of placements) {
            const it = data.instances[index], g = data.geoms[it.g], source = made.get(it.g)!;
            doing = `place ${materials[g.mat].name} n${it.n} ni${g.ni}`;
            const at = (k: number) => { const r = rows.subarray(k * 12, k * 12 + 12); return place.set(r[0], r[1], r[2], r[3], r[4], r[5], r[6], r[7], r[8], r[9], r[10], r[11], 0, 0, 0, 1); };
            // the barrier arms: round tubes (roundBar), merged here per group and colour rather than in the bake
            if (!it.tog && /^live barrier /.test(materials[g.mat].name)) {
                baked.add(it.g);
                const key = `${it.group}|${g.mat}`, list = bars.get(key) ?? bars.set(key, []).get(key)!;
                for (let k = 0; k < rows.length / 12; k++) list.push(roundBar(source).applyMatrix4(at(k)));
                await rest();
                continue;
            }
            // Small, rarely repeated pieces are merged together per material, which turns thousands of draw calls into a few hundred.
            if (!it.tog && !materials[g.mat].transparent && (it.n === 1 || it.n * g.ni < 30000)) {
                baked.add(it.g);
                const src = materials[g.mat], li = it.group === 'static' ? limitClass(g.mat) : -1;
                // W3a: the palette's table slot (exact values for a distance-limited piece, the palette's steps for the rest)
                const rm = !ONE_PALETTE ? null : li >= 0 ? rmSlot(src.roughness, src.metalness) : plain(src) ? rmSlot(Math.round(src.roughness * 4) / 4, Math.round(src.metalness * 2) / 2) : null;
                const tint = (plain(src) || li >= 0) && (rm !== null || !ONE_PALETTE) ? src.color : null;
                const use = tint ? shared(src, li >= 0 ? 'static|lim' : it.group) : g.mat;
                const key0 = `${it.group}|${use}|${!tint && g.t ? 1 : 0}${tint && li >= 0 ? `|L${li}` : ''}`;
                // ARS-120 item 4: collected here in visiting order, merged below (in the decode worker, or here as before)
                jobs.push({ index, g: it.g, key0, cell: it.group === 'static', m: use, group: it.group, clear: it.group === 'static' && clears.length ? clears.flatMap(c => [c.p[0], c.p[1], c.h[0], c.h[1]]) : null,
                    tint: tint ? [tint.r, tint.g, tint.b].map(v => Math.round(Math.min(1, v) * 65535)) as [number, number, number] : null,
                    rm: tint ? rm : null });
            }
            else {
                kept.add(it.g);
                const split = it.group === 'static' && !it.tog && it.n > 8 && it.n * g.ni > 90000;
                const lists = split ? byCell(Array.from({ length: it.n }), 250, (_, k) => [rows[k * 12 + 3], rows[k * 12 + 7]])
                    : [Array.from({ length: it.n }, (_, k) => k)];
                for (const [li, list] of lists.entries()) {
                    const mesh = add(source, g.mat, it.group, it.n ? list.length : 0) as THREE.InstancedMesh;
                    mesh.userData.vid = `i${index}.${li}`; if (it.tog) mesh.userData.tog = it.tog;
                    list.forEach((k, i) => mesh.setMatrixAt(i, at(k)));
                    mesh.computeBoundingSphere();
                    if (it.tog && /^Gold label/.test(it.tog))
                        mesh.visible = false;
                    else if (it.tog) {
                        toggled.push([mesh, data.vis[it.tog]]);
                        if (/^Gold marker \| /.test(it.tog)) mesh.computeBoundingBox();   // now, before the CPU copy of the geometry is released
                        if (/^Gold marker \| /.test(it.tog))
                            markers.set(it.tog.slice(14), { mesh, vis: data.vis[it.tog.replace('marker', 'label')] ?? data.vis[it.tog] });
                        if (/^Gold (arc|marker) \| /.test(it.tog)) {
                            mesh.visible = false; mesh.userData.hidden = true;
                            if (it.tog.startsWith('Gold arc')) { mesh.computeBoundingBox(); arcs.set(it.tog.slice(11), { box: mesh.boundingBox!.clone().applyMatrix4(mesh.matrix), vis: data.vis[it.tog] }); }
                        }
                    }
                    else if (it.group === 'static')
                        register(mesh, limitFor(materials[g.mat].name));
                }
            }
            await rest();
        }
        // ARS-120 item 4: the decode worker kept this stage: it copies, transforms and merges every part there (bakeCore.ts, same three.js code
        // and order, byte-identical). Without a worker, if it cannot, or with ?p1=-workerbuild, the parts are made and merged here as before.
        // §50.6: the batches made only of the stand-in town's pieces are left to the town stream (built by area, townStream.ts); a batch that
        // mixes them with other pieces is built here as before, so every batch keeps its id and its contents
        let streamedJobs: BakeJob[] = [];
        if (town && jobs.length) {
            const isTown = (j: BakeJob) => isTownMaterial(materials[data.geoms[j.g].mat].name), mixed = new Set<string>(), keysOf = new Map<BakeJob, Set<string>>();
            for (const j of jobs) { const rows = placements.get(j.index)!, ks = new Set<string>(); for (let k = 0; k < rows.length / 12; k++) ks.add(batchKey(j, rows[k * 12 + 3], rows[k * 12 + 7])); keysOf.set(j, ks); }
            for (const j of jobs) if (!isTown(j)) for (const k of keysOf.get(j)!) mixed.add(k);
            const streamed = jobs.filter(j => isTown(j) && ![...keysOf.get(j)!].some(k => mixed.has(k)));
            if (streamed.length) {
                const out = new Set(streamed); jobs.splice(0, jobs.length, ...jobs.filter(j => !out.has(j)));
                town.add(stage, streamed, placements, made, g => data.geoms[g].nv); streamedJobs = streamed;
            }
        }
        // §50: every batch id this stage's copies give, folded ones included (gathered before the worker takes the rows; see below)
        const allKeys = new Set<string>();
        if (data.hide) for (const job of [...jobs, ...streamedJobs]) { const rows = placements.get(job.index)!; for (let k = 0; k < rows.length / 12; k++) allKeys.add(batchKey(job, rows[k * 12 + 3], rows[k * 12 + 7])); }
        let fromWorker: BakedBatch[] | null = null;
        if (feature('workerbuild') && keptByWorker(stage)) { doing = 'bake'; fromWorker = await bakeStageAsync(stage, jobs, streamedJobs); if (fromWorker && streamedJobs.length) town?.inWorker(stage); slice = mark = performance.now(); }
        else dropStage(stage);
        if (fromWorker)
            for (const b of fromWorker) {
                if (b.empty) { allKeys.add(b.key); continue; }   // §50: every copy folded away: only its id is kept (below)
                const geo = new THREE.BufferGeometry();
                b.names.forEach((n, i) => geo.setAttribute(n, new THREE.BufferAttribute(b.arrays[i], n === 'uv' ? 2 : n === 'rm' ? 1 : 3, n === 'normal' || n === 'color')));
                geo.setIndex(new THREE.BufferAttribute(b.index, 1));
                batches.set(b.key, { m: b.m, group: b.group, parts: [], merged: geo });
            }
        else
            for (const job of jobs) {
                const rows = placements.get(job.index)!, source = made.get(job.g)!, nv = data.geoms[job.g].nv, tint = job.tint;
                doing = `place ${materials[data.geoms[job.g].mat].name} n${rows.length / 12} ni${data.geoms[job.g].ni}`;
                const at = (k: number) => { const r = rows.subarray(k * 12, k * 12 + 12); return place.set(r[0], r[1], r[2], r[3], r[4], r[5], r[6], r[7], r[8], r[9], r[10], r[11], 0, 0, 0, 1); };
                for (let k = 0; k < rows.length / 12; k++) {
                    if (folded(rows, k)) continue;   // §50: a stand-in a kit building replaces
                    const o = rows.subarray(k * 12, k * 12 + 12);
                    const key = batchKey(job, o[3], o[7]);
                    if (!batches.has(key))
                        batches.set(key, { m: job.m, group: job.group, parts: [] });
                    const part = source.clone();
                    if (tint) {
                        part.deleteAttribute('uv');
                        part.setAttribute('color', new THREE.BufferAttribute(Uint16Array.from({ length: nv * 3 }, (_, i) => tint[i % 3]), 3, true));
                        if (job.rm != null) part.setAttribute('rm', new THREE.BufferAttribute(new Uint8Array(nv).fill(job.rm), 1));
                    }
                    batches.get(key)!.parts.push(part.applyMatrix4(at(k)));
                    if ((k & 31) === 31) await rest();   // ARS-112: an object with many copies was one 70 ms piece on a phone
                }
                await rest();
            }
        for (const [bkey, b] of batches) {
            doing = `merge ${materials[b.m].name} ${b.parts.length}`;
            const merged = b.merged ?? await mergeSliced(b.parts);
            if (!merged)
                throw new Error('car scene: could not merge geometry');
            // diagnostics (?perf=digest=1): one digest over every merged batch, to show both paths give the same bytes
            if (PERF_BUILD && perf.num('digest') === 1) bakeDigest = digestArrays(digestArrays(bakeDigest, [new TextEncoder().encode(bkey)]), [...Object.values(merged.attributes).map(a => (a as THREE.BufferAttribute).array), merged.index!.array]);
            b.parts.forEach(p => p.dispose());
            const mm = add(keep(merged), b.m, b.group, 0); mm.userData.vid = `b${stage}|${bkey}`;
            const cb = /\|clear (\d+)$/.exec(bkey); if (cb) clearBatches.push([mm, +cb[1]]);
            const li = /\|L(\d+)(\||$)/.exec(bkey);   // W3a: a distance-limited palette batch keeps its class's limit
            if (b.group === 'static') register(mm, li ? LIMITS[+li[1]][1] : limitFor(materials[b.m].name));
            finish(merged);
            await rest();
        }
        // §50 phone tuning (2026-12-22): a batch whose every copy a kit building replaced (the far skyline's) is empty and never made; an
        // empty placeholder keeps its id, so the visibility table (keyed to the exact id list) still matches and keeps culling the city
        if (allKeys.size) {
          const have = new Set<string>(); world.traverse(o => { if (typeof o.userData.vid === 'string') have.add(o.userData.vid); });
          for (const key of allKeys) {
            const id = `b${stage}|${key}`; if (batches.has(key) || have.has(id) || ghosts.has(id)) continue;
            const o = new THREE.Object3D(); o.name = 'folded batch (id only)'; o.userData.vid = id; o.visible = false;
            ghosts.add(id); statics.add(o);
          }
        }
        for (const [key, parts] of bars) {
            const [group, m] = [key.slice(0, key.lastIndexOf('|')), +key.slice(key.lastIndexOf('|') + 1)], merged = mergeGeometries(parts, false);
            parts.forEach(p => p.dispose());
            if (!merged) continue;
            const mm = add(keep(merged), m, group, 0); mm.userData.vid = `bar${stage}|${key}`;
            finish(merged);
        }
        for (const [geo, m] of toMeasure.splice(0)) { doing = `measure ${materials[m].name}`; await measure(geo, m); await rest(); }
        made.forEach((geo, id) => { if (kept.has(id)) finish(geo); else if (baked.has(id)) geo.dispose(); });
    };
    /** ARS-112: compile what `root` holds for `cam` (into `target`, null = the canvas) without one long task: one stand-in per material and
     *  kind (the real meshes stay where they are), 24 per task; the programs link in parallel and are waited for together. */
    const compileStandIns = async (root: THREE.Object3D, cam: THREE.Camera, target: THREE.WebGLRenderTarget | null, label: string) => {
        const seen = new Set<string>(), stand: THREE.Object3D[] = [];
        root.traverse(o => {
            const m = o as THREE.Mesh & { instanceColor?: THREE.InstancedBufferAttribute | null; isInstancedMesh?: boolean; isPoints?: boolean };
            if (!(m.isMesh || m.isPoints) || !m.material || Array.isArray(m.material)) return;
            const key = `${m.material.id}|${m.isInstancedMesh ? 1 : 0}|${m.instanceColor ? 1 : 0}|${m.geometry.attributes.color ? 1 : 0}|${m.isPoints ? 1 : 0}|${m.receiveShadow ? 1 : 0}`;
            if (seen.has(key)) return; seen.add(key);
            const p: any = m.isPoints ? new THREE.Points(m.geometry, m.material) : m.isInstancedMesh ? new THREE.InstancedMesh(m.geometry, m.material, 1) : new THREE.Mesh(m.geometry, m.material);
            if (m.instanceColor) p.instanceColor = m.instanceColor;
            p.receiveShadow = m.receiveShadow; stand.push(p);
        });
        await breathe();
        const ready: Promise<unknown>[] = [];
        for (let i = 0; i < stand.length; i += 24) {
            const holder = new THREE.Group(); holder.add(...stand.slice(i, i + 24));
            const t = performance.now(), before = renderer.getRenderTarget();
            renderer.setRenderTarget(target); ready.push(renderer.compileAsync(holder, cam, scene)); renderer.setRenderTarget(before); slow(label, t);
            await breathe();
        }
        await Promise.all(ready);
    };
    // ARS-122 W7 (?p3=-shadowdepth: off): the sun's shadow pass draws each caster with three's own MeshDepthMaterial (WebGLShadowMap
    // getDepthMaterial: side flipped, the material's map and alpha test). Those programs used to link in the first car frame, at the
    // hand-off (4 on the phone presets). Compile the same ones with the rest, into a 1x1 target as the shadow map is (the desert's
    // compileShadowDepth, Scene03BlenderCanvas.tsx).
    const depthSeen = new Set<string>(), depthMats: THREE.Material[] = [];
    const compileShadowDepth = (meshes: THREE.Object3D[]) => {
        if (!feature('shadowdepth')) return Promise.resolve();
        const flip: Record<number, THREE.Side> = { [THREE.FrontSide]: THREE.BackSide, [THREE.BackSide]: THREE.FrontSide, [THREE.DoubleSide]: THREE.DoubleSide };
        const holder = new THREE.Group();
        for (const o of meshes) {
            const m = o as THREE.Mesh & { isInstancedMesh?: boolean; instanceColor?: THREE.InstancedBufferAttribute | null };
            if (!m.isMesh || !m.castShadow || !m.material) continue;
            const src = (Array.isArray(m.material) ? m.material[0] : m.material) as THREE.MeshStandardMaterial;
            const side = src.shadowSide ?? flip[src.side], alphaTest = src.alphaToCoverage ? 0.5 : src.alphaTest;
            const key = `${side}|${src.map?.uuid ?? ''}|${src.alphaMap?.uuid ?? ''}|${alphaTest}|${m.isInstancedMesh ? 1 : 0}|${m.instanceColor ? 1 : 0}|${Object.keys(m.geometry.morphAttributes).length}`;
            if (depthSeen.has(key)) continue; depthSeen.add(key);
            const d = new THREE.MeshDepthMaterial({ side, map: src.map, alphaMap: src.alphaMap, alphaTest }); depthMats.push(d);
            const proxy = m.clone(false) as THREE.Mesh; proxy.material = d; holder.add(proxy);
        }
        if (!holder.children.length) return Promise.resolve();
        const rt = new THREE.WebGLRenderTarget(1, 1), before = renderer.getRenderTarget(), fog = scene.fog;
        scene.fog = null; renderer.setRenderTarget(rt); const done = renderer.compileAsync(holder, camera, scene); renderer.setRenderTarget(before); scene.fog = fog;
        return done.finally(() => rt.dispose());
    };
    // Owner 2026-12-13: the traffic's wheels turn, as our car's do. The sedan template arrives as parts per material (some merged with body
    // parts), so wheels are picked by place: every triangle wholly inside a wheel's cylinder (axle along X at y = -/+AXLE_Y, z = AXLE_Z,
    // radius WHEEL_R, outer part of the track) turns with that axle; the arches are wider than the cylinder and stay with the body.
    const WHEEL_R = 0.325, AXLE_Y = 1.34, AXLE_Z = 0.31;
    const axles = (g: THREE.BufferGeometry) => {
        const pos = g.attributes.position, index = g.index!, keep: number[][] = [[], [], []];
        const of = (v: number) => {
            const y = pos.getY(v), x = Math.abs(pos.getX(v));
            return x > 0.62 && x < 0.97 && Math.hypot(Math.abs(y) - AXLE_Y, pos.getZ(v) - AXLE_Z) <= WHEEL_R ? (y < 0 ? 1 : 2) : 0;
        };
        for (let i = 0; i < index.count; i += 3) {
            const a = index.getX(i), b = index.getX(i + 1), c = index.getX(i + 2), k = of(a);
            keep[k && of(b) === k && of(c) === k ? k : 0].push(a, b, c);
        }
        return [0, -AXLE_Y, AXLE_Y].flatMap((y, k) => {
            if (!keep[k].length) return [];
            const part = new THREE.BufferGeometry();
            for (const [name, a] of Object.entries(g.attributes)) part.setAttribute(name, a);
            part.setIndex(keep[k]); part.boundingSphere = g.boundingSphere;
            geometries.push(part); finish(part);
            return [{ geometry: part, y }];
        });
    };
    /** Add what build() made, after its shaders are ready so that nothing stutters when it appears. */
    const show = async (staged = false) => {
        let t = performance.now();
        openJunction(); slow('openJunction', t);
        const list = pending; pending = [];
        // the split needs the CPU copy of the triangles, which is released when the warm-up uploads the template
        for (const [mesh, group] of list)
            if (/^traffic/.test(group)) mesh.userData.axles = axles(mesh.geometry);
        // ARS-111: compile() builds every new shader program at once (0.27 s for stage 1 on a phone); hand it ~80 meshes per task instead.
        // The programs then link in parallel (KHR_parallel_shader_compile) and are all waited for together.
        const ready: Promise<unknown>[] = [];
        for (let i = 0; i < list.length; i += 32) {   // ARS-112: 32 (80 was still a 60 ms task on a phone)
            const holder = new THREE.Group();
            list.slice(i, i + 32).forEach(([mesh]) => holder.add(mesh));
            t = performance.now();
            ready.push(renderer.compileAsync(holder, camera, scene)); slow(`compile ${Math.min(32, list.length - i)} meshes`, t);
            await breathe();
        }
        ready.push(compileShadowDepth(list.map(([mesh]) => mesh)));
        await Promise.all(ready);
        if (staged) {
            // ARS-112: a later stage joins the film only once the warm-up has uploaded it (its first visible frame uploaded it all: ~0.1 s
            // on a phone). It waits in a hidden group, which the warm-up reaches like any other; at most 5 s.
            const hold = new THREE.Group(); hold.visible = false; list.forEach(([mesh]) => hold.add(mesh)); scene.add(hold);
            const since = performance.now();
            while (list.some(([mesh]) => !warmed.has(mesh)) && performance.now() - since < 5000) { await new Promise(r => setTimeout(r, 50)); signal.throwIfAborted(); }
            scene.remove(hold);
        }
        t = performance.now();
        list.forEach(([mesh, group]) => { if (group === 'static') addStatic(settle(mesh)); else groups[group].add(settle(mesh)); }); castersChanged(); slow('add', t);
        mergeInstanced(list.map(([mesh]) => mesh));
    };
    // §50.6: the stand-in town by area (townStream.ts); null: built whole with the rest, as before
    const townTab = await townTable;
    let town: TownStream | null = null; let townPortraitAsked = false;
    if (townTab) {
        const townRoot = new THREE.Group(); townRoot.name = 'town by area'; townRoot.matrixAutoUpdate = false; townRoot.matrixWorldNeedsUpdate = true; statics.add(townRoot);
        town = makeTownStream(townTab, {
            materials, parent: townRoot,
            added: (mesh, key) => {
                const li = /\|L(\d+)(\||$)/.exec(key);
                if (mesh.userData.group === 'static') register(mesh, li ? LIMITS[+li[1]][1] : limitFor(mesh.material ? (mesh.material as THREE.Material).name : ''));
                const cb = /\|clear (\d+)$/.exec(key); if (cb) clearBatches.push([mesh, +cb[1]]);
            },
            removed: mesh => {
                const i = cells.findIndex(c => c.mesh === mesh); if (i >= 0) cells.splice(i, 1);
                const j = clearBatches.findIndex(([m]) => m === mesh); if (j >= 0) clearBatches.splice(j, 1);
            },
            compile: mesh => renderer.compileAsync(mesh, camera, scene),
            bake: (stage, keys) => bakeTownAsync(stage, keys),
        });
    }
    await build(first, 1);
    // §50: the kit buildings, made beside the first stage's build (their file is small; nothing waits for them)
    let kit: Awaited<ReturnType<typeof buildTownKit>> | null = null;
    // phone tuning (2026-12-22): built in small pieces (rest), and the scene counts as complete only once it is in, so the warm-up
    // uploads its meshes before they are first seen (vivo: a 1.2-2.9 s stall at Scene 08 when they were uploaded on first sight)
    const kitReady = !kitHouses?.houses.length ? Promise.resolve() :
        buildTownKit(asset('/models/town-kit/kit.glb'), kitHouses, data.materials, rest).then(async k => {
            if (feature('materials') && feature('kitlook')) library.push(...await carLibraryLook(renderer, k.materials));   // the library's surfaces (carLook.ts), before the first draw
            kit = k; statics.add(k.group); statics.matrixWorldNeedsUpdate = true;
            for (const m of k.group.children) register(m, m.userData.reach ?? null); },   // far cells drop out by distance (phone tuning, 2026-12-22)
            e => { console.warn('[town kit] not built:', e); });
    for (const [stage, bytes] of laterStages) await build(await decodeStageAsync(data, stage, bytes, feature('workerbuild')), stage);
    // far city: a list of boxes drawn as instances
    const unit = new THREE.BoxGeometry(1, 1, 1).translate(0, 0, 0.5);
    geometries.push(unit);
    const far = new Map<number, number[][]>();
    for (let i = 0; i < data.horizon.length; i += 6) {
        const m = data.horizon[i + 5];
        if (!far.has(m))
            far.set(m, []);
        far.get(m)!.push(data.horizon.slice(i, i + 5));
    }
    const box = new THREE.Matrix4(), farMeshes: THREE.Object3D[] = [];
    for (const [m, list] of far) {
        for (const [ci, ids] of byCell(list, 900, p => [p[0], p[1]]).entries()) {
            const mesh = new THREE.InstancedMesh(unit, materials[m], ids.length); mesh.userData.vid = `f${m}.${ci}`; mesh.userData.group = 'static';
            ids.forEach((id, i) => { const [x, y, hx, hy, h] = list[id]; mesh.setMatrixAt(i, box.makeScale(hx * 2, hy * 2, h).setPosition(x, y, 0)); });
            mesh.computeBoundingSphere();
            addStatic(settle(mesh)); farMeshes.push(mesh);
        }
    }
    mergeInstanced(farMeshes);
    // light date palms
    function palmGeometry(fronds: number, seg: number) {
        const trunk = new THREE.CylinderGeometry(0.16, 0.24, 6, 7, 1, true).rotateX(Math.PI / 2).translate(0, 0, 3);
        const pts: number[] = [], idx: number[] = [];
        for (let f = 0; f < fronds; f++) {
            const a = f * 2.39996, lift = [0.25, 0.8, 1.35][f % 3];
            for (let s = 0; s <= seg; s++) {
                const u = s / seg, r = u * 3.1, z = 6 + lift * Math.sin(u * 2.2) - 1.5 * u * u;
                const w = (fronds < 12 ? 0.75 : 0.46) * Math.sin(Math.PI * Math.min(0.95, u + 0.08)) * (s % 2 ? 1 : 0.55);
                for (const side of [-1, 1])
                    pts.push(Math.cos(a) * r - Math.sin(a) * w * side, Math.sin(a) * r + Math.cos(a) * w * side, z - Math.abs(w) * 0.35);
                if (s < seg) {
                    const b = f * (seg + 1) * 2 + s * 2;
                    idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
                }
            }
        }
        const crown = new THREE.BufferGeometry();
        crown.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
        crown.setIndex(idx);
        crown.computeVertexNormals();
        return [trunk, crown];
    }
    const [trunkGeo, crownGeo] = palmGeometry(19, 8), [trunkFar, crownFar] = palmGeometry(8, 4);
    geometries.push(trunkGeo, crownGeo, trunkFar, crownFar);
    const palmMats = ([[0.12, 0.07, 0.035], [0.07, 0.14, 0.035]] as [number, number, number][]).map(c => {
        const m = new THREE.MeshStandardMaterial({ roughness: 0.8, side: THREE.DoubleSide });
        m.color.setRGB(...c); bakeShadows(m, false); materials.push(m);
        return m;
    });
    const palmCells: { near: THREE.Object3D[]; farOnes: THREE.Object3D[]; centre: THREE.Vector3; radius: number }[] = [];
    for (const ids of byCell(data.palms, 220, p => [p[0], p[1]])) {
        const make = (geo: THREE.BufferGeometry, mat: THREE.Material) => {
            const mesh = new THREE.InstancedMesh(geo, mat, ids.length);
            ids.forEach((id, i) => { const p = data.palms[id]; mesh.setMatrixAt(i, new THREE.Matrix4().makeRotationZ(id * 2.4).scale(new THREE.Vector3(p[3], p[3], p[3])).setPosition(p[0], p[1], p[2])); });
            mesh.computeBoundingSphere(); addStatic(settle(mesh));
            return mesh;
        };
        const near = [make(trunkGeo, palmMats[0]), make(crownGeo, palmMats[1])], farOnes = [make(trunkFar, palmMats[0]), make(crownFar, palmMats[1])];
        [...near, ...farOnes].forEach((mesh, k) => { mesh.userData.vid = `p${palmCells.length}.${k}`; mesh.userData.group = 'static'; });
        const s = near[1].boundingSphere!;
        palmCells.push({ near, farOnes, centre: s.center.clone().applyMatrix4(Z_UP), radius: s.radius });
    }
    const hemi = new THREE.HemisphereLight(0xb9c4ee, 0x8a6246, 0.35);
    scene.add(hemi);
    const sun = new THREE.DirectionalLight(new THREE.Color().setRGB(1.0, 0.55, 0.24), 7.5);
    const sunDir = new THREE.Vector3(...(data.sun.dir as [number, number, number])).applyMatrix4(Z_UP).normalize();
    sun.castShadow = true;
    sun.shadow.mapSize.set(q.shadow, q.shadow);
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.03;
    Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 1, far: 60 });
    scene.add(sun, sun.target);
    for (const [x, y] of [[93, -30], [103, -30], [93, -18], [103, -18], [98, -10]]) {
        const l = new THREE.PointLight(0xe8f0ff, 9, 16, 1.6);
        l.position.set(x, y, 2.5).applyMatrix4(Z_UP);
        scene.add(l);
    }
    const blobCanvas = document.createElement('canvas'); blobCanvas.width = 64; blobCanvas.height = 128;
    { const g = blobCanvas.getContext('2d')!; g.filter = 'blur(7px)'; g.fillStyle = '#000'; g.beginPath(); g.roundRect(11, 14, 42, 100, 14); g.fill(); }
    const blobTex = new THREE.CanvasTexture(blobCanvas);
    const blob = new THREE.Mesh(new THREE.PlaneGeometry(2.55, 5.5), new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false, opacity: 0.45, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
    groups.car.add(blob);
    textures.push(blobTex); geometries.push(blob.geometry); materials.push(blob.material);
    // ---- bay sensor: green neon once the car enters the bay (owner request), timed with the "arrival confirmed" sign
    const SENSOR = new THREE.Vector3(98.325, -20.65, 2.644).applyMatrix4(Z_UP);   // emitter disc underside after the sensor was seated on the ceiling
    const arrival = (data.vis['03 | arrival confirmed'] as number[] | undefined)?.findIndex(v => v) ?? -1;
    const neon = new THREE.Group(); neon.position.copy(SENSOR); neon.visible = false; scene.add(neon);
    const green = (o: number) => new THREE.MeshBasicMaterial({ color: new THREE.Color(0.18, 1, 0.42), transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false, side: THREE.DoubleSide });
    const glowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d')!; const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
        r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.35, 'rgba(255,255,255,.35)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); })();
    textures.push(glowTex);
    const haloMat = green(0.55), coneMat = green(0.09), poolMat = green(0.35);
    haloMat.map = glowTex; poolMat.map = glowTex;
    const halo = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 0.75).rotateX(Math.PI / 2), haloMat); halo.position.y = -0.004;
    const coneGeo = new THREE.CylinderGeometry(0.13, 1.25, 2.55, 40, 1, true).translate(0, -1.3, 0);
    { const pos = coneGeo.getAttribute('position'), col = new Float32Array(pos.count * 3); for (let i = 0; i < pos.count; i++) { const k = 1 - (-pos.getY(i)) / 2.6; col.set([k, k, k], i * 3); } coneGeo.setAttribute('color', new THREE.BufferAttribute(col, 3)); }
    coneMat.vertexColors = true;
    const cone = new THREE.Mesh(coneGeo, coneMat);
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 3.4).rotateX(-Math.PI / 2), poolMat); pool.position.y = -SENSOR.y + 0.02;
    // the sensor's own green status ring comes from Blender; the page adds the light it throws once the car is in the bay
    for (const m of [halo, cone, pool]) { m.renderOrder = 4; neon.add(m); geometries.push(m.geometry); materials.push(m.material); }
    const neonAt = (frame: number) => {
        const k = arrival < 0 ? 0 : Math.min(1, Math.max(0, (frame - (arrival - 6)) / 8));
        neon.visible = k > 0;
        haloMat.opacity = 0.55 * k; coneMat.opacity = 0.09 * k; poolMat.opacity = 0.35 * k;
    };
    // ---- side mirrors: real mirror glass reflecting the place (one capture on the road, one in the garage, made once after loading)
    // the hero car's mirror glass is "mirror.002"; the other mirror materials belong to parked cars and street mirrors
    const mirrorNames = /^mirror(\.\d+)?$/;
    const mirrors: THREE.MeshBasicMaterial[] = [];
    let mirrorRoad: THREE.WebGLCubeRenderTarget | null = null, mirrorGarage: THREE.WebGLCubeRenderTarget | null = null;
    const GARAGE_FROM = 172;   // the car passes the barrier
    const GARAGE_UNTIL = 1262;   // film index: Scene 09's drive takes the car out of the portal (ARS-099)
    const inGarage = (frame: number) => frame >= GARAGE_FROM && frame < GARAGE_UNTIL;
    const last = data.frames.length - 1;
    const a = { p: new THREE.Vector3(), q: new THREE.Quaternion(), s: new THREE.Vector3() }, b = { p: new THREE.Vector3(), q: new THREE.Quaternion(), s: new THREE.Vector3() };
    const carPos = new THREE.Vector3(), ma = new THREE.Matrix4();
    /** ARS-216: our car in Blender space (x, y) and its width axis (c, s), for the traffic that waits for it */
    const carBl = { x: 0, y: 0, c: 1, s: 0 }, carAxis = new THREE.Vector3();
    // the car's speed in the film (m/s, 24 fps), for the drive sound (ARS-074); the frame matrices are row-major, translation at 3, 7, 11
    const speeds = Array.from({ length: last + 1 }, (_, i) => { const g = data.frames[Math.min(last, i + 1)], h = data.frames[Math.max(0, i - 1)];
        return Math.hypot(g.car[3] - h.car[3], g.car[7] - h.car[7], g.car[11] - h.car[11]) / Math.max(1, Math.min(last, i + 1) - Math.max(0, i - 1)) * 24; });
    /** Position everything for a (fractional) film frame, 0 … last. */
    const apply = (frame: number) => {
        const i = Math.min(last, Math.max(0, Math.floor(frame))), j = Math.min(last, i + 1);
        const f = data.frames[i], g = data.frames[j];
        // a car that jumps more than 20 m between two frames was moved while out of view (Scene 09): snap, do not glide
        const jump = Math.hypot(g.car[3] - f.car[3], g.car[7] - f.car[7], g.car[11] - f.car[11]) > 20;
        const t = jump ? Math.round(frame - i) : Math.min(1, Math.max(0, frame - i));
        const blend = (key: 'cam' | 'car' | 'bar', target: { p: THREE.Vector3; q: THREE.Quaternion; s: THREE.Vector3 }, pre?: THREE.Matrix4) => {
            ma.fromArray(f[key]).transpose();
            if (pre)
                ma.premultiply(pre);
            ma.decompose(a.p, a.q, a.s);
            ma.fromArray(g[key]).transpose();
            if (pre)
                ma.premultiply(pre);
            ma.decompose(b.p, b.q, b.s);
            target.p.copy(a.p).lerp(b.p, t);
            target.q.copy(a.q).slerp(b.q, t);
            target.s.copy(a.s).lerp(b.s, t);
        };
        const out = { p: new THREE.Vector3(), q: new THREE.Quaternion(), s: new THREE.Vector3() };
        for (const key of ['car', 'bar'] as const) {
            blend(key, out);
            groups[key].matrix.compose(out.p, out.q, out.s);
            groups[key].matrixWorldNeedsUpdate = true;
            if (key === 'car') {
                carPos.copy(out.p).applyMatrix4(Z_UP);
                carAxis.set(1, 0, 0).applyQuaternion(out.q); carBl.x = out.p.x; carBl.y = out.p.y; carBl.c = carAxis.x; carBl.s = carAxis.y;
            }
        }
        for (let k = 0; k < WHEELS; k++) {
            const fw = f.w?.[k] ?? g.w?.[k], gw = g.w?.[k] ?? fw;
            if (!fw) continue;
            ma.fromArray(fw).transpose(); ma.decompose(a.p, a.q, a.s);
            ma.fromArray(gw).transpose(); ma.decompose(b.p, b.q, b.s);
            groups[`w${k}`].matrix.compose(a.p.lerp(b.p, t), a.q.slerp(b.q, t), a.s.lerp(b.s, t));
            groups[`w${k}`].matrixWorldNeedsUpdate = true;
        }
        blend('cam', out, Z_UP);
        camera.position.copy(out.p);
        camera.quaternion.copy(out.q);
        // the film is 16:9; wider screens keep its width, narrower screens keep its height
        const lens = f.lens + (g.lens - f.lens) * t, base = (36 * 9 / 16) / 2 / lens;
        camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(camera.aspect > 16 / 9 ? base * (16 / 9) / camera.aspect : base));
        camera.updateProjectionMatrix();
        for (const [mesh, v] of toggled)
            mesh.visible = !mesh.userData.hidden && !!v[Math.round(frame)];
        blob.position.z = 0.03 - f.car[11];
        // near plane follows the height so that road paint does not flicker without the logarithmic depth buffer
        const near = camera.position.y > 40 ? 4 : camera.position.y > 8 ? 0.6 : 0.12;
        if (camera.near !== near) { camera.near = near; camera.updateProjectionMatrix(); }
        const hi = camera.position.y > 40 ? 1 : 0;
        for (const c of cells) c.mesh.visible = c.max[hi] > 0 && camera.position.distanceTo(c.centre) - c.radius < c.max[hi];
        for (const c of palmCells) {
            const close = camera.position.distanceTo(c.centre) - c.radius < 100;
            c.near.forEach(m => m.visible = close); c.farOnes.forEach(m => m.visible = !close);
        }
        neonAt(frame);
        if (mirrorRoad && mirrorGarage) { const env = inGarage(frame) ? mirrorGarage.texture : mirrorRoad.texture; for (const m of mirrors) if (m.envMap !== env) m.envMap = env; }   // same kind of texture: no shader rebuild
        sun.target.position.copy(carPos);
        sun.position.copy(carPos).addScaledVector(sunDir, 30);
    };
    const bb = new THREE.Box3(), top = new THREE.Vector3();
    /** Where each overview label points on screen (CSS px) for the frame last drawn, and how visible it is (0 … 1). */
    const labels = (w: number, h: number) => {
        const out: { name: string; x: number; y: number; on: number }[] = [];
        const f = Math.round(lastFrame);
        for (const [name, { mesh, vis }] of markers) {
            if (!mesh.userData.top) {
                mesh.updateWorldMatrix(true, false);
                bb.copy(mesh.boundingBox!).applyMatrix4(mesh.matrixWorld);
                mesh.userData.top = new THREE.Vector3((bb.min.x + bb.max.x) / 2, bb.max.y, (bb.min.z + bb.max.z) / 2);
            }
            top.copy(mesh.userData.top).project(camera);
            // fade over three film frames at each end of the label's visible span
            let on = 0;
            for (let k = -3; k <= 3; k++) on += vis[Math.min(vis.length - 1, Math.max(0, f + k))] ? 1 : 0;
            on = top.z < 1 ? on / 7 : 0;
            out.push({ name, x: (top.x + 1) / 2 * w, y: (1 - top.y) / 2 * h, on });
        }
        // label points of later scenes: shown from their first frame on, faded by distance (they name devices close to the camera);
        // a scene with labelTo (Scene 12's site names, seen from 900 m) lets them go over the 12 frames after that, as the next scene starts
        for (const pt of data.points) {
            if (f < pt.from || f > pt.to + 12) { out.push({ name: pt.name, x: 0, y: 0, on: 0 }); continue; }
            top.set(pt.p[0], pt.p[2], -pt.p[1]);   // Blender Z-up to three.js Y-up
            const dist = camera.position.distanceTo(top), enter = Math.min(1, (lastFrame - pt.from) / 12) * Math.min(1, (pt.to + 12 - lastFrame) / 12);
            top.project(camera);
            out.push({ name: pt.name, x: (top.x + 1) / 2 * w, y: (1 - top.y) / 2 * h, on: top.z < 1 ? Math.max(0, Math.min(1, (pt.near - dist) / 5)) * enter : 0 });
        }
        return out;
    };
    const resize = (w: number, h: number) => { renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); };
    const buffer = new THREE.Vector2();
    let trailsLive = false, steamLive = false;
    // steam of the wash scene (ARS-109): drawn from the exported nozzle points, on/off from their vis tracks
    const steam = steamPts.length ? createSteam(steamPts.map(e => ({ ...e, vis: data.vis[e.name] ?? [] }))) : null;
    if (steam) { steam.group.userData.perf = 'steam'; world.add(steam.group); }
    // ---- Scene 12 (ARS-143, owner 2026-12-13: night city + blue data layer): night falls while the camera rises out of the wash, then our
    // car's route draws itself in blue along the streets it drove and a ring pulses over each service site. Only shader values change (light
    // intensities and colours, exposure, fog, sky-reflection strength), so nothing recompiles. Night 0 leaves everything exactly as before.
    const digital = segments.find(s => s.id === 'digital');
    // Scene 13 (ARS-144, owner 2026-12-13): the app picks Al Andalus Tower · P2; night stays, the route stays, and every ring but the paid-parking
    // ring over that garage's entrance dims while the camera flies down to it
    const app = segments.find(s => s.id === 'app'), chosen = Math.max(0, dataRings.findIndex(r => r.name === 'Paid parking'));
    const dataLayer = digital && (dataPaths.length || dataRings.length) ? createDataLayer(dataPaths, dataRings) : null;
    if (dataLayer) { dataLayer.group.userData.perf = 'datalayer'; world.add(dataLayer.group); }
    const sstep = (t: number) => { const u = Math.min(1, Math.max(0, t)); return u * u * (3 - 2 * u); };
    // Scene 15 (ARS-146, owner 2026-12-14): the day look of Scenes 04-11 again (the page cuts to it through the dark), without the data layer
    const sectors = segments.find(s => s.id === 'sectors'), day = (frame: number) => !!sectors && frame > sectors.from - 1;
    // Scene 16 (ARS-147, owner 2026-12-14): dusk on the corridor, from the film's cut to the road (inside the page's dark): a low warm sun, a
    // darkening sky with a warm glow in the west, the lamps' own glow. Shader values only, like the night; dusk 0 leaves everything as before.
    // the cut is the film frame its clearing box starts at (Blender's "clear | corridor" f0)
    const corridor = segments.find(s => s.id === 'corridor'), corridorCut = corridor ? (clears.find(c => c.from >= corridor.from)?.from ?? corridor.from) : Infinity;
    const duskAt = (frame: number) => frame > corridorCut - 1 ? 1 : 0;
    /** film frames into Scene 12 (360 frames): night 40-170, route 150-250, rings 195-265 */
    const nightAt = (frame: number) => day(frame) ? 0 : digital ? sstep((frame - digital.from - 40) / 130) : 0;
    const fogDay = scene.fog as THREE.Fog;
    const DAY = { exposure: renderer.toneMappingExposure, env: scene.environmentIntensity, hemi: hemi.intensity, hemiSky: hemi.color.clone(), hemiGround: hemi.groundColor.clone(),
        sun: sun.intensity, sunColor: sun.color.clone(), fog: fogDay.color.clone(), fogNear: fogDay.near, fogFar: fogDay.far };
    const NIGHT = { exposure: 1.2, env: 0.1, hemi: 0.2, hemiSky: new THREE.Color(0.2, 0.28, 0.55), hemiGround: new THREE.Color(0.035, 0.035, 0.05),
        sun: 0.45, sunColor: new THREE.Color(0.55, 0.66, 1.0), fog: new THREE.Color(0.02, 0.03, 0.07), fogNear: 300, fogFar: 5200, envScale: 0.12 };
    const DUSK = { exposure: DAY.exposure, env: DAY.env * 0.45, hemi: DAY.hemi * 0.43, hemiSky: new THREE.Color(0.42, 0.36, 0.6), hemiGround: new THREE.Color(0.3, 0.17, 0.1),
        sun: DAY.sun * 0.28, sunColor: new THREE.Color(1.0, 0.48, 0.24), fog: new THREE.Color(0.78, 0.48, 0.38), fogNear: 180, fogFar: 3400, envScale: 0.5 };
    // the night sky: a dome round the camera, navy at the zenith to a faint blue haze at the horizon, over the day sky (which it hides at full night)
    const domeGeo = new THREE.SphereGeometry(12000, 32, 16);
    { const pos = domeGeo.getAttribute('position'), col = new Float32Array(pos.count * 3), zen = new THREE.Color(0.002, 0.004, 0.016), hor = new THREE.Color(0.03, 0.045, 0.1), c = new THREE.Color();
      for (let i = 0; i < pos.count; i++) { const up = Math.max(0, pos.getY(i) / 12000); c.copy(hor).lerp(zen, Math.pow(up, 0.45)); col.set([c.r, c.g, c.b], i * 3); }
      domeGeo.setAttribute('color', new THREE.BufferAttribute(col, 3)); }
    const domeMat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, transparent: true, opacity: 0, depthWrite: false, fog: false });
    const dome = new THREE.Mesh(domeGeo, domeMat); dome.visible = false; dome.renderOrder = -1; dome.frustumCulled = false; scene.add(dome);
    geometries.push(domeGeo); materials.push(domeMat);
    // the dusk sky (ARS-147): over the day sky, see-through at the horizon (its warm glow shows), mauve low down, deep blue-violet from ~15°
    // up, with an orange glow low in the west (-x). Colour and opacity per vertex.
    const duskGeo = new THREE.SphereGeometry(11900, 48, 24);
    { const pos = duskGeo.getAttribute('position'), col = new Float32Array(pos.count * 4), c = new THREE.Color(), c1 = new THREE.Color(), glow = new THREE.Color(1.0, 0.42, 0.14);
      const STOPS: [number, [number, number, number], number][] = [[0, [1.0, 0.6, 0.38], 0.3], [0.08, [0.58, 0.4, 0.5], 0.75], [0.25, [0.16, 0.17, 0.38], 0.96], [1, [0.04, 0.06, 0.18], 1]];
      for (let i = 0; i < pos.count; i++) {
          const up = Math.max(0, pos.getY(i) / 11900), west = Math.max(0, -pos.getX(i) / (Math.hypot(pos.getX(i), pos.getZ(i)) || 1));
          let j = 0; while (j < STOPS.length - 2 && up > STOPS[j + 1][0]) j++;
          const [u0, k0, a0] = STOPS[j], [u1, k1, a1] = STOPS[j + 1], t = Math.min(1, Math.max(0, (up - u0) / (u1 - u0)));
          c.setRGB(...k0).lerp(c1.setRGB(...k1), t); let a = a0 + (a1 - a0) * t;
          const w = Math.pow(west, 1.4) * Math.max(0, 1 - up / 0.22) * 0.85; c.lerp(glow, w); a += (0.65 - a) * w;
          col.set([c.r, c.g, c.b, a], i * 4); }
      duskGeo.setAttribute('color', new THREE.BufferAttribute(col, 4)); }
    const duskMat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, transparent: true, opacity: 0, depthWrite: false, fog: false });
    const duskDome = new THREE.Mesh(duskGeo, duskMat); duskDome.visible = false; duskDome.renderOrder = -1; duskDome.frustumCulled = false; scene.add(duskDome);
    geometries.push(duskGeo); materials.push(duskMat);
    const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
    let nightNow = 0, duskNow = 0, exposureNow = DAY.exposure;
    /** ARS-199: Studio's exposure factor on top of the scene's own (1 in production: exactly the scene's value) */
    const exposure = () => { renderer.toneMappingExposure = exposureNow * overrides.carExposure; };
    /** k: night (Scenes 12-13), u: dusk (Scene 16); both 0 = the day exactly as before */
    const setNight = (k: number, u = 0) => {
        if (k === nightNow && u === duskNow) return;
        nightNow = k; duskNow = u;
        const mix = (a: number, b: number, c: number) => lerp(lerp(a, b, k), c, u);
        exposureNow = mix(DAY.exposure, NIGHT.exposure, DUSK.exposure); exposure();
        scene.environmentIntensity = mix(DAY.env, NIGHT.env, DUSK.env);
        hemi.intensity = mix(DAY.hemi, NIGHT.hemi, DUSK.hemi); hemi.color.copy(DAY.hemiSky).lerp(NIGHT.hemiSky, k).lerp(DUSK.hemiSky, u); hemi.groundColor.copy(DAY.hemiGround).lerp(NIGHT.hemiGround, k).lerp(DUSK.hemiGround, u);
        sun.intensity = mix(DAY.sun, NIGHT.sun, DUSK.sun); sun.color.copy(DAY.sunColor).lerp(NIGHT.sunColor, k).lerp(DUSK.sunColor, u);
        fogDay.color.copy(DAY.fog).lerp(NIGHT.fog, k).lerp(DUSK.fog, u); fogDay.near = mix(DAY.fogNear, NIGHT.fogNear, DUSK.fogNear); fogDay.far = mix(DAY.fogFar, NIGHT.fogFar, DUSK.fogFar);
        // materials that carry the sky as their own reflection map do not follow scene.environmentIntensity
        for (const m of materials as any[]) {
            if (!m.envMap || (m.envMap !== env.texture && m.envMap !== skyTex)) continue;
            m.userData.dayEnv ??= m.envMapIntensity;
            m.envMapIntensity = m.userData.dayEnv * mix(1, NIGHT.envScale, DUSK.envScale);
        }
        dome.visible = k > 0; domeMat.opacity = k;
        duskDome.visible = u > 0; duskMat.opacity = u;
    };
    // ARS-147: from Scene 16's cut, the city's filler instances (houses, far cars, far-city boxes) inside its clearing box collapse to zero
    // size, and come back when scrolling up past it. Only instanced static pieces without a visibility track; done once per change.
    const clearSaved = new Map<THREE.InstancedMesh, Map<number, Float32Array>>();
    let clearKey = '';
    const setClears = (frame: number) => {
        if (!clears.length) return;
        const on = clears.filter(c => frame > c.from - 1), key = on.map(c => c.name).join('|');
        if (key === clearKey) return;
        clearKey = key;
        for (const [m, saved] of clearSaved) { const a = m.instanceMatrix.array as Float32Array; for (const [i, v] of saved) a.set(v, i * 16); m.instanceMatrix.needsUpdate = true; }
        clearSaved.clear();
        if (on.length) scene.traverse(o => {
            const m = o as THREE.InstancedMesh;
            if (!m.isInstancedMesh || m.userData.group !== 'static' || m.userData.tog || m.name.startsWith('merged') || !m.matrix.equals(IDENTITY)) return;
            const a = m.instanceMatrix.array as Float32Array; let saved: Map<number, Float32Array> | undefined;
            for (let i = 0; i < m.count; i++) {
                const x = a[i * 16 + 12], y = a[i * 16 + 13];
                if (!on.some(c => Math.abs(x - c.p[0]) < c.h[0] && Math.abs(y - c.p[1]) < c.h[1])) continue;
                (saved ??= new Map()).set(i, a.slice(i * 16, i * 16 + 16)); a.fill(0, i * 16, i * 16 + 11);
            }
            if (saved) { clearSaved.set(m, saved); m.instanceMatrix.needsUpdate = true; }
        });
        for (const g of merges) g.fresh = true;
        for (const [m, i] of clearBatches) { if (on.includes(clears[i])) m.layers.disable(0); else m.layers.enable(0); }   // merged pieces: not drawn (camera, shadows, mirrors)
    };
    let dataLive = false;
    if (dataLayer) {   // compile the layer and the sky dome now, not in the first frame they show (as for the light trails, ARS-112)
        dataLayer.group.visible = true; dome.visible = true;
        void renderer.compileAsync(dataLayer.group, camera, scene).catch(() => {});
        void renderer.compileAsync(dome, camera, scene).catch(() => {});
        if (corridor) { duskDome.visible = true; void renderer.compileAsync(duskDome, camera, scene).catch(() => {}); duskDome.visible = false; }
        dataLayer.group.visible = false; dome.visible = false;
    }
    const makeTrails = () => {
        const park = markers.get('CAR PARK');
        if (trails || !park || arcs.size < 4 || markers.size < 5) return;
        const bottomOf = (m: THREE.InstancedMesh) => { const b = m.boundingBox!.clone().applyMatrix4(m.matrix); return { lo: new THREE.Vector3((b.min.x + b.max.x) / 2, (b.min.y + b.max.y) / 2, b.min.z), hi: new THREE.Vector3((b.min.x + b.max.x) / 2, (b.min.y + b.max.y) / 2, b.max.z) }; };
        const end = bottomOf(park.mesh).lo, paths: TrailPath[] = [];
        for (const [name, { mesh, vis }] of markers) {
            const { lo, hi } = bottomOf(mesh);
            paths.push({ id: 'pin ' + name, kind: 'pin', from: lo, to: hi, vis });
            const arc = arcs.get(name);
            if (arc) paths.push({ id: 'arc ' + name, kind: 'arc', from: lo, to: end, apex: arc.box.max.z - 1, vis: arc.vis });
        }
        trails = createTrails(paths, { merge: feature('trailmerge') }); trails.group.userData.perf = 'trails';
        world.add(trails.group);
        // ARS-112: created inside a film frame, so their shaders would compile in that frame (~90 ms on a phone); compile them in parallel
        // and keep them out of the picture until then (render() hides them while `lateReady` is false)
        void renderer.compileAsync(trails.group, camera, scene).then(() => { lateReady.trails = true; });
    };
    const lateReady = { trails: false, fleet: false };
    let fleet: { near: THREE.InstancedMesh[]; far: THREE.InstancedMesh[] } | null = null, trafficLive = false;
    const ZERO = new THREE.Matrix4().makeScale(0, 0, 0), tm = new THREE.Matrix4();
    const wm = new THREE.Matrix4(), rx = new THREE.Matrix4(), back = new THREE.Matrix4();
    /** ARS-106: once the template sedan is built, one instanced mesh per part, a car per instance, each in its own paint. */
    const makeFleet = () => {
        if (fleet || !TRAFFIC || !groups.traffic.children.length || !groups.trafficFar.children.length) return;
        const n = TRAFFIC.cars.length, colour = new THREE.Color();
        const instance = (key: string) => (groups[key].children as THREE.Mesh[]).flatMap(m => ((m.userData.axles as ReturnType<typeof axles> | undefined) ?? [{ geometry: m.geometry, y: 0 }]).map(({ geometry, y }) => {
            const im = new THREE.InstancedMesh(geometry, m.material, n);
            im.userData.axle = y;
            im.frustumCulled = false; im.castShadow = m.castShadow; im.receiveShadow = true; im.userData.vid = 'fleet'; im.userData.group = 'traffic';
            for (let k = 0; k < n; k++) im.setMatrixAt(k, ZERO);
            if (/^Sedan paint \| instanced/.test((m.material as THREE.Material).name))
                TRAFFIC.cars.forEach((c, k) => im.setColorAt(k, colour.setRGB(TRAFFIC.paints[c[4]][0], TRAFFIC.paints[c[4]][1], TRAFFIC.paints[c[4]][2])));
            return im;
        }));
        fleet = { near: instance('traffic'), far: instance('trafficFar') };
        const holder = new THREE.Group(); [...fleet.near, ...fleet.far].forEach(im => holder.add(im));   // ARS-112: compile first, as for the trails
        void Promise.all([renderer.compileAsync(holder, camera, scene), compileShadowDepth([...fleet.near, ...fleet.far])]).then(() => { lateReady.fleet = true; });
        [...fleet.near, ...fleet.far].forEach(im => world.add(settle(im))); castersChanged();
    };
    /** Drive the boulevard traffic: two lanes, a car per instance, wrapping at the boulevard's ends (the far end is behind the opening
     *  camera, the near end at Kingdom Centre's canopy); the near copy within TRAFFIC.near metres of the camera, the far copy beyond.
     *  ARS-216 (owner 2026-12-21: "review every car path as it intersect with each others and some of them hidden then appeared in buggy
     *  look"): a car used to vanish while it was within 6 m of ours, so the cars overtaking ours in the next lane blinked out beside it and
     *  the ones crossing its turn went through it and popped back. Now every car keeps its own place and speed: it brakes for the car ahead
     *  in its lane and for ours where ours stands in or crosses its lane, waits, and drives on; a car in the next lane simply passes.
     *  Only a car that ours would still touch (a jump of the scroll onto it) is left out for that moment. Positions in Blender space. */
    const trafficShadow: number[] = [];   // ARS-122 W1: car, copy (near/far) and position of each traffic car within reach of the sun's shadow box
    const HALF_L = 2.35, HALF_W = 0.95, GAP = 2.5, BRAKE = 4.5, PULL = 2.5;   // metres; braking and pulling away in m/s²
    let lane: { u: number; v: number }[] | null = null, laneTime = 0;   // u: metres along the car's own direction from its lane's start
    const drive = (frame: number, time: number) => {
        makeFleet();
        if (!fleet || !TRAFFIC) return false;
        const on = !inGarage(frame);
        for (const im of [...fleet.near, ...fleet.far]) im.visible = on;
        if (!on) return false;
        const [y0, y1] = TRAFFIC.span, L = y1 - y0, cx = camera.position.x, cy = -camera.position.z, cz = camera.position.y;
        const speed = (dir: number) => TRAFFIC.speed[dir > 0 ? 0 : 1];
        const toU = (y: number, dir: number) => dir > 0 ? y - y0 : y1 - y, toY = (u: number, dir: number) => dir > 0 ? y0 + u : y1 - u;
        const wrap = (u: number) => ((u % L) + L) % L;
        if (!lane) lane = TRAFFIC.cars.map(([, y, , dir]) => ({ u: wrap(toU(y, dir) + speed(dir) * time), v: speed(dir) }));   // the old timetable
        const dt = Math.min(0.1, Math.max(0, time - laneTime)); laneTime = time;
        // our car's reach across a lane (x) and along it (y), from its heading
        const ex = Math.abs(carBl.c) * HALF_W + Math.abs(carBl.s) * HALF_L, ey = Math.abs(carBl.s) * HALF_W + Math.abs(carBl.c) * HALF_L;
        const cars = TRAFFIC.cars;
        const next = cars.map(([x, , , dir], k) => {
            const me = lane![k];
            let room = Infinity;   // metres this car may still go
            cars.forEach(([x2, , , dir2], j) => { if (j !== k && x2 === x && dir2 === dir) room = Math.min(room, wrap(lane![j].u - me.u) - 2 * HALF_L - GAP); });
            if (Math.abs(carBl.x - x) < ex + HALF_W + 0.4) {   // ours stands in or crosses this lane
                const ahead = wrap(toU(carBl.y, dir) - me.u);
                if (ahead < L / 2) room = Math.min(room, ahead - ey - HALF_L - GAP);
            }
            const free = Math.max(0, room);
            const v = Math.min(speed(dir), me.v + PULL * dt, Math.sqrt(2 * BRAKE * free));
            return { u: wrap(me.u + Math.min(v * dt, free)), v };
        });
        lane = next;
        trafficShadow.length = 0;
        cars.forEach(([x, , z, dir], k) => {
            const yy = toY(lane![k].u, dir);
            const touching = Math.abs(carBl.x - x) < ex + HALF_W && Math.abs(carBl.y - yy) < ey + HALF_L;
            const clear = !touching, near = Math.hypot(x - cx, yy - cy, z - cz) < TRAFFIC.near;
            tm.makeRotationZ(dir > 0 ? Math.PI : 0).setPosition(x, yy, z);
            // wheels roll with the road covered: the sedan's front is its -Y, so forward rolling is a positive turn about X
            const turn = (lane![k].u / 0.315 + k) % (Math.PI * 2);
            for (const [im, shown] of [...fleet!.near.map(m => [m, clear && near] as const), ...fleet!.far.map(m => [m, clear && !near] as const)]) {
                const y = im.userData.axle as number;
                if (!shown) im.setMatrixAt(k, ZERO);
                else if (!y) im.setMatrixAt(k, tm);
                else im.setMatrixAt(k, wm.makeTranslation(0, y, AXLE_Z).multiply(rx.makeRotationX(turn)).multiply(back.makeTranslation(0, -y, -AXLE_Z)).premultiply(tm));
            }
            // the shadow box is 18 x 18 m around our car and reaches 30 m towards the sun and 30 m away from it (sun.shadow.camera):
            // a car centred further than 40 m from ours cannot touch it
            if (clear && Math.hypot(x - carPos.x, yy + carPos.z, z - carPos.y) < 40) trafficShadow.push(k * 2 + (near ? 1 : 0), yy);
        });
        for (const im of [...fleet.near, ...fleet.far]) im.instanceMatrix.needsUpdate = true;
        return true;
    };
    let cull: { hide(frame: number): number; restore(): void } | null = null, culled = 0;
    // ARS-174: `steamTime` is the steam's own clock, for a film recorder that holds the world's clock (traffic, trails and pulses held as in
    // ARSANN Studio) but must let the steam's jets switch on and off with the frames (their easing runs on elapsed time). Live: the same clock.
    const render = (frame: number, time = performance.now() / 1000, steamTime = time) => {
        if (town && !frozen) town.update(frame, frame < lastFrame);   // §50.6: what this frame sees is built before it is drawn
        if (Math.abs(frame - lastFrame) > 0.01) movedAt = performance.now();
        lastFrame = frame; apply(frame); makeTrails(); if (!frozen) trafficLive = drive(frame, time);
        carAudio.frame = frame; carAudio.speed = speeds[Math.min(last, Math.max(0, Math.round(frame)))] ?? 0; carAudio.gap = camera.position.distanceTo(carPos); carAudio.height = camera.position.y; carAudio.garage = inGarage(frame) ? 1 : 0; carAudio.ready = true;
        renderer.getDrawingBufferSize(buffer);
        if (!frozen) {
            trailsLive = trails ? trails.update(frame, time, buffer.x, buffer.y, renderer.getPixelRatio()) : false;
            steamLive = steam ? steam.update(frame, steamTime, buffer.y, camera.fov) : false;
        }
        setClears(frame);
        // ARS-199: ARSANN Studio's look controls (production defaults: fog on, factor 1, night and dusk as the film)
        scene.fog = overrides.carFog ? fogDay : null; exposure();
        if (digital) {
            setNight(overrides.carNight >= 0 ? overrides.carNight : nightAt(frame), overrides.carDusk >= 0 ? overrides.carDusk : duskAt(frame));
            if (dome.visible) dome.position.copy(camera.position);
            if (duskDome.visible) duskDome.position.copy(camera.position);
            const f = frame - digital.from;
            if (dataLayer && !frozen) dataLive = dataLayer.update(sstep((f - 150) / 100), sstep((f - 195) / 70), day(frame) ? 0 : sstep((f - 140) / 25), time, buffer.x, buffer.y, renderer.getPixelRatio(),
                app ? sstep((frame - app.from - 40) / 30) : 0, chosen);
            if (dataLayer && day(frame)) { dataLayer.group.visible = false; dataLive = false; }   // also while the studio clock is frozen
        }
        if (trails) trails.group.visible = lateReady.trails;
        if (fleet && !lateReady.fleet) for (const im of [...fleet.near, ...fleet.far]) im.visible = false;
        culled = cull ? cull.hide(frame) : 0;   // ARS-120 item 5 (proof of concept, ?p1=+pvs): pieces that cannot be seen from this film frame
        if (town && !townPortraitAsked && camera.aspect <= 1) { townPortraitAsked = true; void fetchTable(asset('/data/pvs-car-portrait.json')).then(t => { if (t) town?.setPortrait(t); }); }
        culled += town?.hide(frame, camera.aspect) ?? 0;   // §50.6: the same for the town's built batches
        renderer.render(scene, camera);
        fxaa?.apply();
        cull?.restore(); town?.restore();
    };
    /** true while light trails or the boulevard traffic are on screen: they move on their own, so the page keeps drawing */
    const animating = () => trailsLive || trafficLive || steamLive || dataLive;
    const tBuilt = performance.now();
    resize(canvas.clientWidth || 1280, canvas.clientHeight || 720);
    apply(0);
    await show();
    gfx.setPhase('car:compile');
    await compileStandIns(scene, camera, null, 'compile scene');
    gfx.setPhase('car:stages');
    let tc = 0;
    const tCompiled = performance.now();
    const timings = { fetchMs: Math.round(tFetched - t0), buildMs: Math.round(tBuilt - tFetched), compileMs: Math.round(tCompiled - tBuilt), firstViewMs: Math.round(tCompiled - t0), fullMs: 0,
        get buildCpuMs() { return Object.fromEntries(Object.entries(buildCpu).map(([k, v]) => [k, Math.round(v)])); }, get bakeDigest() { return bakeDigest.toString(16); } };
    let lastFrame = 0, movedAt = 0, frozen = false;   // frozen: ARS-112 mirror capture in progress
    let stagesDone = false, warmedAll = () => {}, stagesBuilt = () => {};
    const stages = new Promise<void>(r => { stagesBuilt = r; });
    const warmDone = new Promise<void>(r => { warmedAll = r; });
    const complete = (async () => {
        for (const stage of [2, 3]) {
            const bytes = await pack(`s${stage}.bin.gz`);
            signal.throwIfAborted();
            await build(await decodeStageAsync(data, stage, bytes, feature('workerbuild')), stage);
            tc = performance.now(); apply(lastFrame); slow('apply', tc);
            await show(true);
            onStage?.(stage);
        }
        timings.fullMs = Math.round(performance.now() - t0);
        await kitReady;   // phone tuning: the kit's meshes are in before the warm-up may finish
        if (town) await town.verify(scene, data.frames.length, rest);   // §50.6: the table must match, stand-ins included; else the whole town now
        stagesDone = true; stagesBuilt();   // ARS-125: every piece exists now (the visibility table can apply)   // ARS-111: until now the warm-up must keep going (it used to stop for good if it caught up before stage 2 arrived)
        await breathe();
        if (perf.on('reflect') && materials.some((m: any) => mirrorNames.test(m.name))) {
            gfx.setPhase('car:mirrors');
            // ARS-111: the capture used to stall the page 0.35 s (desktop) because it was the first draw in a cube render target: every
            // material compiled again (a render target has no tone mapping, so the programs differ) and the whole city uploaded in one task.
            // Now it waits until the warm-up has uploaded the city, and the render-target programs are compiled in parallel first.
            const tWait = performance.now();
            const waited = await Promise.race([warmDone.then(() => 'warm'), new Promise(r => setTimeout(() => r('timeout'), 15000))]);
            performance.measure(`car:mirror wait ${waited}`, { start: tWait - 41, end: performance.now() });   // (phone probe, 2026-12-22)
            // Phone tuning (2026-12-22, ?p3=-mirroridle: off). The first capture face links every material's render-target program (~40) in
            // one go: on a phone without parallel compiling (vivo) 1.4-1.6 s, wherever the warm-up ended (Scenes 06-08). Linked a few per
            // frame they cost 3.3 s in all, so the batch stays; it waits until the story has stood still for 1.5 s (a visitor reading, not
            // scrolling). The mirrors keep their plain glass until then.
            if (feature('mirroridle')) { const tIdle = performance.now();
                while (performance.now() - movedAt < 1500) { await new Promise(r => setTimeout(r, 250)); signal.throwIfAborted(); }
                performance.measure('car:mirror wait still', { start: tIdle - 41, end: performance.now() }); }
            signal.throwIfAborted();
            const make = () => new THREE.WebGLCubeRenderTarget(512, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
            // ARS-112: one cube face per task (the six faces were 80-120 ms in one go on a phone). Between faces the page may draw a film
            // frame, so each face sets the capture frame again and puts the film frame back after it.
            const capture = async (frame: number, rt = make()) => {
                const cam = new THREE.CubeCamera(0.05, 900, rt), faces = cam.children as THREE.Camera[];
                if (cam.coordinateSystem !== renderer.coordinateSystem) { cam.coordinateSystem = renderer.coordinateSystem; cam.updateCoordinateSystem(); }
                const auto = rt.texture.mipmapsAutoUpdate;
                frozen = true;   // the film still draws between faces, but its traffic, light trails and steam hold still until the last face
                rt.texture.mipmapsAutoUpdate = false;
                for (let f = 0; f < 6; f++) {
                    const t = performance.now();
                    if (f === 5) rt.texture.mipmapsAutoUpdate = auto;   // the last face makes the mipmaps, as CubeCamera.update() does
                    apply(frame); cam.position.copy(carPos).add(new THREE.Vector3(0, 1.05, 0));
                    const nightWas = nightNow, duskWas = duskNow, layerWas = dataLayer?.group.visible ?? false;   // ARS-143: the mirrors always capture the day
                    setNight(0, 0); if (dataLayer) dataLayer.group.visible = false;
                    groups.car.visible = false; neon.visible = false; scene.add(cam); scene.updateMatrixWorld();
                    const before = renderer.getRenderTarget(), face = renderer.getActiveCubeFace(), level = renderer.getActiveMipmapLevel();
                    renderer.setRenderTarget(rt, f); renderer.render(scene, faces[f]); renderer.setRenderTarget(before, face, level);
                    scene.remove(cam); groups.car.visible = true; setNight(nightWas, duskWas); if (dataLayer) dataLayer.group.visible = layerWas; apply(lastFrame);
                    slow(`mirror face ${f}`, t);
                    await breathe(); signal.throwIfAborted();
                }
                rt.texture.needsPMREMUpdate = true; frozen = false;
                return rt;
            };
            const road = make();
            await compileStandIns(scene, new THREE.PerspectiveCamera(90, 1, 0.05, 900), road, 'compile cube');
            mirrorRoad = await capture(40, road);
            // ARS-143: captured at the drive's last frame as before Scene 12 existed (the night scene is appended after it), so the mirrors of
            // Scenes 04-11 keep exactly the picture they had; capturing Scene 12's last frame changed 46 pixels of a parked car's mirror in 07
            mirrorGarage = await capture(digital ? digital.from - 1 : last);
            // mirror glass samples the captured place directly (sharp, unlit), slightly darker than a perfect mirror
            const glass = new Map<THREE.Material, THREE.MeshBasicMaterial>();
            scene.traverse(o => {
                const mesh = o as THREE.Mesh;
                if (!mesh.isMesh || Array.isArray(mesh.material) || !mirrorNames.test(mesh.material.name)) return;
                if (!glass.has(mesh.material)) {
                    const g = new THREE.MeshBasicMaterial({ envMap: mirrorRoad!.texture, color: new THREE.Color(0.78, 0.8, 0.82), combine: THREE.MultiplyOperation, side: THREE.DoubleSide, fog: false });
                    g.name = mesh.material.name; glass.set(mesh.material, g); mirrors.push(g); materials.push(g);
                }
                mesh.material = glass.get(mesh.material)!;
            });
            await compileStandIns(scene, camera, null, 'compile mirrors');
            apply(lastFrame);
            onStage?.(4);
        }
        pacer = null; gfx.setPhase('car:live');   // ARS-161/162: the build is done
    })();
    // ---- GPU warm-up (ARS-095). three uploads a mesh's buffers and a texture the first time the camera draws them, so the first car frame
    // after the desert paid for ~600 geometries at once (about 1 s on an M2, several seconds on a phone) and the garage for ~100 more as the
    // car passed the barrier. warmStep() uploads a few meshes per call through a 1-pixel scissor, on a layer only a warm-up camera sees,
    // while the car canvas is still hidden; nothing about the look changes, the work just moves out of the film's frames.
    const WARM = 31, warmed = new WeakSet<THREE.Object3D>(), warmCam = camera.clone(), texQueue = [groundMap, ...textures];
    warmCam.layers.set(WARM);
    scene.traverse(o => { if ((o as THREE.Light).isLight) o.layers.enable(WARM); });   // same lights, so the same shader programs
    let caught = false;   // ARS-111: everything loaded so far is on the GPU (the page shows the live canvas only from then on)
    const warmStep = (perCall = small ? 16 : 48) => {   // ARS-112: 16 on phones (48 was a 60-90 ms step)
        const tw = performance.now();
        try { return warmChunk(perCall); } finally { slow('warm step', tw); }
    };
    // ARS-122 W7 (?p3=-rtwarm: off): the mirror captures draw the city into a cube render target, where every material, and the sky
    // background, has a second program (no tone mapping, linear output). 'compile cube' links the materials' ones, but a phone without
    // parallel compiling waits for all of them at their first use: inside the first capture face, after the car is on screen (vivo: an
    // 0.85 s frame; the sky's program, which no compile covers, waited 0.66 s). With mirrors to capture, the warm-up makes a second pass
    // after the first: the same chunks drawn into a 1x1 target, so each of those programs is used, and waited for, in the small step
    // that links it. The first pass alone still decides when the car may show (caught); the captures wait for both (warmDone).
    const rtWarm = feature('rtwarm') && perf.on('reflect') && materials.some((m: any) => mirrorNames.test(m.name));
    const warmedRT = new WeakSet<THREE.Object3D>();
    let warmTarget: THREE.WebGLRenderTarget | null = null;
    const pick = (done: WeakSet<THREE.Object3D>, perCall: number) => {
        const chunk: THREE.Mesh[] = [];
        scene.traverse(o => { if (chunk.length < perCall && (o as THREE.Mesh).isMesh && !done.has(o)) chunk.push(o as THREE.Mesh); });
        return chunk;
    };
    const warmChunk = (perCall: number) => {
        if (texQueue.length) { caught = false; renderer.initTexture(texQueue.shift()!); return false; }   // ARS-111: one texture per step, on its own (4 at once plus meshes was a 0.35 s step on a phone)
        let chunk = pick(warmed, perCall), target: THREE.WebGLRenderTarget | null = null;
        if (chunk.length) caught = false;
        else {
            caught = true;
            if (rtWarm) chunk = pick(warmedRT, perCall);
            if (!chunk.length) { const done = stagesDone; if (done) { warmedAll(); warmTarget?.dispose(); warmTarget = null; } return done; }
            target = warmTarget ??= new THREE.WebGLRenderTarget(1, 1);
        }
        const saved = chunk.map(m => [m.visible, m.frustumCulled] as const);
        const hidden: THREE.Object3D[] = [];   // a hidden parent (e.g. a later scene's group) would hide the chunk too
        for (const m of chunk) { (target ? warmedRT : warmed).add(m); m.layers.enable(WARM); m.visible = true; m.frustumCulled = false;
            for (let p = m.parent; p; p = p.parent) if (!p.visible) { hidden.push(p); p.visible = true; } }
        const shadows = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false;
        const before = renderer.getRenderTarget();
        if (target) renderer.setRenderTarget(target); else { renderer.setScissorTest(true); renderer.setScissor(0, 0, 1, 1); }
        try { renderer.render(scene, warmCam); }
        finally {
            if (target) renderer.setRenderTarget(before); else renderer.setScissorTest(false);
            renderer.shadowMap.autoUpdate = shadows;
            chunk.forEach((m, i) => { m.layers.disable(WARM); [m.visible, m.frustumCulled] = saved[i]; });
            hidden.forEach(p => { p.visible = false; });
        }
        return false;
    };
    // ARS-122 W1 (?p3=-shadowidle: off). Only our car, its wheels, the barrier and the traffic cast shadows (the street's are baked), and the
    // map does not depend on the viewing camera. So it is drawn again only when the sun or a caster moved, appeared or disappeared, not in
    // every frame (vivo: 2.2-3.7 ms each): checked just before every draw of the scene (after the matrices, before the shadow pass).
    // The warm-up never redraws it (its camera sees one layer only); the mirror captures do when their frame or the hidden car differs.
    // checks run just before every draw of the scene (after the matrices, before the culling and the shadow pass), for that draw's camera
    const beforeDraw: ((cam: THREE.Camera) => void)[] = [];
    scene.onBeforeRender = (_r, _s, cam) => { for (const f of beforeDraw) f(cam); };
    if (CELLCULL) beforeDraw.push(cam => { if (cam !== warmCam) cullCellsFor(cam); });
    if (INSTMERGE) beforeDraw.push(cam => { if (cam !== warmCam && merges.length) fillMerges(cam); });   // after the cells: it reads their visibility
    if (statics !== world) {
        const shadowPass = renderer.shadowMap.render;
        renderer.shadowMap.render = function (this: THREE.WebGLShadowMap, ...a: Parameters<THREE.WebGLShadowMap['render']>) {
            statics.visible = false; try { shadowPass.apply(this, a); } finally { statics.visible = true; } };
    }
    if (feature('shadowidle')) {
        renderer.shadowMap.autoUpdate = false;
        let casters: THREE.Object3D[] | null = null;
        const snap: number[] = [];
        castersChanged = () => { casters = null; };
        const shown = (o: THREE.Object3D | null) => { for (; o; o = o.parent) if (!o.visible) return 0; return 1; };
        beforeDraw.push(cam => {
            if (cam === warmCam) return;
            if (!casters) { const list: THREE.Object3D[] = []; scene.traverse(o => { if ((o as THREE.Mesh).castShadow) list.push(o); }); casters = list; snap.length = 0; }
            let k = 0, moved = false;
            const put = (v: number) => { if (snap[k] !== v) { snap[k] = v; moved = true; } k++; };
            for (const e of sun.matrixWorld.elements) put(e);
            for (const e of sun.target.matrixWorld.elements) put(e);
            for (const o of casters) { put(shown(o)); for (const e of o.matrixWorld.elements) put(e); if (o.userData.vid !== 'fleet') put((o as THREE.InstancedMesh).instanceMatrix?.version ?? 0); }
            put(trafficShadow.length); for (const v of trafficShadow) put(v);   // traffic: only the cars that can reach the shadow box
            if (snap.length !== k) { snap.length = k; moved = true; }
            if (moved) renderer.shadowMap.needsUpdate = true;
        });
    }
    const dispose = () => {
        pacer = null; library.forEach(h => h.detach()); plates.dispose(); town?.dispose();
        scene.traverse(o => { if (o instanceof THREE.InstancedMesh)
            o.dispose(); });
        geometries.forEach(g => g.dispose());
        materials.forEach(m => m.dispose());
        textures.forEach(t => t.dispose());
        skyTex.dispose(); groundMap.dispose(); trails?.dispose(); steam?.dispose(); dataLayer?.dispose(); mirrorRoad?.dispose(); mirrorGarage?.dispose();
        env.dispose();
        depthMats.forEach(m => m.dispose());   // kept until now: disposing them would release the shadow programs they compiled
        sun.shadow.map?.dispose();
        fxaa?.dispose(); renderer.dispose();
        renderer.forceContextLoss();
    };
    return { renderer, scene, camera, render, animating, resize, labels, dispose, warmStep, caughtUp: () => caught, frames: carFrames, total: data.frames.length, segments, timings, complete, stages, lastFrame: () => lastFrame,
        /** ARS-120 item 5: visibility table along the film (lib/scene04/pvs.ts); null = off */
        setCull: (c: typeof cull) => { cull = c; }, culled: () => culled,
        /** §50.6: the town by area (null: built whole, as before) */
        town: () => town?.stats() ?? null, kit: () => kit?.stats ?? null };
}
