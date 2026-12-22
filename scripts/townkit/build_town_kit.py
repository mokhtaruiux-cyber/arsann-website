# Master plan §50 (owner, 2026-12-21: "make them yourself"; "add details and materials not look dummy shapes"): the first real buildings
# for the town along the route, built from code in a NEW Blender file of its own (no existing .blend is opened, linked or changed).
# Three Riyadh types in height variants, each sized from the stand-in houses they replace
# (docs/audit/2026-12-21-buildings/harness/route-houses.mjs):
#   villa  (8.6 x 8.6 m)  V1 / V2 / V3        1-3 floors: Najdi crenellations and corner towers, a frieze of triangular vents, framed
#                                             windows with mullions and triangle lintels, grilles on the ground floor, a double wooden
#                                             door up two steps, split AC units, downpipes, roof stair room, tank, dish, solar heater
#   block  (18 x 18 m)    A1 / A2 / A3 / A4   stone-clad shop floor with columns, awnings and lit signs, balconies with balusters, floor
#                                             bands, AC units, a side entrance, roof rooms, tanks and dishes
#   midrise(18 x 18 m)    M5 / M6             as the block with wooden mashrabiya lattices, vertical fins, a set-back top floor with a
#                                             pergola terrace
# Shading baked as vertex colours (COLOR_0: darker at the ground, under ledges and on the undersides), so no extra lights or passes.
# Each variant is one object (its base centred on the origin, front facing -Y), one material slot per K material; the website puts the
# library's surfaces on them (lib/materials/carLook.ts: travertine walls and trim, concrete, oak, metal). Budget §50.3: ≤ 5 k triangles.
#   Blender -b --factory-startup --python scripts/townkit/build_town_kit.py -- <out.blend> <out.glb>
import bpy, bmesh, math, sys

args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT_BLEND, OUT_GLB = args[0], args[1]

MATS = {   # name: (base colour, roughness, metallic, emission)  (preview colours: the website sets its own and the library maps)
    'K wall': ((0.74, 0.66, 0.54), 0.88, 0, None), 'K trim': ((0.8, 0.74, 0.62), 0.85, 0, None), 'K stone': ((0.55, 0.47, 0.37), 0.9, 0, None),
    'K glass': ((0.02, 0.03, 0.045), 0.08, 0.7, None), 'K glass lit': ((0.1, 0.06, 0.02), 0.5, 0, (1.0, 0.55, 0.2)),
    'K wood': ((0.25, 0.14, 0.07), 0.7, 0, None), 'K metal': ((0.3, 0.29, 0.27), 0.45, 0.6, None), 'K tank': ((0.72, 0.7, 0.64), 0.55, 0, None),
    'K roof': ((0.5, 0.44, 0.36), 0.95, 0, None), 'K dark': ((0.05, 0.045, 0.04), 0.9, 0, None), 'K sign': ((0.06, 0.05, 0.04), 0.4, 0, (1.0, 0.85, 0.6)),
}
ORDER = list(MATS)
bpy.ops.wm.read_factory_settings(use_empty=True)
for n, (c, r, m, e) in MATS.items():
    mat = bpy.data.materials.new(n); mat.use_nodes = True; b = mat.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*c, 1); b.inputs['Roughness'].default_value = r; b.inputs['Metallic'].default_value = m
    if e: b.inputs['Emission Color'].default_value = (*e, 1); b.inputs['Emission Strength'].default_value = 3.5

SKIP = {(0, -1): '+y', (0, 1): '-y', (1, 0): '-x', (-1, 0): '+x'}   # the face of a façade box that lies against the wall

class Mesh:
    def __init__(s): s.bm = bmesh.new()
    def quad(s, pts, mat):
        f = s.bm.faces.new([s.bm.verts.new(p) for p in pts]); f.material_index = ORDER.index(mat)
    def box(s, x0, y0, z0, x1, y1, z1, mat, skip=None, top=True):
        p = lambda x, y, z: (x, y, z)
        if top: s.quad([p(x0, y0, z1), p(x1, y0, z1), p(x1, y1, z1), p(x0, y1, z1)], mat)
        if skip != '-y': s.quad([p(x0, y0, z0), p(x1, y0, z0), p(x1, y0, z1), p(x0, y0, z1)], mat)
        if skip != '+y': s.quad([p(x1, y1, z0), p(x0, y1, z0), p(x0, y1, z1), p(x1, y1, z1)], mat)
        if skip != '-x': s.quad([p(x0, y1, z0), p(x0, y0, z0), p(x0, y0, z1), p(x0, y1, z1)], mat)
        if skip != '+x': s.quad([p(x1, y0, z0), p(x1, y1, z0), p(x1, y1, z1), p(x1, y0, z1)], mat)
    def under(s, x0, y0, z, x1, y1, mat):   # the underside of a slab or canopy (seen from the street below)
        s.quad([(x0, y1, z), (x1, y1, z), (x1, y0, z), (x0, y0, z)], mat)
    def prism(s, a, b, z0, h, mat, t=0.14):   # a triangular merlon from point a to b (2D, on the wall line), thickness 2t
        (ax, ay), (bx, by) = a, b; dx, dy = bx - ax, by - ay; L = math.hypot(dx, dy); nx, ny = -dy / L * t, dx / L * t
        mx, my = (ax + bx) / 2, (ay + by) / 2
        A0, B0, T0 = (ax + nx, ay + ny, z0), (bx + nx, by + ny, z0), (mx + nx, my + ny, z0 + h)
        A1, B1, T1 = (ax - nx, ay - ny, z0), (bx - nx, by - ny, z0), (mx - nx, my - ny, z0 + h)
        s.quad([T0, B0, A0], mat); s.quad([T1, A1, B1], mat); s.quad([T1, T0, A0, A1], mat); s.quad([T0, T1, B1, B0], mat)
    def tri(s, pts, mat): s.quad(pts, mat)
    def cyl(s, cx, cy, z0, r, h, mat, n=8, cap=True):
        ring = lambda z: [(cx + r * math.cos(2 * math.pi * i / n), cy + r * math.sin(2 * math.pi * i / n), z) for i in range(n)]
        lo, hi = ring(z0), ring(z0 + h)
        for i in range(n): j = (i + 1) % n; s.quad([lo[i], lo[j], hi[j], hi[i]], mat)
        if cap: s.quad(hi, mat)

