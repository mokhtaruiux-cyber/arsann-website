# Bakes two small textures for the live car scene from the WEB COPY of the car file (never saves it):
#   sky.webp     the golden-hour sky as an equirectangular panorama (three.js orientation, linear values / SKY_SCALE, sRGB encoded)
#   ground.webp  long golden-hour sun shadows (red) and sky occlusion (green) over the ground along the route
# Run:  Blender -b <ARSANN_City_v11_car_web.blend> --python scripts/bake_car_web.py
import bpy, os, math, json
import numpy as np
from mathutils import Vector

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT_DIR, "public", "models", "scene04")
TMP = "/private/tmp/arsann_car_bake"
os.makedirs(OUT, exist_ok=True); os.makedirs(TMP, exist_ok=True)
S = bpy.context.scene
S.frame_set(1)
AREA = (-160.0, 180.0, -330.0, 110.0)          # x0, x1, y0, y1 of the ground map
SIZE = (1536, 1988)
SKY_SCALE = 2.0

S.render.engine = "CYCLES"
prefs = bpy.context.preferences.addons["cycles"].preferences
try:
    prefs.compute_device_type = "METAL"; prefs.get_devices()
    for d in prefs.devices:
        d.use = True
    S.cycles.device = "GPU"
except Exception as e:
    print("BAKE cpu", e)
S.cycles.use_denoising = True
S.view_settings.view_transform = "Raw"
S.view_settings.look = "None"
S.view_settings.exposure = 0.0
S.view_settings.gamma = 1.0
S.render.use_compositing = False
S.render.use_sequencer = False
S.render.film_transparent = False
S.render.resolution_percentage = 100


def render(name, w, h, samples, fmt="OPEN_EXR"):
    S.render.resolution_x, S.render.resolution_y = w, h
    S.cycles.samples = samples
    S.render.image_settings.file_format = fmt
    S.render.image_settings.color_depth = "16"
    path = os.path.join(TMP, name + ".exr")
    S.render.filepath = path
    bpy.ops.render.render(write_still=True)
    img = bpy.data.images.load(path)
    px = np.empty(w * h * 4, dtype=np.float32)
    img.pixels.foreach_get(px)
    bpy.data.images.remove(img)
    return px.reshape(h, w, 4)


def save_webp(name, rgb, quality):
    h, w, _ = rgb.shape
    img = bpy.data.images.new(name, w, h, alpha=True)
    img.colorspace_settings.name = "Non-Color"
    px = np.ones((h, w, 4), dtype=np.float32); px[..., :3] = np.clip(rgb, 0, 1)
    img.pixels.foreach_set(px.ravel())
    img.filepath_raw = os.path.join(OUT, name + ".webp"); img.file_format = "WEBP"; img.save(quality=quality)
    print("BAKE", name, w, h, round(os.path.getsize(img.filepath_raw) / 1e3), "kB")


cam_data = bpy.data.cameras.new("bake cam"); cam_data.clip_end = 20000
cam = bpy.data.objects.new("bake cam", cam_data); S.collection.objects.link(cam); S.camera = cam
hidden = [(o, o.hide_render) for o in S.objects]

# ---------------------------------------------------------------- sky panorama (world only)
for o in S.objects:
    if o != cam:
        o.hide_render = True
cam_data.type = "PANO"
cam_data.panorama_type = "EQUIRECTANGULAR"
cam.location = (0, 0, 30)
cam.rotation_euler = (math.pi / 2, 0, -math.pi / 2)        # image centre looks east, as three.js expects
sky = render("sky", 1024, 512, 8)[..., :3] / SKY_SCALE
sky = np.where(sky <= 0.0031308, sky * 12.92, 1.055 * np.power(np.maximum(sky, 0), 1 / 2.4) - 0.055)
print("BAKE sky clipped share", round(float((sky > 1).any(axis=2).mean()), 4))
save_webp("sky", sky, 88)

# ---------------------------------------------------------------- ground shadows and sky occlusion
for o, h in hidden:
    o.hide_render = h


def under(o, top):
    while o:
        if o == top:
            return True
        o = o.parent
    return False


moving = [bpy.data.objects["Tesla | motion root (forward +Y)"], bpy.data.objects["Barrier 01 hinge"]]
for o in S.objects:
    if o == cam:
        continue
    t = o.matrix_world.translation
    traffic = o.name.startswith("Traffic Sedan | Model 3") and abs(t.x) < 12 and -345 < t.y < 250    # driven by the page since ARS-106
    dropped = o.name.startswith(("Boulevard car ", "Curbside car "))                                 # left out of the export (ARS-104, ARS-107)
    if any(under(o, m) for m in moving) or o.name.startswith("Gold") or traffic or dropped:
        o.hide_render = True                                # moving things must not leave their shadow behind
        continue
    if o.type == "LIGHT":
        o.hide_render = not (o.data.type == "SUN" and not o.hide_render)
        continue
    if o.type in ("MESH", "CURVE", "FONT"):
        top = max((o.matrix_world @ Vector(c)).z for c in o.bound_box)
        flat = top < 0.8 and not (o.type == "MESH" and o.data.name.startswith("FC | RZ grass patch"))
        o.visible_camera = flat                             # everything still casts; only the ground is seen

sun = next(o for o in S.objects if o.type == "LIGHT" and o.data.type == "SUN" and not o.hide_render)
white = bpy.data.materials.new("bake white"); white.use_nodes = True
nt = white.node_tree
for n in list(nt.nodes):
    nt.nodes.remove(n)
diff = nt.nodes.new("ShaderNodeBsdfDiffuse"); diff.inputs["Color"].default_value = (0.8, 0.8, 0.8, 1)
out = nt.nodes.new("ShaderNodeOutputMaterial"); nt.links.new(diff.outputs[0], out.inputs[0])
S.view_layers[0].material_override = white

world = bpy.data.worlds.new("bake world"); world.use_nodes = True
bg = world.node_tree.nodes["Background"]
S.world = world

cam_data.type = "ORTHO"
x0, x1, y0, y1 = AREA
cam_data.ortho_scale = max(x1 - x0, y1 - y0)
cam.location = ((x0 + x1) / 2, (y0 + y1) / 2, 900)
cam.rotation_euler = (0, 0, 0)

bg.inputs["Color"].default_value = (0, 0, 0, 1)
sun.data.color = (1, 1, 1); sun.data.energy = 3.0
direct = render("sun", *SIZE, 24)[..., 0]
sun.hide_render = True
bg.inputs["Color"].default_value = (1, 1, 1, 1); bg.inputs["Strength"].default_value = 1.0
S.cycles.max_bounces = 1
ambient = render("sky_occlusion", *SIZE, 48)[..., 0]

lit = np.percentile(direct[direct > 0.01], 90)
open_sky = np.percentile(ambient[ambient > 0.05], 92)
rgb = np.ones((SIZE[1], SIZE[0], 3), dtype=np.float32)
rgb[..., 0] = np.clip(direct / lit, 0, 1)
rgb[..., 1] = np.clip(ambient / open_sky, 0, 1)


def px_of(x, y):
    return int((x - x0) / (x1 - x0) * SIZE[0]), int((y - y0) / (y1 - y0) * SIZE[1])


(ax, ay), (bx, by) = px_of(80, -52), px_of(128, 24)          # the garage has its own lamps
rgb[ay:by, ax:bx, 0:2] = 1.0
save_webp("ground", rgb, 82)
json.dump({"area": AREA, "skyScale": SKY_SCALE}, open(os.path.join(OUT, "bake.json"), "w"))
print("BAKE done")
