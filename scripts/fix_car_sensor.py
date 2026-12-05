# Seats the active parking sensor (body + emitter disc) against the garage ceiling: its top was 11 cm below the ceiling (2.60 vs 2.71 m).
# Run:  Blender -b <ARSANN_City_v11_car_web.blend> --python scripts/fix_car_sensor.py -- [apply]      (without "apply" nothing is saved)
# Owner request 2026-12-05. Reverse: move both objects down by the printed delta.
import bpy, sys
from mathutils import Vector
CEILING = 2.71
apply = "apply" in sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else False
names = ["Active parking sensor | suspended body", "Active parking sensor | emitter disc"]
# pieces that belong to the sensor and must follow it (status rings and their light); they were left 11 cm low by the first pass
FOLLOW = ["Active parking sensor | green status ring", "Active parking sensor | green status ring.001", "Active parking sensor | green spill"]
objs = [bpy.data.objects[n] for n in names]
top = max((o.matrix_world @ Vector(c)).z for o in objs for c in o.bound_box)
delta = round(CEILING - top, 4)
print("SENSOR top", round(top, 4), "ceiling", CEILING, "delta", delta)
disc = bpy.data.objects["Active parking sensor | emitter disc"]
disc_bottom = min((disc.matrix_world @ Vector(c)).z for c in disc.bound_box)
for n in FOLLOW:
    o = bpy.data.objects[n]
    z = min((o.matrix_world @ Vector(c)).z for c in o.bound_box) if o.type != "LIGHT" else o.matrix_world.translation.z
    lift = round(0.11, 4) if z < disc_bottom - 0.05 else 0.0
    print("SENSOR follow", n, "z", round(z, 4), "lift", lift)
    if apply and lift:
        o.location.z += lift
        follow_moved = True
if apply and "follow_moved" in globals():
    bpy.context.view_layer.update(); bpy.ops.wm.save_mainfile(); print("SENSOR saved followers", bpy.data.filepath)
if apply and abs(delta) > 1e-4:
    for o in objs:
        o.location.z += delta
    bpy.context.view_layer.update()
    print("SENSOR new top", round(max((o.matrix_world @ Vector(c)).z for o in objs for c in o.bound_box), 4))
    bpy.ops.wm.save_mainfile()
    print("SENSOR saved", bpy.data.filepath)
