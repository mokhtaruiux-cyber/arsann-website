# ARS-200 (owner, 2026-12-21: "You, in work copies"): connects the library maps downloaded on 2026-12-21 (roughness, height, ambient
# occlusion) to the city materials that use their colour maps, in an owner-approved WORK COPY only. Refuses to save any other file.
#   Blender -b <...>/ARSANN_City_v11_car_web.materials_work.blend --python scripts/materials/blender_link_library.py
# Every change sits behind one Value node per material, "ARSANN library maps" (1 = on, 0 = the material exactly as before), and the
# new nodes are framed "ARSANN library maps (ARS-200)", so one slider or one delete undoes it.
# Height maps drive a Bump node instead of the normal maps: these materials are projected by world position, not by UV, and a
# tangent-space normal map needs UV tangents. The normal maps are used by the website, which projects them itself (src/lib/materials).
import bpy, json, os
import numpy as np

WORK_SUFFIX = ".materials_work.blend"
path = bpy.data.filepath
assert path.endswith(WORK_SUFFIX), f"not a work copy: {path}"
LIB = "//materials/"            # the folder link beside the city files -> ~/ARSANN/materials
TAG = "ARSANN library maps"

# material -> (library id, maps to connect, bump distance)
PLAN = {
    "Warm charcoal road asphalt":         ("clean_asphalt",     ("rough", "height", "ao"), 0.004),
    "FC | RZ asphalt cross street":       ("clean_asphalt",     ("rough", "height", "ao"), 0.004),
    "Pure white architectural precast":   ("concrete_wall_001", ("rough", "height", "ao"), 0.003),
    "Landscaped median | grass and soil": ("sparse_grass",      ("rough", "height", "ao"), 0.02),
    "floor_tiles_02":                     ("floor_tiles_02",    ("ao",), 0),
    "floor_tiles_02.001":                 ("floor_tiles_02",    ("ao",), 0),
    "marble_01":                          ("marble_01",         ("ao",), 0),
    "marble_tiles":                       ("marble_tiles",      ("ao",), 0),
}
FILES = {"rough": "rough", "height": "disp", "ao": "ao"}


def lib_file(lid, kind):
    folder = os.path.join(bpy.path.abspath(LIB), lid, "2k", "textures")
    for f in sorted(os.listdir(folder)):
        if f"_{FILES[kind]}_2k." in f:
            return LIB + f"{lid}/2k/textures/{f}"
    raise FileNotFoundError(f"{lid} {kind}")


def image(rel):
    im = bpy.data.images.load(bpy.path.abspath(rel), check_existing=True)
    im.filepath = rel
    im.colorspace_settings.name = "Non-Color"
    return im


def mean_red(im):
    px = np.empty(len(im.pixels), dtype=np.float32); im.pixels.foreach_get(px)
    return float(px[0::4].mean())


def socket_source(sock):
    return sock.links[0].from_socket if sock.is_linked else None