def side_frames(W, D):
    """the four façades: (origin on the wall, along-wall unit, outward normal, length); front = -Y"""
    return [((-W / 2, -D / 2), (1, 0), (0, -1), W), ((W / 2, D / 2), (-1, 0), (0, 1), W),
            ((W / 2, -D / 2), (0, 1), (1, 0), D), ((-W / 2, D / 2), (0, -1), (-1, 0), D)]

def at(o, u, n, t, out):   # a point on a façade: t along it, `out` metres out from the wall
    return (o[0] + u[0] * t + n[0] * out, o[1] + u[1] * t + n[1] * out)

def wbox(m, o, u, n, t0, t1, z0, z1, out0, out1, mat, top=True):   # a box laid on a façade (its wall side left out when it touches)
    a, b = at(o, u, n, t0, out0), at(o, u, n, t1, out1)
    m.box(min(a[0], b[0]), min(a[1], b[1]), z0, max(a[0], b[0]), max(a[1], b[1]), z1, mat, skip=SKIP[n] if out0 <= 0.001 else None, top=top)

def face(m, o, u, n, t0, t1, z0, z1, out, mat):   # a flat panel on a façade, facing out
    a, b = at(o, u, n, t0, out), at(o, u, n, t1, out)
    m.quad([(a[0], a[1], z0), (b[0], b[1], z0), (b[0], b[1], z1), (a[0], a[1], z1)], mat)

def ftri(m, o, u, n, t0, t1, z0, h, out, mat):   # a triangle on a façade, point up
    a, b, c = at(o, u, n, t0, out), at(o, u, n, t1, out), at(o, u, n, (t0 + t1) / 2, out)
    m.tri([(a[0], a[1], z0), (b[0], b[1], z0), (c[0], c[1], z0 + h)], mat)

def window(m, o, u, n, t, z, w, h, lit, najdi=False, grille=False, mullion=True):
    """glass on the wall face in a frame 0.2 m proud (the reveal), a deeper sill, a mullion; Najdi: a triangle relief over the lintel"""
    face(m, o, u, n, t - w / 2, t + w / 2, z, z + h, 0.02, 'K glass lit' if lit else 'K glass')
    f = 0.13
    wbox(m, o, u, n, t - w / 2 - f, t + w / 2 + f, z + h, z + h + f, 0, 0.2, 'K trim')        # lintel
    wbox(m, o, u, n, t - w / 2 - f - 0.04, t + w / 2 + f + 0.04, z - f, z, 0, 0.27, 'K trim')   # sill
    wbox(m, o, u, n, t - w / 2 - f, t - w / 2, z, z + h, 0, 0.2, 'K trim', top=False)       # jambs
    wbox(m, o, u, n, t + w / 2, t + w / 2 + f, z, z + h, 0, 0.2, 'K trim', top=False)
    if mullion: wbox(m, o, u, n, t - 0.03, t + 0.03, z, z + h, 0, 0.07, 'K dark', top=False)
    if najdi: ftri(m, o, u, n, t - w / 2, t + w / 2, z + h + f + 0.06, 0.4, 0.05, 'K trim')
    if grille:
        for k in (1, 2, 3, 4): wbox(m, o, u, n, t - w / 2 + k * w / 5 - 0.02, t - w / 2 + k * w / 5 + 0.02, z, z + h, 0.12, 0.16, 'K metal', top=False)
        wbox(m, o, u, n, t - w / 2, t + w / 2, z + h * 0.5 - 0.02, z + h * 0.5 + 0.02, 0.12, 0.16, 'K metal')

