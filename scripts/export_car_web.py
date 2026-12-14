# Web export of the car scene (Scene 04): car.json + geo.bin.gz + inst.bin.gz + tex/*.webp in export/car_raw, then: node scripts/pack_car.mjs
# Never saves the .blend; every change below is made in memory only.
# Run:  Blender -b <ARSANN_City_v11_car_web.blend> --python scripts/export_car_web.py   (the web copy has the seated driver)
import bpy, bmesh, json, os, math, gzip
import numpy as np
from mathutils import Matrix, Vector

# Later scenes in the same city (services work copy) export only what is NEW, because the city is already on the page from Scene 04:
#   ARS_OUT=services_a_raw ARS_FIRST=241 ARS_LAST=480 ARS_CAMERA="Services camera | scene 05" ARS_ONLY="16 | Services batch A (Claude)" \
#   Blender -b <ARSANN_City_v11_services_work.blend> --python scripts/export_car_web.py
# then: node scripts/pack_car.mjs services_a_raw scene05     (no ARS_* set = the car export exactly as before)
ENV = os.environ.get
OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "export", ENV("ARS_OUT", "car_raw"))   # raw export; scripts/pack_car.mjs turns it into public/models/<scene>
os.makedirs(os.path.join(OUT, "tex"), exist_ok=True)
S = bpy.context.scene
ROOT = bpy.data.objects["Tesla | motion root (forward +Y)"]
HINGE = bpy.data.objects["Barrier 01 hinge"]
PALMS = bpy.data.collections.get("Palm asset (car scene)")
FIRST, LAST = int(ENV("ARS_FIRST", 1)), int(ENV("ARS_LAST", 240))
ONLY = bpy.data.collections[ENV("ARS_ONLY")] if ENV("ARS_ONLY") else None
# objects left out by name (regex), e.g. placeholder shapes that a later scene's export replaces with modelled hardware
import re
SKIP = re.compile(ENV("ARS_SKIP")) if ENV("ARS_SKIP") else None


def in_only(o):
    """True when the object sits in the ARS_ONLY collection or one of its children."""
    def walk(c):
        yield c
        for k in c.children:
            yield from walk(k)
    keep = set(walk(ONLY))
    return any(c in keep for c in o.users_collection)
HEAVY = 20000          # triangles: heavier meshes are only kept near the garage or on the car


def under(o, top):
    while o:
        if o == top:
            return True
        o = o.parent
    return False


# ---------------------------------------------------------------- timelines
def hide_curve(o):
    ad = o.animation_data
    if not ad or not ad.action:
        return False
    return any(fc.data_path == "hide_render" for l in ad.action.layers for st in l.strips
               for bag in st.channelbags for fc in bag.fcurves)


toggled = [o for o in S.objects if hide_curve(o)]
vis = {o.name: [] for o in toggled}
frames = []
cam = bpy.data.objects[ENV("ARS_CAMERA")] if ENV("ARS_CAMERA") else S.camera
# Our car's wheels (owner 2026-12-07: "wheels sunk and not rotating"): each wheel (roll + steering) is its own group, with its matrix relative to
# the car in every frame, so the page spins and steers them. And the tyres touch the ground: in every frame the floor under the four wheels is
# measured (ray cast, our car hidden) and the car is lifted when its tyres would sit in it (garage floor, apron, kerbs). Never lowered.
WHEELS = sorted((o for o in S.objects if o.name.startswith("Wheel roll wheel") and under(o, ROOT)), key=lambda o: o.name)
TYRE_DROP = 0.038 + 0.002            # tyre bottom sits 3.8 cm below the motion root; rest it 2 mm above the floor (no z-fighting)
CAR_PARTS = {o.name for o in S.objects if under(o, ROOT)}


def floor_below(dg, x, y, z):
    """Highest surface under (x, y) below height z that is not part of our car (rays pass through the car's own body)."""
    for _ in range(8):
        hit, loc, _n, _i, ob, _m = S.ray_cast(dg, Vector((x, y, z)), Vector((0, 0, -1)), distance=3.0)
        if not hit:
            return None
        if ob.name not in CAR_PARTS:
            return loc.z
        z = loc.z - 0.001
    return None


lift = []
for f in range(FIRST, LAST + 1):
    S.frame_set(f)
    bpy.context.view_layer.update()
    for o in toggled:
        vis[o.name].append(0 if o.hide_render else 1)
    m = cam.matrix_world
    rz = ROOT.matrix_world.translation.z
    dg = bpy.context.evaluated_depsgraph_get(); ground = -1e9
    for w in WHEELS:
        p = w.matrix_world.translation
        gz = floor_below(dg, p.x, p.y, rz + 0.9)
        if gz is not None:
            ground = max(ground, gz)
    lift.append(max(0.0, ground + TYRE_DROP - rz) if ground > -1e8 else 0.0)
    rinv = ROOT.matrix_world.inverted()
    frames.append({"cam": [round(v, 5) for r in m for v in r], "lens": round(cam.data.lens, 3),
                   "car": [round(v, 5) for r in ROOT.matrix_world for v in r],
                   "bar": [round(v, 5) for r in HINGE.matrix_world for v in r],
                   "w": [[round(v, 4) for r in (rinv @ w.matrix_world) for v in r] for w in WHEELS]})