report = []
for mname, (lid, kinds, bump_d) in PLAN.items():
    m = bpy.data.materials.get(mname)
    if not m or not m.use_nodes:
        report.append({"material": mname, "skipped": "not in this file"}); continue
    nt = m.node_tree; N = nt.nodes; L = nt.links
    if any(n.label == TAG for n in N):
        report.append({"material": mname, "skipped": "already connected"}); continue
    b = next(n for n in N if n.type == "BSDF_PRINCIPLED")
    colour = next(n for n in N if n.type == "TEX_IMAGE" and n.image and lid in (n.image.filepath + n.image.name).lower())
    vec = socket_source(colour.inputs["Vector"])
    frame = N.new("NodeFrame"); frame.label = TAG + " (ARS-200)"; frame.location = (b.location.x - 900, b.location.y - 700)
    def node(kind, x, y, **kw):
        n = N.new(kind); n.parent = frame; n.location = (x, y)
        for k, v in kw.items(): setattr(n, k, v)
        return n
    k = node("ShaderNodeValue", 0, 0, label=TAG); k.outputs[0].default_value = 1.0
    def tex(kind, y):
        t = node("ShaderNodeTexImage", 200, y, image=image(lib_file(lid, kind)), label=f"{lid} {kind}")
        if vec: L.new(vec, t.inputs["Vector"])
        return t
    done = {"material": mname, "library": lid, "users": m.users, "maps": []}
    if "rough" in kinds:                      # authored roughness x (map / its mean): same average, the library's grain
        t = tex("rough", -50); mu = mean_red(t.image)
        div = node("ShaderNodeMath", 500, -50, operation="DIVIDE"); div.inputs[1].default_value = mu; L.new(t.outputs["Color"], div.inputs[0])
        sub = node("ShaderNodeMath", 650, -50, operation="SUBTRACT"); sub.inputs[1].default_value = 1; L.new(div.outputs[0], sub.inputs[0])
        mad = node("ShaderNodeMath", 800, -50, operation="MULTIPLY_ADD"); mad.inputs[2].default_value = 1
        L.new(sub.outputs[0], mad.inputs[0]); L.new(k.outputs[0], mad.inputs[1])
        mul = node("ShaderNodeMath", 950, -50, operation="MULTIPLY", use_clamp=True)
        src = socket_source(b.inputs["Roughness"])
        if src: L.new(src, mul.inputs[0])
        else: mul.inputs[0].default_value = b.inputs["Roughness"].default_value
        L.new(mad.outputs[0], mul.inputs[1]); L.new(mul.outputs[0], b.inputs["Roughness"])
        done["maps"].append({"map": "roughness", "file": t.image.filepath, "mean": round(mu, 4)})
    if "height" in kinds:                     # a Bump around whatever fed the normal before
        t = tex("height", -350)
        bump = node("ShaderNodeBump", 950, -350); bump.inputs["Distance"].default_value = bump_d
        L.new(t.outputs["Color"], bump.inputs["Height"]); L.new(k.outputs[0], bump.inputs["Strength"])
        src = socket_source(b.inputs["Normal"])
        if src: L.new(src, bump.inputs["Normal"])
        L.new(bump.outputs["Normal"], b.inputs["Normal"])
        done["maps"].append({"map": "height (bump)", "file": t.image.filepath, "distance": bump_d})
    if "ao" in kinds:                         # base colour x AO
        t = tex("ao", -650)
        mix = node("ShaderNodeMix", 950, -650, data_type="RGBA", blend_type="MULTIPLY")
        L.new(k.outputs[0], mix.inputs["Factor"])
        src = socket_source(b.inputs["Base Color"])
        if src: L.new(src, mix.inputs[6])
        else: mix.inputs[6].default_value = b.inputs["Base Color"].default_value
        L.new(t.outputs["Color"], mix.inputs[7]); L.new(mix.outputs[2], b.inputs["Base Color"])
        done["maps"].append({"map": "ambient occlusion", "file": t.image.filepath})
    report.append(done)

# ARS-203 (owner, 2026-12-21: "link the new materials in the Blender work copies"): the ARS-201 materials, which had no library
# map in Blender, get the whole set, wired like the website's detail mode (src/lib/materials/library.ts, pairs in carLook.ts):
#   base colour x (library colour / its mean) x (AO / its mean): the material keeps its own average colour, the library adds the grain;
#   roughness x (map / its mean), then x shine; metalness blended to `metal`; height drives a Bump after the material's own.
# Projected by world position like the website (plan: x, y from above; box: Blender's box projection), tile sizes and means from the
# website's encoded manifest. One Value node, "ARSANN library look", fades all of it (0 = exactly as before); frame "(ARS-203)".
TAG2 = "ARSANN library look"
WEB = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
LIBRARY = json.load(open(os.path.join(bpy.path.abspath(LIB), "library.json")))
STONE = ("Warm Najdi limestone | honed", "KC V8 | warm limestone podium", "Pearl / honed limestone", "Riyadh limestone", "FC | B limestone",
         "VALET | honed limestone", "FC | garage limestone wall", "Parking | warm stone facade panels", "T far stone", "FC | FD stone pilaster",
         "Rose sandstone | natural")