def mashrabiya(m, o, u, n, t, z, w, h):
    """a wooden lattice screen standing off the window: frame, 4 posts, 5 rails, a little hood"""
    x0, x1, z1 = t - w / 2 - 0.1, t + w / 2 + 0.1, z + h + 0.1
    wbox(m, o, u, n, x0, x1, z - 0.25, z - 0.1, 0, 0.55, 'K wood')                                  # base
    wbox(m, o, u, n, x0 - 0.05, x1 + 0.05, z1, z1 + 0.15, 0, 0.62, 'K wood')                        # hood
    for k in range(6): tk = x0 + (x1 - x0) * k / 5; wbox(m, o, u, n, tk - 0.03, tk + 0.03, z - 0.1, z1, 0.45, 0.53, 'K wood', top=False)
    for k in range(5): zk = z + h * (k + 0.5) / 5; wbox(m, o, u, n, x0, x1, zk - 0.025, zk + 0.025, 0.47, 0.51, 'K wood')
    for tk in (x0, x1): wbox(m, o, u, n, tk - 0.04, tk + 0.04, z - 0.1, z1, 0, 0.55, 'K wood', top=False)   # the screen's sides

def ac_unit(m, o, u, n, t, z):   # a split AC unit on brackets, its drain pipe
    wbox(m, o, u, n, t - 0.42, t + 0.42, z, z + 0.58, 0.08, 0.4, 'K tank')
    face(m, o, u, n, t - 0.1, t + 0.32, z + 0.08, z + 0.5, 0.41, 'K dark')                         # the fan grille
    wbox(m, o, u, n, t - 0.35, t - 0.3, z - 0.08, z, 0, 0.4, 'K metal'); wbox(m, o, u, n, t + 0.3, t + 0.35, z - 0.08, z, 0, 0.4, 'K metal')

def downpipe(m, o, u, n, t, z0, z1):
    wbox(m, o, u, n, t - 0.06, t + 0.06, z0, z1, 0.03, 0.15, 'K metal', top=False)
    wbox(m, o, u, n, t - 0.15, t + 0.15, z1 - 0.1, z1, 0.0, 0.22, 'K metal')

def lit_at(i, j, k):   # a fixed pattern of lit windows (about one in four)
    return ((i * 7 + j * 13 + k * 5) % 9) in (0, 4)

def parapet(m, W, D, z, h, crenel, step=0.9, towers=False, frieze=False):
    for si, (o, u, n, L) in enumerate(side_frames(W, D)):
        wbox(m, o, u, n, 0, L, z, z + h, -0.22, 0, 'K wall')
        wbox(m, o, u, n, -0.05, L + 0.05, z + h, z + h + 0.08, -0.26, 0.04, 'K trim')               # coping
        wbox(m, o, u, n, -0.05, L + 0.05, z - 0.18, z, 0, 0.12, 'K trim')                            # cornice under the parapet
        if frieze:   # the Najdi row of small triangular vents, dark, in a band
            k = max(3, int(L / 0.55)); s = L / k
            for i in range(1, k - 1): ftri(m, o, u, n, i * s + 0.08, (i + 1) * s - 0.08, z + 0.2, 0.32, 0.015, 'K dark')
        if crenel:
            k = max(2, int(L / step)); s = L / k
            for i in range(k):
                if towers and (i == 0 or i == k - 1): continue
                a, b = at(o, u, n, i * s + 0.08, -0.11), at(o, u, n, (i + 1) * s - 0.08, -0.11)
                m.prism(a, b, z + h + 0.08, 0.55, 'K wall')
    if towers:   # raised corner posts with stepped caps
        for (x, y) in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
            cx, cy = x * (W / 2 - 0.3), y * (D / 2 - 0.3)
            m.box(cx - 0.42, cy - 0.42, z, cx + 0.42, cy + 0.42, z + h + 0.75, 'K wall')
            m.box(cx - 0.48, cy - 0.48, z + h + 0.75, cx + 0.48, cy + 0.48, z + h + 0.85, 'K trim')
            m.prism((cx - 0.32, cy), (cx + 0.32, cy), z + h + 0.85, 0.4, 'K wall', t=0.32)