# smooth the lift over a few frames so the car settles onto a kerb instead of jumping; then add it to the car's height
K = 6
for i, fr in enumerate(frames):
    win = lift[max(0, i - K): i + K + 1]
    dz = max(sum(win) / len(win), lift[i] * 0.85)
    fr["car"][11] = round(fr["car"][11] + dz, 5)
print("WEB lift cm min/max", round(min(lift) * 100, 1), round(max(lift) * 100, 1), "at frames", lift.index(max(lift)) + FIRST)
S.frame_set(FIRST)
# show everything that is ever visible, so it gets exported once (not saved)
for o in toggled:
    ever = any(vis[o.name])
    o.animation_data_clear()
    o.hide_render = not ever
    o.hide_viewport = not ever
for o in S.objects:
    if o.type == "CURVE" and o.name.startswith("Gold"):
        o.data.animation_data_clear()
        o.data.bevel_factor_end = 1.0
bpy.context.view_layer.update()
ROOT_INV = ROOT.matrix_world.inverted()
HINGE_INV = HINGE.matrix_world.inverted()
WHEEL_INV = [w.matrix_world.inverted() for w in WHEELS]


# ---------------------------------------------------------------- lighter copies for parked / traffic cars
# Garage and entry (the services scenes' area): text in the site's typeface (General Sans, public/fonts) and smooth curves;
# everywhere else text keeps 2 curve steps (owner 2026-12-07: garage markings looked faceted, e.g. an octagonal "O").
GARAGE = lambda p: 60 < p.x < 135 and -80 < p.y < 20
STREET10 = lambda p: 38 < p.x < 60 and 0 < p.y < 66      # Scene 10's street bays (ARS-100): cars seen at eye level keep a mid-detail model
FONTS = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "public", "fonts")
semibold = bpy.data.fonts.load(os.path.join(FONTS, "GeneralSans-Semibold.otf"), check_existing=True)
medium = bpy.data.fonts.load(os.path.join(FONTS, "GeneralSans-Medium.otf"), check_existing=True)
for o in S.objects:
    if o.type == "FONT":
        if GARAGE(o.matrix_world.translation) or o.name.startswith(("VALET |", "S10 |", "S11 |")):   # Scene 09/10/11 lettering too (ARS-098, ARS-100, ARS-109)
            o.data.resolution_u = 12
            if not any(ord(ch) > 0x5FF for ch in o.data.body):        # Latin only; Arabic would take Zarid Sans
                bold = o.data.font is not None and "bold" in o.data.font.name.lower()
                o.data.font = o.data.font_bold = o.data.font_italic = o.data.font_bold_italic = semibold if bold else medium
        else:
            o.data.resolution_u = 2
# Bay 03 "SMART PARKING" panel: the lettering ran edge to edge (6.42 m text on a 6.43 m panel). Owner 2026-12-07: widen the
# panel for real-sign margins, about 45 cm each side. Scaled in world X about the panel centre; only in this export, the .blend is untouched.
PANEL_X, PANEL_K = 98.325, 1.14
# One floor for the whole garage (owner 2026-12-07): the entry apron took a lighter warm concrete; garage floor and apron now share the
# garage floor material, in a charcoal-black polished finish (set on the exported material below). Only in this export.
FLOOR = "FC | garage power floated floor"
for name in ("Parking floor", "Entry apron"):
    o = bpy.data.objects.get(name)
    if o is not None and bpy.data.materials.get(FLOOR):
        for sl in o.material_slots:
            sl.link = "OBJECT"; sl.material = bpy.data.materials[FLOOR]
for name in ("Smart Parking | architectural backing", "Smart Parking | face", "Smart Parking | inset luminous rule"):
    o = bpy.data.objects.get(name)
    if o is not None:
        o.matrix_world = Matrix.Translation((PANEL_X, 0, 0)) @ Matrix.Diagonal((PANEL_K, 1, 1, 1)) @ Matrix.Translation((-PANEL_X, 0, 0)) @ o.matrix_world
LOD, LOD_MID = {}, {}
parked = {o.data for o in bpy.data.objects if o.type == "MESH" and o.data.name.startswith("model3") and not under(o, ROOT)}