# material -> (library id, projection, bump distance in m, extra options); the same names as CAR_LOOK
PLAN_FULL = {
    "Warm open pore walnut": ("oak_veneer_01", "box", 0.0008, {}),
    "FC | powder coated graphite": ("metal049a", "box", 0.0005, {"shine": 0.45, "metal": 0.85}),
    "Charcoal / anodized metal": ("metal049a", "box", 0.0005, {"shine": 0.45, "metal": 0.85}),
    "FC | RZ cement pavers": ("concrete048", "plan", 0.002, {}),
    "FC | RZ cement slabs large": ("concrete048", "plan", 0.002, {}),
    "S11 | wash pad concrete": ("concrete048", "plan", 0.002, {}),
    "FC | RZ kerb stone": ("concrete048", "box", 0.002, {}),
    "FC | kerb stone": ("concrete048", "box", 0.002, {}),
    "FC | limestone paver light": ("marble_01", "plan", 0.002, {}),
    "FC | limestone paver mid": ("marble_01", "plan", 0.002, {}),
    "FC | limestone paver warm": ("marble_01", "plan", 0.002, {}),
    **{n: ("travertine009", "box", 0.002, {}) for n in STONE},
    **{n: ("concrete046", "box", 0.002, {}) for n in ("Original fine mottled cast concrete", "Pearl precast concrete | fine aggregate",
                                                       "FC | garage precast column", "FC | garage ceiling concrete")},
    "Board formed concrete": ("wood_textured_concrete", "box", 0.003, {}),
}


def lib_pick(lid, kind):
    """the file the website's encoder uses (highest resolution, not EXR when there is a choice), as a //materials/ path"""
    m = next(x for x in LIBRARY["materials"] if x["id"] == lid)
    fs = sorted((f for f in m["files"] if f["map"] == kind), key=lambda f: (f.get("resolution") or "", not f["path"].endswith(".exr")), reverse=True)
    return LIB + fs[0]["path"] if fs else None