def roof(m, W, D, z, rooms, tanks, acs, dishes=(), solar=()):
    m.box(-W / 2 + 0.22, -D / 2 + 0.22, z - 0.05, W / 2 - 0.22, D / 2 - 0.22, z + 0.02, 'K roof')
    for (cx, cy, w, d) in rooms:
        m.box(cx - w / 2, cy - d / 2, z, cx + w / 2, cy + d / 2, z + 2.6, 'K wall')
        m.box(cx - w / 2 - 0.12, cy - d / 2 - 0.12, z + 2.6, cx + w / 2 + 0.12, cy + d / 2 + 0.12, z + 2.78, 'K trim')
        m.under(cx - w / 2 - 0.12, cy - d / 2 - 0.12, z + 2.6, cx + w / 2 + 0.12, cy + d / 2 + 0.12, 'K trim')
        m.box(cx - 0.45, cy - d / 2 - 0.05, z + 0.02, cx + 0.45, cy - d / 2 + 0.01, z + 2.1, 'K wood')          # door
        m.box(cx - 0.55, cy - d / 2 - 0.08, z + 2.1, cx + 0.55, cy - d / 2 + 0.01, z + 2.22, 'K trim')
        m.box(cx + w / 2 - 0.02, cy - 0.35, z + 1.4, cx + w / 2 + 0.03, cy + 0.35, z + 2.0, 'K glass')         # a small window
    for (cx, cy, zz) in tanks:
        m.cyl(cx, cy, z + zz, 0.68, 1.25, 'K tank', n=10)
        m.cyl(cx, cy, z + zz + 1.25, 0.25, 0.12, 'K metal', n=6)
        if zz == 0:
            for (dx, dy) in ((-0.45, -0.45), (0.45, 0.45)): m.box(cx + dx - 0.05, cy + dy - 0.05, z, cx + dx + 0.05, cy + dy + 0.05, z + 0.05, 'K metal')
    for (cx, cy) in acs:
        m.box(cx - 0.45, cy - 0.32, z, cx + 0.45, cy + 0.32, z + 0.72, 'K tank')
        m.box(cx - 0.3, cy - 0.33, z + 0.12, cx + 0.3, cy - 0.32, z + 0.6, 'K dark', top=False)
    for (cx, cy) in dishes:   # a satellite dish on a short mast, turned south-east
        m.box(cx - 0.04, cy - 0.04, z, cx + 0.04, cy + 0.04, z + 0.9, 'K metal')
        rot = [((cx + 0.33 * math.cos(a)), cy - 0.05 + 0.33 * math.sin(a) * 0.4, z + 0.95 + 0.33 * math.sin(a)) for a in [2 * math.pi * i / 8 for i in range(8)]]
        m.quad(rot, 'K tank'); m.quad(rot[::-1], 'K tank')
    for (cx, cy) in solar:   # a solar water heater: tilted panel on a frame, its tank on top
        m.quad([(cx - 0.9, cy - 0.7, z + 0.35), (cx + 0.9, cy - 0.7, z + 0.35), (cx + 0.9, cy + 0.5, z + 1.25), (cx - 0.9, cy + 0.5, z + 1.25)], 'K glass')
        m.box(cx - 0.9, cy - 0.72, z, cx - 0.84, cy - 0.66, z + 0.35, 'K metal'); m.box(cx + 0.84, cy - 0.72, z, cx + 0.9, cy - 0.66, z + 0.35, 'K metal')
        m.box(cx - 0.9, cy + 0.44, z, cx - 0.84, cy + 0.5, z + 1.25, 'K metal'); m.box(cx + 0.84, cy + 0.44, z, cx + 0.9, cy + 0.5, z + 1.25, 'K metal')
        m.cyl(cx - 0.95, cy + 0.65, z + 1.3, 0.22, 1.9, 'K tank', n=8)   # lying along x: drawn standing, short (reads the same from afar)

def villa(floors):
    W = D = 8.6; FH = 3.3; base = 0.45; m = Mesh()
    top = base + floors * FH
    m.box(-W / 2 - 0.12, -D / 2 - 0.12, 0, W / 2 + 0.12, D / 2 + 0.12, base, 'K stone')
    m.box(-W / 2, -D / 2, base, W / 2, D / 2, top, 'K wall')
    for f in range(1, floors):   # floor bands
        m.box(-W / 2 - 0.08, -D / 2 - 0.08, base + f * FH - 0.12, W / 2 + 0.08, D / 2 + 0.08, base + f * FH + 0.12, 'K trim')
    for si, (o, u, n, L) in enumerate(side_frames(W, D)):
        for f in range(floors):
            z = base + f * FH + 0.95
            for j, t in enumerate((L * 0.27, L * 0.73)):
                if si == 0 and f == 0 and j == 0:   # the front door: double wooden leaves in a stone surround, a canopy, two steps
                    wbox(m, o, u, n, t - 1.05, t + 1.05, base, base + 2.75, 0, 0.22, 'K trim')
                    face(m, o, u, n, t - 0.8, t - 0.02, base, base + 2.45, 0.23, 'K wood'); face(m, o, u, n, t + 0.02, t + 0.8, base, base + 2.45, 0.23, 'K wood')
                    face(m, o, u, n, t - 0.02, t + 0.02, base, base + 2.45, 0.23, 'K dark')
                    wbox(m, o, u, n, t - 1.4, t + 1.4, base + 2.8, base + 2.98, 0, 1.3, 'K trim')
                    for k, dz in enumerate((0.15, 0.3)): wbox(m, o, u, n, t - 1.2 + k * 0.15, t + 1.2 - k * 0.15, 0, dz, 0, 0.9 - k * 0.35, 'K stone')
                    continue
                window(m, o, u, n, t, z, 1.25 if f else 1.05, 1.5, lit_at(si, j, f), najdi=True, grille=(f == 0))
            if si in (2, 3) and f < floors: ac_unit(m, o, u, n, L * 0.5, base + f * FH + 2.35)
        if si == 1: downpipe(m, o, u, n, 0.4, base, top)
    parapet(m, W, D, top, 0.9, True, towers=True, frieze=True)
    roof(m, W, D, top, [(W / 2 - 1.9, D / 2 - 1.9, 2.8, 2.8)], [(W / 2 - 1.9, D / 2 - 1.9, 2.78)], [(-W / 2 + 1.2, D / 2 - 1.0)],
         dishes=[(-W / 2 + 1.4, -D / 2 + 1.5)], solar=[(0.2, -0.6)])
    m.top = top + 0.98
    return m