def decimated(me, ratio):
    """A lighter copy of a car mesh. Mirror-symmetric collapse (owner 2026-12-07, ARS-106: the far cars looked dented and blotchy at 10 %).
    Owner 2026-12-13: the collapse tore the panels into shards, because the imported model has split vertices along every seam; they are
    welded first (in a throwaway copy of the mesh; the .blend is never saved) and the normals smoothed again."""
    src = me.copy()
    bm = bmesh.new(); bm.from_mesh(src); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.001); bm.to_mesh(src); bm.free()
    tmp = bpy.data.objects.new("lod tmp", src); S.collection.objects.link(tmp)
    md = tmp.modifiers.new("d", "DECIMATE"); md.ratio = ratio; md.use_symmetry = True; md.symmetry_axis = "X"
    out = bpy.data.meshes.new_from_object(tmp.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(tmp); bpy.data.meshes.remove(src)
    out.set_sharp_from_angle(angle=math.radians(35))
    out.polygons.foreach_set("use_smooth", [True] * len(out.polygons))
    return out


for me in parked:
    me.calc_loop_triangles()
    n = len(me.loop_triangles)
    if n <= 400:
        continue
    ratio = max(0.15, 300 / n) if n < 3000 else 0.15
    LOD[me.name] = decimated(me, ratio)
    LOD_MID[me.name] = decimated(me, 0.3 if n >= 3000 else min(1.0, 3 * ratio))
bpy.context.view_layer.update()

# ---------------------------------------------------------------- street cars (owner 2026-12-07, ARS-104 … ARS-106; this export only, the .blend is untouched)
# Left out: the black box behind the steering wheel ("Driver information display"), and the boxy low-poly cars (the pickup on the boulevard by
# the palms, ARS-104; owner 2026-12-07: all the others too, ARS-107: the curbside row at the start and the far boulevard/avenue ones).
DROP = re.compile(r"^(Driver information display \| unbranded|Boulevard car \d+ \||Curbside car \d+ \|)")
# Interior of the other sedans: hidden behind their tinted glass, so the lighter copies leave it out.
INTERIOR = re.compile(r"^(alcantara|leather|cerebro|balca|tesla_gps_screen)(\.\d+)?$|^model3_(seat|seats|console|dash)_|_(alcantara|leather|cerebro|balca|der)_\d")


def principled(name, c, metal, rough):
    mat = bpy.data.materials.new(name); mat.use_nodes = True
    b = next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    b.inputs["Base Color"].default_value = (*c, 1.0); b.inputs["Metallic"].default_value = metal; b.inputs["Roughness"].default_value = rough
    return mat


# The sedans' roofs were 50 % see-through black glass and every car the same flat grey: dark tinted glass, and real metallic paints, one per car.
TINT = principled("Sedan | tinted glass", (0.012, 0.016, 0.02), 0.0, 0.06)
PAINT_SPEC = (("pearl white", (0.78, 0.78, 0.76), 0.3, 0.22), ("solid black", (0.012, 0.012, 0.014), 0.6, 0.18),
              ("midnight silver", (0.15, 0.16, 0.17), 0.9, 0.25), ("deep blue", (0.02, 0.045, 0.15), 0.9, 0.25),
              ("ultra red", (0.3, 0.012, 0.016), 0.8, 0.22), ("quicksilver", (0.42, 0.43, 0.44), 1.0, 0.25))
PAINTS = [principled(f"Sedan paint | {n}", c, m, r) for n, c, m, r in PAINT_SPEC]
INSTANCED_PAINT = principled("Sedan paint | instanced", (1.0, 1.0, 1.0), 0.8, 0.24)   # moving traffic: the page gives each car its colour


def top_of(o):
    while o.parent:
        o = o.parent
    return o


sedans = [o for o in S.objects if o.type == "MESH" and o.data.name.startswith("model3") and not under(o, ROOT)]
SEDAN_NAMES = {o.name for o in sedans}

# The sedan model has no window or roof glass at all, only openings (that was the "transparent roof"). Each sedan gets a tinted
# glasshouse: the convex hull of its outer body above the beltline (lower at the windscreen, higher over the boot), drawn just inside
# the pillars and frames. A Model 3's roof is glass, so the whole top reads as dark glass, like the real car.
OUTSIDE = re.compile(r"^(alcantara|leather|cerebro|balca|tesla_gps_screen|white|material.*|rede|long|pov.*|g71m0|g100m\d)(\.\d+)?$")


def glass_points(objs, ref):
    inv, out = ref.matrix_world.inverted(), []
    for o in objs:
        if INTERIOR.search(o.data.name):
            continue
        me, keep = o.data, set()
        for p in me.polygons:
            m = o.material_slots[p.material_index].material if p.material_index < len(o.material_slots) else None
            if m is not None and not OUTSIDE.match(m.name):
                keep.update(p.vertices)
        if keep:
            M = inv @ o.matrix_world
            co = np.array([me.vertices[i].co[:] for i in keep], dtype=np.float64)
            out.append(co @ np.array(M.to_3x3()).T + np.array(M.translation))
    return np.concatenate(out) if out else None


def glasshouse(pts):
    """Triangles (positions, smooth normals) of the tinted glasshouse around the points of one sedan, in its own space."""
    lo, hi = pts.min(axis=0), pts.max(axis=0)
    ahead = -1.0 if abs(lo[1]) < abs(hi[1]) else 1.0          # the front overhang is the shorter end
    y = pts[:, 1] * -ahead                                      # front now at -y
    belt = np.where(y < -0.4, 0.9, np.where(y < 0.8, 0.97, 1.0))
    sel = pts[(pts[:, 2] > belt) & (np.abs(pts[:, 0]) < 0.86)]
    if len(sel) < 20:
        return None
    bm = bmesh.new()
    for q in sel:
        bm.verts.new(q)
    res = bmesh.ops.convex_hull(bm, input=bm.verts, use_existing_faces=False)
    bmesh.ops.delete(bm, geom=list({e for e in res["geom_interior"] + res["geom_unused"] if isinstance(e, bmesh.types.BMVert)}), context="VERTS")
    c = sum((v.co for v in bm.verts), Vector()) / len(bm.verts)
    for v in bm.verts:
        v.co = c + (v.co - c) * 0.985
    bm.normal_update()
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.normal.z < -0.5], context="FACES_ONLY")
    bmesh.ops.dissolve_limit(bm, angle_limit=math.radians(2.0), verts=bm.verts, edges=bm.edges)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    bm.normal_update()
    pos = np.array([l.vert.co[:] for f in bm.faces for l in f.loops], dtype=np.float32)
    nor = np.array([l.vert.normal[:] for f in bm.faces for l in f.loops], dtype=np.float32)
    bm.free()
    return pos, nor
