# Read-only stats. Never saves. Run: Blender -b <file> --python city_stats.py
import bpy, json, collections
dg = bpy.context.evaluated_depsgraph_get()
S = {"file": bpy.data.filepath, "objects": len(bpy.data.objects), "byType": dict(collections.Counter(o.type for o in bpy.data.objects)),
     "meshesUnique": len(bpy.data.meshes), "materials": len(bpy.data.materials), "images": [], "collections": [], "modifiers": collections.Counter(), "geoNodes": 0}
tri_total = 0; vert_total = 0; per_obj = []; mesh_users = collections.Counter()
for o in bpy.data.objects:
    for m in o.modifiers: S["modifiers"][m.type] += 1
    if o.type == 'MESH': mesh_users[o.data.name] += 1
for inst in dg.object_instances:
    o = inst.object
    if o.type != 'MESH': continue
    me = o.data
    try:
        me.calc_loop_triangles(); t = len(me.loop_triangles); v = len(me.vertices)
    except Exception: continue
    tri_total += t; vert_total += v
    per_obj.append((t, (inst.parent.name + '>' if inst.is_instance and inst.parent else '') + o.name, [s.material.name if s.material else None for s in o.material_slots][:3]))
per_obj.sort(reverse=True)
S["evaluatedTriangles"] = tri_total; S["evaluatedVertices"] = vert_total; S["instancesRendered"] = len(per_obj)
S["topObjects"] = [{"tris": t, "name": n, "mats": m} for t, n, m in per_obj[:25]]
S["sharedMeshes"] = sum(1 for k, c in mesh_users.items() if c > 1); S["maxMeshReuse"] = mesh_users.most_common(5)
S["modifiers"] = dict(S["modifiers"])
for img in bpy.data.images:
    S["images"].append({"name": img.name, "size": list(img.size), "packed": bool(img.packed_file), "path": img.filepath[-60:], "cs": img.colorspace_settings.name})
def walk(c, d=0):
    objs = list(c.all_objects); S["collections"].append({"name": "  " * d + c.name, "objects": len(objs)})
    for ch in c.children: walk(ch, d + 1)
walk(bpy.context.scene.collection)
mats = []
for m in bpy.data.materials:
    if not m.use_nodes: mats.append({"name": m.name, "nodes": 0}); continue
    types = collections.Counter(n.type for n in m.node_tree.nodes)
    mats.append({"name": m.name, "nodes": len(m.node_tree.nodes), "users": m.users, "tex": types.get('TEX_IMAGE', 0), "procedural": sum(v for k, v in types.items() if k in ('TEX_NOISE', 'TEX_VORONOI', 'TEX_WAVE', 'TEX_MUSGRAVE', 'TEX_BRICK', 'TEX_CHECKER', 'TEX_GRADIENT', 'TEX_MAGIC')), "emission": types.get('EMISSION', 0), "glassOrTransmission": types.get('BSDF_GLASS', 0)})
S["materialsDetail"] = sorted(mats, key=lambda x: -x.get("users", 0))[:40]
sc = bpy.context.scene; S["render"] = {"engine": sc.render.engine, "res": [sc.render.resolution_x, sc.render.resolution_y], "frames": [sc.frame_start, sc.frame_end], "fps": sc.render.fps, "cameras": [o.name for o in bpy.data.objects if o.type == 'CAMERA'], "view_transform": sc.view_settings.view_transform}
S["lights"] = [{"name": o.name, "type": o.data.type, "energy": round(o.data.energy, 2)} for o in bpy.data.objects if o.type == 'LIGHT'][:12]
print("JSONSTATS" + json.dumps(S))