def block(floors, mid=False):
    W = D = 18.0; GF = 4.2; FH = 3.25; m = Mesh()
    top = GF + floors * FH - (FH if mid else 0)   # the mid-rise's last floor is set back (below)
    m.box(-W / 2, -D / 2, 0, W / 2, D / 2, top, 'K wall')
    m.box(-W / 2 - 0.06, -D / 2 - 0.06, 0, W / 2 + 0.06, D / 2 + 0.06, GF - 0.3, 'K stone', top=False)   # stone-clad shop floor
    for (x, y) in ((-1, -1), (1, -1), (1, 1), (-1, 1)):   # corner piers
        m.box(x * W / 2 - 0.45, y * D / 2 - 0.45, 0, x * W / 2 + 0.45, y * D / 2 + 0.45, top + 0.9, 'K trim' if mid else 'K wall')
    m.box(-W / 2 - 0.18, -D / 2 - 0.18, GF - 0.3, W / 2 + 0.18, D / 2 + 0.18, GF, 'K trim')       # band over the shops
    m.under(-W / 2 - 0.18, -D / 2 - 0.18, GF - 0.3, W / 2 + 0.18, D / 2 + 0.18, 'K trim')
    for f in range(1, floors - (1 if mid else 0)):   # floor bands
        m.box(-W / 2 - 0.07, -D / 2 - 0.07, GF + f * FH - 0.1, W / 2 + 0.07, D / 2 + 0.07, GF + f * FH + 0.1, 'K trim')
    o, u, n, L = side_frames(W, D)[0]
    for k in range(4):   # shop fronts on the street side: glass with a door, columns, an awning, a lit sign
        t0 = 1.0 + k * (L - 2) / 4 + 0.35; t1 = 1.0 + (k + 1) * (L - 2) / 4 - 0.35
        face(m, o, u, n, t0, t1, 0.35, 3.05, 0.08, 'K glass lit' if k % 2 else 'K glass')
        wbox(m, o, u, n, t0, t1, 0.0, 0.35, 0, 0.12, 'K stone')
        for tm in (t0 + (t1 - t0) * 0.33, t0 + (t1 - t0) * 0.66): wbox(m, o, u, n, tm - 0.03, tm + 0.03, 0.35, 3.05, 0.06, 0.12, 'K dark', top=False)
        wbox(m, o, u, n, t0, t1, 3.05, 3.15, 0.06, 0.14, 'K dark')
        wbox(m, o, u, n, t0 - 0.35, t0, 0, GF - 0.3, 0, 0.3, 'K stone')                              # column
        a0, a1 = at(o, u, n, t0, 0.15), at(o, u, n, t1, 0.15); b0, b1 = at(o, u, n, t0, 1.35), at(o, u, n, t1, 1.35)
        m.quad([(a0[0], a0[1], 3.35), (b0[0], b0[1], 2.95), (b1[0], b1[1], 2.95), (a1[0], a1[1], 3.35)][::(1 if True else -1)], 'K wood' if k % 2 else 'K metal')   # awning
        m.quad([(a1[0], a1[1], 3.35), (b1[0], b1[1], 2.95), (b0[0], b0[1], 2.95), (a0[0], a0[1], 3.35)], 'K dark')
        wbox(m, o, u, n, t0 + 0.4, t1 - 0.4, 3.4, 3.8, 0, 0.18, 'K sign')
    wbox(m, o, u, n, 1.0 + 4 * (L - 2) / 4 - 0.35, L - 0.45, 0, GF - 0.3, 0, 0.3, 'K stone')
    for si, (o, u, n, L) in enumerate(side_frames(W, D)):
        if si == 2:   # the flats' entrance: a door with a canopy
            face(m, o, u, n, L / 2 - 0.8, L / 2 + 0.8, 0.15, 2.6, 0.08, 'K glass')
            wbox(m, o, u, n, L / 2 - 1.0, L / 2 + 1.0, 0, 2.8, 0, 0.07, 'K trim')
            wbox(m, o, u, n, L / 2 - 1.5, L / 2 + 1.5, 2.9, 3.1, 0, 1.6, 'K trim'); wbox(m, o, u, n, L / 2 - 1.3, L / 2 + 1.3, 0, 0.15, 0, 1.0, 'K stone')
        rows = (floors - 1) if mid else floors
        bays = (0.14, 0.38, 0.62, 0.86) if si == 0 else (0.2, 0.5, 0.8)
        for f in range(rows):
            z = GF + f * FH + 0.85
            for j, b in enumerate(bays):
                t = L * b
                window(m, o, u, n, t, z, 1.4, 1.55, lit_at(si, j, f))
                if mid and si == 0 and j in (1, 2): mashrabiya(m, o, u, n, t, z, 1.4, 1.55)
                elif not mid and si == 0 and j in (1, 2):   # balconies on the street side: slab, balusters, a handrail
                    wbox(m, o, u, n, t - 1.25, t + 1.25, z - 0.95, z - 0.8, 0, 1.15, 'K trim')
                    a, c = at(o, u, n, t - 1.25, 0), at(o, u, n, t + 1.25, 1.15)
                    m.under(min(a[0], c[0]), min(a[1], c[1]), z - 0.95, max(a[0], c[0]), max(a[1], c[1]), 'K trim')
                    for k in range(9): tk = t - 1.2 + 2.4 * k / 8; wbox(m, o, u, n, tk - 0.025, tk + 0.025, z - 0.8, z + 0.2, 1.05, 1.1, 'K metal', top=False)
                    wbox(m, o, u, n, t - 1.25, t + 1.25, z + 0.2, z + 0.27, 1.02, 1.13, 'K metal')
                elif si in (2, 3) and j == 1 and f % 2 == 0: ac_unit(m, o, u, n, t + 1.3, z - 0.55)
            if mid and si == 0:   # vertical fins between the bays
                for j in range(5):
                    t = L * (0.02 + j * 0.24)
                    wbox(m, o, u, n, t - 0.12, t + 0.12, GF, top, 0, 0.6, 'K trim')
        if si in (1, 3): downpipe(m, o, u, n, 1.2, 0, top)
    if mid:   # the set-back top floor: glass all round behind a terrace with a pergola
        sb = 2.2; Wt = W - 2 * sb
        m.box(-Wt / 2, -Wt / 2, top, Wt / 2, Wt / 2, top + FH, 'K wall')
        for si, (o, u, n, L) in enumerate(side_frames(Wt, Wt)):
            for j in range(3):
                window(m, o, u, n, L * (0.2 + j * 0.3), top + 0.5, 2.2, 2.2, lit_at(si, j, 9))
        m.box(-Wt / 2 - 0.4, -Wt / 2 - 0.4, top + FH, Wt / 2 + 0.4, Wt / 2 + 0.4, top + FH + 0.3, 'K trim')
        for k in range(7):   # pergola beams over the front terrace
            x = -Wt / 2 + Wt * k / 6
            m.box(x - 0.07, -W / 2 + 0.4, top + 2.6, x + 0.07, -Wt / 2, top + 2.78, 'K wood')
        m.box(-Wt / 2, -W / 2 + 0.35, top + 2.78, Wt / 2, -W / 2 + 0.55, top + 2.92, 'K wood')
        for x in (-Wt / 2, 0, Wt / 2): m.box(x - 0.1, -W / 2 + 0.35, top, x + 0.1, -W / 2 + 0.55, top + 2.78, 'K wood')
        parapet(m, W, D, top, 1.1, False)
        roof(m, Wt + 0.44, Wt + 0.44, top + FH + 0.3, [(2.5, 2.5, 3.2, 3.2)], [(-3, 3, 0), (-1.2, 3, 0), (-3, 1.2, 0)], [(3, -3), (1.6, -3), (-3, -3)],
             dishes=[(0.3, -3.2)])
        m.top = top + FH + 0.3
    else:
        parapet(m, W, D, top, 1.1, True, step=1.1)
        roof(m, W, D, top, [(5.5, 5.5, 3.2, 3.2), (-5.5, 5.5, 3.2, 3.2)], [(5.5, 5.5, 2.78), (-5.5, 5.5, 2.78), (0, 6.6, 0), (1.6, 6.6, 0)],
             [(-6, -6), (-4.6, -6), (-3.2, -6), (6, -6), (4.6, -6)], dishes=[(0, -6.5), (2.2, -6.5)], solar=[(-1.5, 1.0), (2.5, 1.0)])
        m.top = top + 1.18
    return m

