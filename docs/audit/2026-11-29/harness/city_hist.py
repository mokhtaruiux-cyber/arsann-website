import bpy, json, collections
dg = bpy.context.evaluated_depsgraph_get(); total = 0; hist = collections.Counter(); prefix = collections.Counter(); pn = collections.Counter(); n = 0; mods = collections.Counter()
for inst in dg.object_instances:
    o = inst.object
    if o.type != 'MESH': continue
    me = o.data; me.calc_loop_triangles(); t = len(me.loop_triangles); total += t; n += 1
    b = 0 if t < 1000 else 1 if t < 10000 else 2 if t < 50000 else 3 if t < 200000 else 4
    hist[b] += t
    nm = o.original.name; p = nm.split(' | ')[0] if ' | ' in nm else nm.rstrip('.0123456789')
    prefix[p[:40]] += t; pn[p[:40]] += 1
    orig = o.original
    if t > 20000: mods[','.join(sorted(m.type for m in orig.modifiers)) or 'none'] += t
print("JSONH" + json.dumps({"total": total, "meshInstances": n, "trisByObjectSize": {["<1k","1-10k","10-50k","50-200k",">200k"][k]: v for k, v in sorted(hist.items())}, "topFamilies": [[k, v, pn[k]] for k, v in prefix.most_common(18)], "heavyObjectModifiers": mods.most_common(6)}))
