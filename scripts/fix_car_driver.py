# Seats the driver lower so the head clears the roof, keeping both hands exactly on the wheel.
# Run:  Blender -b <car .blend> --python scripts/fix_car_driver.py -- [apply]      (without "apply" nothing is saved)
import bpy, sys
from mathutils import Vector, Matrix

DROP = 0.085
S = bpy.context.scene; S.frame_set(1)
root = bpy.data.objects["Tesla | motion root (forward +Y)"]
rig = bpy.data.objects["Human.rig"]
if rig.get("arsann_seated_lower"):
    sys.exit("already applied")
bones = rig.pose.bones
B = lambda n: bones["mixamorig:" + n]
upd = bpy.context.view_layer.update
upd()
hands = {s: B(s + "Hand").matrix.copy() for s in ("Left", "Right")}           # armature space
fingers = {b.name: b.matrix.copy() for b in bones if "Hand" in b.name}
elbows = {s: B(s + "ForeArm").head.copy() for s in ("Left", "Right")}
down = (rig.matrix_world.inverted().to_3x3() @ root.matrix_world.to_3x3()) @ Vector((0, 0, -DROP))

hips = B("Hips")
hips.matrix = Matrix.Translation(down) @ hips.matrix
upd()


def aim(bone, new_dir):
    """Rotate a pose bone about its own head so that it points along new_dir."""
    m = bone.matrix.copy()
    turn = (bone.tail - bone.head).rotation_difference(new_dir).to_matrix().to_4x4()
    pivot = Matrix.Translation(bone.head)
    bone.matrix = pivot @ turn @ pivot.inverted() @ m
    upd()


for side in ("Left", "Right"):
    arm, fore, hand = B(side + "Arm"), B(side + "ForeArm"), B(side + "Hand")
    l1, l2 = (fore.head - arm.head).length, (hand.head - fore.head).length
    shoulder, wrist = arm.head.copy(), hands[side].translation
    reach = wrist - shoulder
    d = min(reach.length, (l1 + l2) * 0.999)
    u = reach.normalized()
    a = (l1 * l1 - l2 * l2 + d * d) / (2 * d)
    h = max(l1 * l1 - a * a, 0.0) ** 0.5
    pole = elbows[side] - shoulder
    pole = (pole - u * pole.dot(u)).normalized()                              # elbow keeps pointing the same way
    elbow = shoulder + u * a + pole * h
    aim(arm, elbow - shoulder)
    aim(fore, wrist - fore.head)
    hand.matrix = hands[side]
    upd()

err = max((bones[n].matrix.translation - m.translation).length for n, m in fingers.items()) * rig.matrix_world.to_scale().x
print("FIX hands and fingers moved at most %.1f mm" % (err * 1000))

# the lap cloth and the belt sit on the body, so they go down with it
for name in ("ARSANN - Thobe skirt seated", "Seatbelt | diagonal", "Seatbelt | lap"):
    o = bpy.data.objects[name]
    o.matrix_world = Matrix.Translation(root.matrix_world.to_3x3() @ Vector((0, 0, -DROP))) @ o.matrix_world
upd()
inv = root.matrix_world.inverted()
dg = bpy.context.evaluated_depsgraph_get()
for name in ("ARSANN - Ghutra drape WIP", "Human.short01", "ARSANN - Double cord agal"):
    e = bpy.data.objects[name].evaluated_get(dg); me = e.to_mesh(); M = inv @ e.matrix_world
    print("FIX", name, "top", round(max((M @ v.co).z for v in me.vertices), 3)); e.to_mesh_clear()
if "apply" in sys.argv:
    rig["arsann_seated_lower"] = DROP
    bpy.ops.wm.save_mainfile()
    print("FIX saved", bpy.data.filepath)