# ---- the lighter versions (owner, 2026-12-21: "full realistic buildings in city"): the same buildings for the 7,433 houses off the
# route and the skyline. Same outline, parapet, crenellations, windows, roof room and tank; no frames, bands, grilles or clutter.
# Budget: under 400 triangles on average, so the whole town stays at or below the stand-ins' 3.1 M. The website draws them instanced.
def lwin(m, o, u, n, t, z, w, h, lit):
    face(m, o, u, n, t - w / 2, t + w / 2, z, z + h, 0.03, 'K glass lit' if lit else 'K glass')

def lcrenel(m, W, D, z, step):
    """the crenellations as single triangles standing on the parapet line, both faces"""
    for (o, u, n, L) in side_frames(W, D):
        k = max(2, int(L / step)); s = L / k
        for i in range(k):
            ftri(m, o, u, n, i * s + 0.08, (i + 1) * s - 0.08, z, 0.55, -0.11, 'K wall')
            a, b, c = at(o, u, n, i * s + 0.08, -0.12), at(o, u, n, (i + 1) * s - 0.08, -0.12), at(o, u, n, (i + 0.5) * s, -0.12)
            m.tri([(b[0], b[1], z), (a[0], a[1], z), (c[0], c[1], z + 0.55)], 'K wall')