for mname, (lid, proj, bump_d, opt) in PLAN_FULL.items():
    m = bpy.data.materials.get(mname)
    if not m or not m.use_nodes:
        report.append({"material": mname, "skipped": "not in this file"}); continue
    nt = m.node_tree; N = nt.nodes; L = nt.links
    if any(n.label == TAG2 for n in N):
        report.append({"material": mname, "skipped": "already connected"}); continue
    web = json.load(open(os.path.join(WEB, "public", "materials", lid, "material.json")))
    tile, mean = web["tile"][0], web["mean"]
    bsdfs = [n for n in N if n.type == "BSDF_PRINCIPLED"]; b = bsdfs[0]
    frame = N.new("NodeFrame"); frame.label = TAG2 + " (ARS-203)"; frame.location = (b.location.x - 1300, b.location.y - 900)
    def node(kind, x, y, **kw):
        n = N.new(kind); n.parent = frame; n.location = (x, y)
        for k, v in kw.items(): setattr(n, k, v)
        return n
    k = node("ShaderNodeValue", 0, 0, label=TAG2); k.outputs[0].default_value = 1.0
    geo = node("ShaderNodeNewGeometry", 0, -200)
    sc = node("ShaderNodeVectorMath", 200, -200, operation="SCALE"); sc.inputs["Scale"].default_value = 1 / tile
    L.new(geo.outputs["Position"], sc.inputs[0])
    def tex(kind, y, colour=False):
        rel = lib_pick(lid, kind)
        if not rel: return None
        im = bpy.data.images.load(bpy.path.abspath(rel), check_existing=True); im.filepath = rel
        im.colorspace_settings.name = "sRGB" if colour else "Non-Color"
        t = node("ShaderNodeTexImage", 400, y, image=im, label=f"{lid} {kind}", projection="FLAT" if proj == "plan" else "BOX", projection_blend=0.25)
        L.new(sc.outputs[0], t.inputs["Vector"])
        return t
    done = {"material": mname, "library": lid, "projection": proj, "tile": tile, "users": m.users, "bsdfs": len(bsdfs), "maps": []}
    # colour: base x (colour / mean) x (AO / mean AO), faded by k
    tc = tex("colour", -100, colour=True)
    ratio = node("ShaderNodeVectorMath", 700, -100, operation="DIVIDE"); ratio.inputs[1].default_value = mean["colour"]
    L.new(tc.outputs["Color"], ratio.inputs[0]); done["maps"].append("colour")
    out = ratio.outputs[0]
    ta = tex("ambient occlusion", -400)
    if ta:
        aor = node("ShaderNodeMath", 700, -400, operation="DIVIDE"); aor.inputs[1].default_value = max(mean["ao"], 0.05)
        L.new(ta.outputs["Color"], aor.inputs[0])
        both = node("ShaderNodeVectorMath", 850, -250, operation="SCALE"); L.new(out, both.inputs[0]); L.new(aor.outputs[0], both.inputs["Scale"])
        out = both.outputs[0]; done["maps"].append("ambient occlusion")
    mix = node("ShaderNodeMix", 1050, -100, data_type="RGBA", blend_type="MULTIPLY")
    L.new(k.outputs[0], mix.inputs["Factor"])
    src = socket_source(b.inputs["Base Color"])
    if src: L.new(src, mix.inputs[6])
    else: mix.inputs[6].default_value = b.inputs["Base Color"].default_value
    L.new(out, mix.inputs[7]); L.new(mix.outputs[2], b.inputs["Base Color"])
    # roughness: authored x (1 + k (map / mean - 1)) x (1 + k (shine - 1))
    tr = tex("roughness", -700)
    div = node("ShaderNodeMath", 700, -700, operation="DIVIDE"); div.inputs[1].default_value = max(mean["roughness"], 0.02); L.new(tr.outputs["Color"], div.inputs[0])
    sub = node("ShaderNodeMath", 850, -700, operation="SUBTRACT"); sub.inputs[1].default_value = 1; L.new(div.outputs[0], sub.inputs[0])
    mad = node("ShaderNodeMath", 1000, -700, operation="MULTIPLY_ADD"); mad.inputs[2].default_value = 1
    L.new(sub.outputs[0], mad.inputs[0]); L.new(k.outputs[0], mad.inputs[1])
    mul = node("ShaderNodeMath", 1150, -700, operation="MULTIPLY", use_clamp=True)
    src = socket_source(b.inputs["Roughness"])
    if src: L.new(src, mul.inputs[0])
    else: mul.inputs[0].default_value = b.inputs["Roughness"].default_value
    L.new(mad.outputs[0], mul.inputs[1]); rough_out = mul.outputs[0]; done["maps"].append("roughness")
    if "shine" in opt:
        sh = node("ShaderNodeMath", 1150, -850, operation="MULTIPLY_ADD"); sh.inputs[0].default_value = opt["shine"] - 1; sh.inputs[2].default_value = 1
        L.new(k.outputs[0], sh.inputs[1])
        mul2 = node("ShaderNodeMath", 1300, -700, operation="MULTIPLY", use_clamp=True); L.new(rough_out, mul2.inputs[0]); L.new(sh.outputs[0], mul2.inputs[1])
        rough_out = mul2.outputs[0]; done["shine"] = opt["shine"]
    L.new(rough_out, b.inputs["Roughness"])
    if "metal" in opt:                        # metalness blended towards the target
        mm = node("ShaderNodeMix", 1300, -1000, data_type="FLOAT"); L.new(k.outputs[0], mm.inputs["Factor"])
        src = socket_source(b.inputs["Metallic"])
        if src: L.new(src, mm.inputs[2])
        else: mm.inputs[2].default_value = b.inputs["Metallic"].default_value
        mm.inputs[3].default_value = opt["metal"]; L.new(mm.outputs[0], b.inputs["Metallic"]); done["metal"] = opt["metal"]
    # height: a Bump after whatever fed the normal before
    th = tex("displacement", -1150)
    if th:
        bump = node("ShaderNodeBump", 1150, -1150); bump.inputs["Distance"].default_value = bump_d
        L.new(th.outputs["Color"], bump.inputs["Height"]); L.new(k.outputs[0], bump.inputs["Strength"])
        src = socket_source(b.inputs["Normal"])
        if src: L.new(src, bump.inputs["Normal"])
        L.new(bump.outputs["Normal"], b.inputs["Normal"]); done["maps"].append(f"height (bump {bump_d} m)")
    report.append(done)

print("LINKED " + json.dumps(report))
bpy.ops.wm.save_mainfile(filepath=path, relative_remap=True, compress=True)   # the city files are zstd-compressed
print("SAVED", path)