paint_of = {name: k % len(PAINTS) for k, name in enumerate(sorted({top_of(o).name for o in sedans}))}
for o in sedans:
    for sl in o.material_slots:
        nm = sl.material.name if sl.material else ""
        new = TINT if nm.startswith("glass") else PAINTS[paint_of[top_of(o).name]] if re.match(r"^body(\.\d+)?$", nm) else None
        if new is not None:
            sl.link = "OBJECT"; sl.material = new

# Moving traffic on the central boulevard (owner: "far cars … auto animated"): its sedans are exported once, as a template in the car's own
# space (a near and a far copy); the page drives each one along its lane (northbound x 13.1, southbound x -12.9, the lanes beside ours).
TRAFFIC = [] if ONLY else sorted((o for o in S.objects if o.name.startswith("Traffic Sedan | Model 3") and not o.hide_render
                                  and abs(o.matrix_world.translation.x) < 12 and -345 < o.matrix_world.translation.y < 250), key=lambda o: o.name)
TRAFFIC_SET = {o.name for o in TRAFFIC}
traffic = None
if TRAFFIC:
    t0 = TRAFFIC[0]
    _, _, sca = t0.matrix_world.decompose()
    TRAFFIC_REL = Matrix.Diagonal((*sca, 1.0))
    TRAFFIC_NEAR, TRAFFIC_FAR = decimated(t0.data, 0.35), decimated(t0.data, 0.2)
    cars = []
    for k, o in enumerate(TRAFFIC):
        p = o.matrix_world.translation
        north = math.cos(o.matrix_world.to_euler().z) < 0          # the model's front is its -Y: turned 180° it drives north
        cars.append([13.1 if north else -12.9, round(p.y, 2), round(p.z, 3), 1 if north else -1, k % len(PAINTS)])
    traffic = {"cars": cars, "span": [-340, 245], "speed": [12.5, 13.5], "near": 90,
               "paints": [[round(v, 4) for v in c] for _, c, _, _ in PAINT_SPEC]}


# ---------------------------------------------------------------- materials
def srgb_lin(c):
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def image_average(img):
    w, h = img.size
    if not w:
        return None
    px = np.empty(w * h * img.channels, dtype=np.float32)
    img.pixels.foreach_get(px)
    px = px.reshape(-1, img.channels)[::101, :3].mean(axis=0)
    return [float(v) for v in srgb_lin(px)]


materials, mat_index = [], {}