def lparapet(m, W, D, z, h):
    m.box(-W / 2 - 0.04, -D / 2 - 0.04, z, W / 2 + 0.04, D / 2 + 0.04, z + h, 'K wall', top=False)
    m.box(-W / 2 - 0.06, -D / 2 - 0.06, z + h, W / 2 + 0.06, D / 2 + 0.06, z + h + 0.08, 'K trim')
    m.box(-W / 2 + 0.22, -D / 2 + 0.22, z, W / 2 - 0.22, D / 2 - 0.22, z + h - 0.01, 'K wall', top=False)   # its inside face
    m.box(-W / 2 + 0.22, -D / 2 + 0.22, z - 0.02, W / 2 - 0.22, D / 2 - 0.22, z + 0.02, 'K roof')

def lvilla(floors):
    W = D = 8.6; FH = 3.3; base = 0.45; m = Mesh(); top = base + floors * FH
    m.box(-W / 2 - 0.12, -D / 2 - 0.12, 0, W / 2 + 0.12, D / 2 + 0.12, base, 'K stone')
    m.box(-W / 2, -D / 2, base, W / 2, D / 2, top, 'K wall', top=False)
    for si, (o, u, n, L) in enumerate(side_frames(W, D)):
        for f in range(floors):
            for j, t in enumerate((L * 0.27, L * 0.73)):
                if si == 0 and f == 0 and j == 0: face(m, o, u, n, t - 0.8, t + 0.8, base, base + 2.45, 0.03, 'K wood'); continue
                lwin(m, o, u, n, t, base + f * FH + 0.95, 1.2, 1.5, lit_at(si, j, f))
    lparapet(m, W, D, top, 0.9); lcrenel(m, W, D, top + 0.98, 0.9)
    for (x, y) in ((-1, -1), (1, -1), (1, 1), (-1, 1)): m.box(x * (W / 2 - 0.3) - 0.42, y * (D / 2 - 0.3) - 0.42, top, x * (W / 2 - 0.3) + 0.42, y * (D / 2 - 0.3) + 0.42, top + 1.65, 'K wall')
    m.box(W / 2 - 3.3, D / 2 - 3.3, top, W / 2 - 0.5, D / 2 - 0.5, top + 2.6, 'K wall')
    m.cyl(W / 2 - 1.9, D / 2 - 1.9, top + 2.6, 0.68, 1.25, 'K tank', n=6)
    m.top = top + 0.98
    return m

def lblock(floors, mid=False):
    W = D = 18.0; GF = 4.2; FH = 3.25; m = Mesh(); top = GF + floors * FH
    m.box(-W / 2, -D / 2, 0, W / 2, D / 2, top, 'K wall', top=False)
    m.box(-W / 2 - 0.18, -D / 2 - 0.18, GF - 0.3, W / 2 + 0.18, D / 2 + 0.18, GF, 'K trim')
    o, u, n, L = side_frames(W, D)[0]
    for k in range(4):
        t0 = 1.0 + k * (L - 2) / 4 + 0.35; t1 = 1.0 + (k + 1) * (L - 2) / 4 - 0.35
        face(m, o, u, n, t0, t1, 0.35, 3.05, 0.03, 'K glass lit' if k % 2 else 'K glass')
        face(m, o, u, n, t0 + 0.4, t1 - 0.4, 3.4, 3.8, 0.03, 'K sign')
    for si, (o, u, n, L) in enumerate(side_frames(W, D)):
        bays = (0.14, 0.38, 0.62, 0.86) if si == 0 else (0.2, 0.5, 0.8)
        for f in range(floors):
            for j, b in enumerate(bays):
                lwin(m, o, u, n, L * b, GF + f * FH + 0.85, 1.4, 1.55, lit_at(si, j, f))
            if si == 0 and f > 0 and not mid: wbox(m, o, u, n, L * 0.38 - 1.25, L * 0.62 + 1.25, GF + f * FH - 0.1, GF + f * FH + 0.05, 0, 1.1, 'K trim')
        if mid and si == 0:
            for j in range(5): t = L * (0.02 + j * 0.24); wbox(m, o, u, n, t - 0.12, t + 0.12, GF, top, 0, 0.6, 'K trim')
    lparapet(m, W, D, top, 1.1)
    if not mid: lcrenel(m, W, D, top + 1.18, 1.1)
    m.box(3.9, 3.9, top, 7.1, 7.1, top + 2.6, 'K wall'); m.box(-7.1, 3.9, top, -3.9, 7.1, top + 2.6, 'K wall')
    m.cyl(5.5, 5.5, top + 2.6, 0.68, 1.25, 'K tank', n=6); m.cyl(-5.5, 5.5, top + 2.6, 0.68, 1.25, 'K tank', n=6)
    m.top = top + 1.18
    return m