def material(m):
    name = m.name if m else "(default)"
    if name in mat_index:
        return mat_index[name]
    d = {"c": [0.6, 0.6, 0.6], "r": 0.6, "m": 0.0, "e": [0, 0, 0], "a": 1.0}
    b = None
    if m and m.use_nodes:
        b = next((n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
    if b:
        inp = b.inputs
        col = list(inp["Base Color"].default_value[:3])
        if inp["Base Color"].is_linked:
            scale = next((n for n in m.node_tree.nodes if n.type == "VECT_MATH" and n.operation == "SCALE"
                          and not n.inputs[0].is_linked), None)
            if scale and sum(scale.inputs[0].default_value) > 0:
                col = list(scale.inputs[0].default_value[:3])
            elif all(abs(v - 0.8) < 0.02 for v in col):
                tex = [n.image for n in m.node_tree.nodes if n.type == "TEX_IMAGE" and n.image]
                tex.sort(key=lambda i: 0 if any(k in i.name.lower() for k in ("diff", "color")) else 1)
                if tex:
                    col = image_average(tex[0]) or col
        d["c"] = col
        d["r"] = inp["Roughness"].default_value
        d["m"] = inp["Metallic"].default_value
        d["a"] = 1.0 if inp["Alpha"].is_linked else inp["Alpha"].default_value
        es = inp["Emission Strength"].default_value
        if es > 0:
            d["e"] = [c * es for c in inp["Emission Color"].default_value[:3]]
    elif m and m.use_nodes and any(n.type == "EMISSION" for n in m.node_tree.nodes):    # glowing signs
        em = next(n for n in m.node_tree.nodes if n.type == "EMISSION" and not n.inputs["Color"].is_linked)
        d["c"] = [0.0, 0.0, 0.0]
        d["e"] = [c * em.inputs["Strength"].default_value for c in em.inputs["Color"].default_value[:3]]
    elif m:
        d["c"] = list(m.diffuse_color[:3])
    d = {k: ([round(float(x), 4) for x in v] if isinstance(v, list) else round(float(v), 3)) for k, v in d.items()}
    d["name"] = name
    uvmap = add_texture_info(m, d)
    if uvmap is not None:
        uv_names[len(materials)] = uvmap
    mat_index[name] = len(materials)
    materials.append(d)
    return mat_index[name]


# ---------------------------------------------------------------- textures (driver and car screen)
TEX = os.path.join(OUT, "tex")
os.makedirs(TEX, exist_ok=True)


def upstream_image(socket, seen=None):
    """First image texture feeding a node socket, and the UV map it names."""
    for link in socket.links:
        n = link.from_node
        if n.type == "TEX_IMAGE" and n.image:
            uvn = [l.from_node.uv_map for l in n.inputs["Vector"].links if l.from_node.type == "UVMAP"]
            return n.image, (uvn[0] if uvn else "")
        for i in n.inputs:
            found = upstream_image(i)
            if found:
                return found
    return None


def save_texture(img):
    name = "".join(c if c.isalnum() or c in "-_" else "_" for c in os.path.splitext(img.name)[0]) + ".webp"
    copy = img.copy()
    w, h = copy.size
    if max(w, h) > 1024:
        copy.scale(max(1, w * 1024 // max(w, h)), max(1, h * 1024 // max(w, h)))
    copy.filepath_raw = os.path.join(TEX, name)
    copy.file_format = "WEBP"
    copy.save(quality=85)
    bpy.data.images.remove(copy)
    return "tex/" + name


def add_texture_info(m, d):
    if not (m and m.use_nodes and (m.name.startswith(("Human", "Hudhud")))):
        return None
    b = next((n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
    if not b:
        return None
    screen = m.name.startswith("Hudhud")
    found = upstream_image(b.inputs["Emission Color" if screen else "Base Color"])
    if not found:
        return None
    img, uvmap = found
    d["tex"] = save_texture(img)
    d["kind"] = "screen" if screen else "skin" if m.name == "Human.body" else "alpha" if b.inputs["Alpha"].is_linked else "map"
    if d["kind"] == "alpha":
        d["a"] = 1.0
    return uvmap


uv_names = {}


# ---------------------------------------------------------------- geometry
blob = bytearray()
geoms, geom_cache = [], {}


def section(arr):
    while len(blob) % 4:
        blob.append(0)
    at = len(blob)
    blob.extend(arr.tobytes())
    return at


def add_geometry(pos, nor, mat, uv=None):
    """pos/nor: (n,3) per triangle corner. Positions are stored as int16 inside the mesh bounds, normals as int8."""
    lo, hi = pos.min(axis=0), pos.max(axis=0)
    centre, half = (lo + hi) / 2, np.maximum((hi - lo) / 2, 1e-6)
    fields = [("p", "<i2", 3), ("n", "i1", 3)] + ([("t", "<f4", 2)] if uv is not None else [])
    rec = np.zeros(len(pos), dtype=fields)
    if uv is not None:
        rec["t"] = uv
    rec["p"] = np.round((pos - centre) / half * 32767)
    rec["n"] = np.clip(np.round(nor * 127), -127, 127)
    uniq, index = np.unique(rec, return_inverse=True)
    wide = len(uniq) > 65535
    g = {"nv": len(uniq), "ni": len(index), "mat": mat, "c": [round(float(v), 4) for v in centre], "h": [round(float(v), 5) for v in half]}
    g["p"] = section(np.ascontiguousarray(uniq["p"]))
    g["n"] = section(np.ascontiguousarray(uniq["n"]))
    if uv is not None:
        g["t"] = section(np.ascontiguousarray(uniq["t"]))
    g["i"] = section(index.astype("<u4" if wide else "<u2"))
    g["w"] = int(wide)
    geoms.append(g)
    return len(geoms) - 1


part_cache = {}   # (geometry key, material slot, material) -> geometry: a sedan in another paint shares every other part (ARS-105)


def mesh_parts(me, slots, drop=None, ckey=None):
    me.calc_loop_triangles()
    n = len(me.loop_triangles)
    if not n:
        return []
    tri_v = np.empty(n * 3, dtype=np.int32); me.loop_triangles.foreach_get("vertices", tri_v)
    tri_m = np.empty(n, dtype=np.int32); me.loop_triangles.foreach_get("material_index", tri_m)
    nor = np.empty(n * 9, dtype=np.float32); me.loop_triangles.foreach_get("split_normals", nor)
    co = np.empty(len(me.vertices) * 3, dtype=np.float32); me.vertices.foreach_get("co", co)
    tri_l = np.empty(n * 3, dtype=np.int32); me.loop_triangles.foreach_get("loops", tri_l)
    pos = co.reshape(-1, 3)[tri_v]
    nor = nor.reshape(-1, 3)
    parts = []
    for mi in np.unique(tri_m):
        mask = np.repeat(tri_m == mi, 3)
        m = slots[mi] if mi < len(slots) else None
        if drop is not None and m is not None and drop.search(m.name):
            continue
        idx = material(m)
        pk = (ckey, int(mi), idx) if ckey is not None else None
        if pk in part_cache:
            parts.append(part_cache[pk]); continue
        uv = None
        if idx in uv_names and len(me.uv_layers):
            layer = me.uv_layers.get(uv_names[idx]) or next((l for l in me.uv_layers if l.active_render), me.uv_layers[0])
            data = np.empty(len(me.loops) * 2, dtype=np.float32)
            layer.uv.foreach_get("vector", data)
            uv = data.reshape(-1, 2)[tri_l][mask]
        parts.append(add_geometry(pos[mask], nor[mask], idx, uv))
        if pk is not None:
            part_cache[pk] = parts[-1]
    return parts


horizon = []
instances = {}   # (geometry, group, object-toggle) -> list of matrices
palms, seen_palm = [], set()
tri_total = 0


def put(geom, group, tog, matrix):
    instances.setdefault((geom, group, tog), []).append([round(v, 5) for r in matrix for v in r])


def box_geometry(x0, x1, y0, y1, z0, z1, mat):
    v = [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0), (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)]
    quads = ((0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7))
    pos, nor = [], []
    for q in quads:
        a, b, c, d = (Vector(v[i]) for i in q)
        nn = (b - a).cross(c - a).normalized()
        for p in (a, b, c, a, c, d):
            pos.append(p); nor.append(nn)
    return add_geometry(np.array(pos, dtype=np.float32), np.array(nor, dtype=np.float32), mat)


def flat_mat(name, color, rough):
    mat_index[name] = len(materials)
    materials.append({"c": color, "r": rough, "m": 0.0, "e": [0, 0, 0], "a": 1.0, "name": name})
    return mat_index[name]


red = flat_mat("live barrier red", [0.55, 0.015, 0.01], 0.3)
white = flat_mat("live barrier white", [0.82, 0.82, 0.8], 0.3)

# the driver is exported at render smoothness (viewport levels are lower; nothing is saved)
for o in S.objects:
    if o.type == "MESH" and under(o, ROOT):
        for md in o.modifiers:
            if md.type == "SUBSURF":
                md.levels = md.render_levels
bpy.context.view_layer.update()
dg = bpy.context.evaluated_depsgraph_get()
for inst in dg.object_instances:
    o = inst.object
    if o.type not in ("MESH", "CURVE", "FONT"):
        continue
    holder = (inst.parent if inst.is_instance else o).original
    if ONLY and not in_only(holder):
        continue
    if SKIP and (SKIP.search(holder.name) or SKIP.search(o.original.name)):
        continue
    if DROP.search(holder.name) or DROP.search(o.original.name) or holder.name in TRAFFIC_SET:
        continue
    if inst.is_instance and holder.instance_collection and holder.instance_collection == PALMS:
        if holder.name not in seen_palm:
            seen_palm.add(holder.name)
            t, _, sc = holder.matrix_world.decompose()
            palms.append([round(t.x, 2), round(t.y, 2), round(t.z, 2), round(sc.z, 3)])
        continue
    src = o.original
    if src.hide_render and not inst.is_instance:
        continue
    names = [ms.material.name for ms in o.material_slots if ms.material]
    if names and names[0].startswith(("Date_", "Frond_")):      # heavy date palms: drawn as light palms in the page
        if names[0].startswith("Date_Trunk"):
            t, _, sc = inst.matrix_world.decompose()
            if t.z > -50 and all(abs(t.x - q[0]) > 1 or abs(t.y - q[1]) > 1 for q in palms):
                base = min((inst.matrix_world @ Vector(c)).z for c in o.bound_box)
                top = max((inst.matrix_world @ Vector(c)).z for c in o.bound_box)
                palms.append([round(t.x, 2), round(t.y, 2), round(base, 2), round((top - base) / 7.0, 3)])
        continue
    mw = inst.matrix_world.copy()
    if src.name.startswith("T tree") or o.data.name.startswith("T tree"):      # live view: only the nearer trees
        if abs(mw.translation.x) > 260 or not -380 < mw.translation.y < 300:
            continue
    if o.data.name.startswith("FC | RZ grass patch") and not -260 < mw.translation.y < 60:
        continue
    if mw.translation.z < -50:        # parked-away objects far below the ground
        continue
    if src.name.startswith("T horizon city"):
        me = src.data
        co = np.empty(len(me.vertices) * 3, dtype=np.float32); me.vertices.foreach_get("co", co); co = co.reshape(-1, 8, 3)
        for k, box in enumerate(co):
            lo, hi = box.min(axis=0), box.max(axis=0)
            m = material(me.materials[me.polygons[k * 5].material_index])
            horizon.extend([round(float(lo[0] + hi[0]) / 2), round(float(lo[1] + hi[1]) / 2), round(float(hi[0] - lo[0]) / 2),
                            round(float(hi[1] - lo[1]) / 2), round(float(hi[2])), m])
        continue
    wheel = next((k for k, w in enumerate(WHEELS) if under(holder, w)), None)
    group = f"w{wheel}" if wheel is not None else "car" if under(holder, ROOT) else "bar" if under(holder, HINGE) else "static"
    tog = holder.name if holder.name in vis else ""
    if src.name.startswith("Barrier gate arm"):
        pts = [mw @ Vector(c) for c in o.bound_box]
        lo = [min(p[i] for p in pts) for i in range(3)]; hi = [max(p[i] for p in pts) for i in range(3)]
        step = (hi[0] - lo[0]) / 15
        for k in range(15):
            gi = box_geometry(lo[0] + k * step, lo[0] + (k + 1) * step, lo[1], hi[1], lo[2], hi[2], red if k % 2 else white)
            put(gi, group, tog, (HINGE_INV if group == "bar" else Matrix.Identity(4)))
        continue
    light = (LOD_MID if STREET10(mw.translation) else LOD).get(src.data.name) if group != "car" and wheel is None and src.type == "MESH" and not GARAGE(mw.translation) else None   # full car model around the garage and entry, mid-detail on Scene 10's street
    if light is not None and INTERIOR.search(src.data.name):         # interior pieces of a lighter sedan copy (ARS-106)
        continue
    key = (o.type, o.data.name_full, light.name if light is not None else "", src.name if src.modifiers or o.type != "MESH" else "",
           tuple(s.material.name if s.material else "" for s in o.material_slots))
    if key not in geom_cache:
        me = light if light is not None else o.to_mesh()
        parts, count = [], 0
        if me is not None and len(me.polygons):
            me.calc_loop_triangles()
            count = len(me.loop_triangles)
            near = 60 < mw.translation.x < 135 and -80 < mw.translation.y < 20
            p = mw @ (sum((Vector(c) for c in o.bound_box), Vector()) / 8)
            near = near or (60 < p.x < 135 and -80 < p.y < 20)
            near = near or STREET10(mw.translation)                     # Scene 10's street bays (ARS-100)
            limit = HEAVY
            if holder.users_collection and holder.users_collection[0].name.startswith("09 |"):
                limit = 600
            if count <= limit or near or group == "car" or wheel is not None or src.name.startswith(("CB |", "FC |", "T horizon")):
                slots = [s.material for s in o.material_slots] or list(me.materials)
                parts = mesh_parts(me, slots, INTERIOR if light is not None else None, key[:4] if src.name in SEDAN_NAMES else None)
        o.to_mesh_clear()
        geom_cache[key] = (parts, count)
    parts, count = geom_cache[key]
    if not parts:
        continue
    tri_total += count
    rel = ROOT_INV @ mw if group == "car" else HINGE_INV @ mw if group == "bar" else WHEEL_INV[wheel] @ mw if wheel is not None else mw
    for gi in parts:
        put(gi, group, tog, rel)

# tinted glasshouses of the parked sedans (one geometry per kind of sedan, placed at each sedan)
glass_geo, glass_n = {}, 0
for top in sorted({top_of(o) for o in sedans}, key=lambda o: o.name):
    if top.name in TRAFFIC_SET or top.matrix_world.translation.z < -50:
        continue
    parts = [o for o in sedans if top_of(o) == top and not o.hide_render]
    if not parts or (ONLY and not any(in_only(o) for o in parts + [top])):
        continue
    sig = tuple(sorted((o.data.name, tuple(round(v, 3) for r in (top.matrix_world.inverted() @ o.matrix_world) for v in r)) for o in parts))
    if sig not in glass_geo:
        pts = glass_points(parts, top)
        gh = glasshouse(pts) if pts is not None else None
        glass_geo[sig] = add_geometry(gh[0], gh[1], material(TINT)) if gh is not None else None
    if glass_geo[sig] is not None:
        put(glass_geo[sig], "static", next((o.name for o in parts if o.name in vis), ""), top.matrix_world); glass_n += 1
print("WEB sedan glasshouses", glass_n, "kinds", len(glass_geo))

# Our own car had no window or roof glass either (owner 2026-12-08: "car glass is transparent??"): the same kind of tinted glasshouse,
# slightly see-through so the driver still shows, moving with the car. The page draws it from outside only (front faces), so the cockpit
# camera inside the car looks out through it unchanged.
if not ONLY:
    HERO_TINT = principled("Our car | tinted glass", (0.012, 0.016, 0.02), 0.0, 0.05)
    next(n for n in HERO_TINT.node_tree.nodes if n.type == "BSDF_PRINCIPLED").inputs["Alpha"].default_value = 0.78
    hero = [o for o in S.objects if o.type == "MESH" and under(o, ROOT) and o.data.name.startswith("model3") and not o.hide_render]
    pts = glass_points(hero, ROOT) if hero else None
    gh = glasshouse(pts) if pts is not None else None
    if gh is not None:
        put(add_geometry(gh[0], gh[1], material(HERO_TINT)), "car", "", Matrix.Identity(4))
    print("WEB our car glasshouse", gh is not None, "from", len(hero), "parts")

# moving traffic: the template sedan, near and far copies, in its own space (one placement each; the page makes the instances)
if traffic is not None:
    gh = glasshouse(glass_points([TRAFFIC[0]], TRAFFIC[0]))
    if gh is not None:
        gi = add_geometry(gh[0], gh[1], material(TINT))
        put(gi, "traffic", "", Matrix.Identity(4)); put(gi, "trafficFar", "", Matrix.Identity(4))
    slots = [s.material for s in TRAFFIC[0].material_slots]
    slots = [INSTANCED_PAINT if m is not None and re.match(r"^(body(\.\d+)?|Sedan paint \| .+)$", m.name) else TINT if m is not None and m.name.startswith("glass") else m for m in slots]
    for group, me in (("traffic", TRAFFIC_NEAR), ("trafficFar", TRAFFIC_FAR)):
        for gi in mesh_parts(me, slots, INTERIOR):
            put(gi, group, "", TRAFFIC_REL)
        me.calc_loop_triangles(); print("WEB traffic", group, len(me.loop_triangles), "triangles (before the interior is left out),", len(traffic["cars"]), "cars")

sun = next((o for o in S.objects if o.type == "LIGHT" and o.data.type == "SUN" and not o.hide_render), None)
sun_dir = list((sun.matrix_world.to_quaternion() @ Vector((0, 0, 1)))) if sun else [0.3, -0.5, 0.8]
sun_col = list(sun.data.color) if sun else [1, 0.95, 0.85]

# steam nozzles (Scene 11, ARS-109): empties "steam jet | …" / "steam vent | …"; the page draws soft vapour from each point along its -Z,
# running "reach" metres before it billows; on/off comes from the empty's hide_render keys (its vis track)
steam = [{"name": o.name, "kind": "vent" if o.name.startswith("steam vent") else "jet", "p": [round(v, 3) for v in o.matrix_world.translation],
          "d": [round(v, 4) for v in (o.matrix_world.to_3x3() @ Vector((0, 0, -1))).normalized()], "reach": round(float(o.get("reach", 1.0)), 3)}
         for o in S.objects if o.type == "EMPTY" and o.name.startswith(("steam jet |", "steam vent |")) and (not ONLY or in_only(o))]
print("WEB steam emitters", len(steam))
# Scene 12 data layer (ARS-143): empties "data path | …" carry our car's route as a polyline ("pts": x, y, z, …; "f0"/"f1": the film frames it was
# driven) and "data ring | …" a service site ("r": radius); the page draws them as blue lines and pulsing rings over the night city
paths = [{"name": o.name.split("|", 1)[1].strip(), "pts": [round(float(v), 2) for v in o["pts"]], "f": [int(o.get("f0", 0)), int(o.get("f1", 0))]}
         for o in S.objects if o.type == "EMPTY" and o.name.startswith("data path |") and (not ONLY or in_only(o))]
rings = [{"name": o.name.split("|", 1)[1].strip(), "p": [round(v, 3) for v in o.matrix_world.translation], "r": round(float(o.get("r", 5.0)), 2)}
         for o in S.objects if o.type == "EMPTY" and o.name.startswith("data ring |") and (not ONLY or in_only(o))]
print("WEB data paths", len(paths), "points", sum(len(p["pts"]) // 3 for p in paths), "rings", len(rings))
# label anchors: empties named "label | <text>" (in ARS_ONLY when set); the page draws its labels at these points
# ARS-146: a label may carry its own window ("f0"/"f1": film frames into its scene); the page shows it only then (Scene 15's sector names)
labels = [{"name": o.name.split("|", 1)[1].strip(), "p": [round(v, 3) for v in o.matrix_world.translation],
           **({"f0": int(o["f0"]), "f1": int(o["f1"])} if "f0" in o and "f1" in o else {})}
          for o in S.objects if o.type == "EMPTY" and o.name.startswith("label |") and (not ONLY or in_only(o))]
# ARS-147: "clear | …" empties (a CUBE: centre, half size in metres from its scale; "f0": film frames into its scene) clear the city's filler
# (houses, far cars, far-city boxes) inside the box from that frame on (Scene 16's corridor). The file keeps the filler; the page applies it.
clears = [{"name": o.name.split("|", 1)[1].strip(), "p": [round(v, 2) for v in o.matrix_world.translation],
           "h": [round(abs(v) * o.empty_display_size, 2) for v in o.matrix_world.to_scale()], "f0": int(o.get("f0", 0))}
          for o in S.objects if o.type == "EMPTY" and o.name.startswith("clear |") and (not ONLY or in_only(o))]
print("WEB clears", clears)

inst_blob = bytearray()
inst = []
for (g, group, tog), ms in instances.items():
    arr = np.array(ms, dtype="<f4").reshape(-1, 16)[:, :12]
    inst.append({"g": g, "group": group, "tog": tog, "o": len(inst_blob), "n": len(arr)})
    inst_blob.extend(arr.tobytes())


def write(name, data):
    open(os.path.join(OUT, name), "wb").write(data)
    return len(data)


geo_gz = write("geo.bin.gz", gzip.compress(bytes(blob), 9))
inst_gz = write("inst.bin.gz", gzip.compress(bytes(inst_blob), 9))
for d in materials:
    if d["name"] == FLOOR:
        d["c"], d["r"] = [0.042, 0.042, 0.045], 0.42
doc = json.dumps({**({"traffic": traffic} if traffic else {}), "materials": materials, "geoms": geoms, "instances": inst, "horizon": horizon, "palms": palms, "frames": frames, "vis": vis, "labels": labels, **({"steam": steam} if steam else {}),
                  **({"paths": paths} if paths else {}), **({"rings": rings} if rings else {}), **({"clears": clears} if clears else {}),
                  "sun": {"dir": sun_dir, "color": sun_col}, "fps": S.render.fps}, separators=(",", ":")).encode()
json_gz = write("car.json.gz", gzip.compress(doc, 9))
tex = {f: os.path.getsize(os.path.join(TEX, f)) for f in os.listdir(TEX)}
gpu = sum(g["nv"] * (12 + 4 + (8 if "t" in g else 0)) + g["ni"] * (4 if g["w"] else 2) for g in geoms) + sum(len(v) * 64 for v in instances.values())
print("WEB geoms", len(geoms), "materials", len(materials), "instances", sum(len(v) for v in instances.values()), "triangles drawn", tri_total, "palms", len(palms), "horizon boxes", len(horizon) // 6)
print("WEB geometry MB raw", round(len(blob) / 1e6, 2), "gz", round(geo_gz / 1e6, 2), "| instances raw", round(len(inst_blob) / 1e6, 2), "gz", round(inst_gz / 1e6, 2),
      "| json raw", round(len(doc) / 1e6, 2), "gz", round(json_gz / 1e6, 2))
print("WEB textures", {k: round(v / 1e3) for k, v in tex.items()}, "kB total", round(sum(tex.values()) / 1e3))
print("WEB estimated GPU buffers MB", round(gpu / 1e6, 1))