def ltower(height, glass):
    """a skyline tower, 25 m square: a stone podium, the shaft (glass with spandrel bands, or stone with punched windows), a crown"""
    W = 25.0; FH = 3.6; m = Mesh(); pod = 7.0; floors = max(3, int((height - pod - 4) / FH)); top = pod + floors * FH
    m.box(-W / 2 - 1.5, -W / 2 - 1.5, 0, W / 2 + 1.5, W / 2 + 1.5, pod, 'K stone')
    for (o, u, n, L) in side_frames(W + 3, W + 3): face(m, o, u, n, 1.5, L - 1.5, 0.4, pod - 1.4, 0.03, 'K glass lit')
    if glass:
        m.box(-W / 2, -W / 2, pod, W / 2, W / 2, top, 'K glass', top=False)
        for f in range(1, floors + 1): m.box(-W / 2 - 0.08, -W / 2 - 0.08, pod + f * FH - 0.45, W / 2 + 0.08, W / 2 + 0.08, pod + f * FH, 'K metal', top=False)
        for (x, y) in ((-1, -1), (1, -1), (1, 1), (-1, 1)): m.box(x * W / 2 - 0.5, y * W / 2 - 0.5, pod, x * W / 2 + 0.5, y * W / 2 + 0.5, top + 2, 'K trim')
    else:
        m.box(-W / 2, -W / 2, pod, W / 2, W / 2, top, 'K trim', top=False)
        for si, (o, u, n, L) in enumerate(side_frames(W, W)):
            for f in range(floors):
                z = pod + f * FH + 0.9
                for j in range(5):
                    t = L * (0.12 + j * 0.19); face(m, o, u, n, t - 1.3, t + 1.3, z, z + 2.0, 0.03, 'K glass lit' if lit_at(si, j, f) else 'K glass')
    m.box(-W / 2 - 0.3, -W / 2 - 0.3, top, W / 2 + 0.3, W / 2 + 0.3, top + 1.2, 'K trim')
    m.box(-W / 2 + 3, -W / 2 + 3, top + 1.2, W / 2 - 3, W / 2 - 3, top + 5.5, 'K metal' if glass else 'K stone')
    m.box(-0.3, -0.3, top + 5.5, 0.3, 0.3, top + 12, 'K metal')
    m.top = top + 1.2
    return m

def shade(me):
    """baked shading in COLOR_0: dark near the ground, the undersides darker, the walls a touch darker below a ledge"""
    col = me.color_attributes.new('Col', 'BYTE_COLOR', 'CORNER'); me.color_attributes.active_color = col; me.color_attributes.render_color_index = 0
    for p in me.polygons:
        nz = p.normal.z
        for li in p.loop_indices:
            z = me.vertices[me.loops[li].vertex_index].co.z
            k = 1.0
            if nz < -0.5: k = 0.55                                   # undersides
            elif abs(nz) < 0.5: k = 0.66 + 0.34 * min(1.0, z / 1.6)   # walls: grime and bounce near the ground
            col.data[li].color = (k, k, k, 1)

VARIANTS = {'V1': lambda: villa(1), 'V2': lambda: villa(2), 'V3': lambda: villa(3),
            'A1': lambda: block(1), 'A2': lambda: block(2), 'A3': lambda: block(3), 'A4': lambda: block(4),
            'M5': lambda: block(5, mid=True), 'M6': lambda: block(6, mid=True),
            # the lighter versions (name + L) and the skyline towers (TS stone, TG glass, by height class)
            'V1L': lambda: lvilla(1), 'V2L': lambda: lvilla(2), 'V3L': lambda: lvilla(3),
            'A1L': lambda: lblock(1), 'A2L': lambda: lblock(2), 'A3L': lambda: lblock(3), 'A4L': lambda: lblock(4),
            'M5L': lambda: lblock(5, mid=True), 'M6L': lambda: lblock(6, mid=True), 'M9L': lambda: lblock(9, mid=True),
            **{f'T{"G" if g else "S"}{h}': (lambda h=h, g=g: ltower(h, g)) for g in (0, 1) for h in (40, 80, 140, 210)}}
coll = bpy.data.collections.new('Town kit'); bpy.context.scene.collection.children.link(coll)
x = 0.0
for name, make in VARIANTS.items():
    m = make(); me = bpy.data.meshes.new(name)
    bmesh.ops.remove_doubles(m.bm, verts=m.bm.verts, dist=1e-4)
    m.bm.normal_update(); m.bm.to_mesh(me); m.bm.free()
    for mn in ORDER: me.materials.append(bpy.data.materials[mn])
    shade(me)
    ob = bpy.data.objects.new(name, me); coll.objects.link(ob); ob.location.x = x   # laid out in a row in the file; the website ignores x
    ob['tris'] = sum(len(p.vertices) - 2 for p in me.polygons)
    zs = [v.co.z for v in me.vertices]; ob['height'] = max(zs); ob['top'] = round(m.top, 3); ob['size'] = 8.6 if name[0] == 'V' else 25.0 if name[0] == 'T' else 18.0; ob['lod'] = 1 if name.endswith('L') or name[0] == 'T' else 0
    print(f'[kit] {name}: {ob["tris"]} triangles, walls {ob["top"]:.2f} m, highest {ob["height"]:.2f} m')
    x += 26.0
bpy.ops.wm.save_as_mainfile(filepath=OUT_BLEND)
# the web file: no x offset (each variant at the origin)
for ob in coll.objects: ob.location.x = 0
bpy.ops.export_scene.gltf(filepath=OUT_GLB, export_format='GLB', use_selection=False, export_apply=False, export_normals=True,
                          export_texcoords=False, export_materials='EXPORT', export_image_format='NONE', export_vertex_color='ACTIVE',
                          export_extras=True, export_yup=True)
print('[kit] saved', OUT_BLEND, OUT_GLB)
