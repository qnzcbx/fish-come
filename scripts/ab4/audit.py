"""只读检查母版及 GLB 回读的绑定坐标与权重分布。"""

import bpy, json
from pathlib import Path

d = Path("artifacts/05-A-R7-AB-4/rig")
d.mkdir(parents=True, exist_ok=True)
for src in ["angler.blend", "angler.glb", "runtime/tall.glb", "runtime/balanced.glb"]:
    path = str((Path("art/figure") / src).resolve())
    if src.endswith("blend"):
        bpy.ops.wm.open_mainfile(filepath=path, load_ui=False)
    else:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        bpy.ops.import_scene.gltf(filepath=path)
    rig = max(
        (o for o in bpy.context.scene.objects if o.type == "ARMATURE"),
        key=lambda o: len(o.data.bones),
    )
    data = {"file": src, "bones": {}, "meshes": {}}
    for b in rig.data.bones:
        data["bones"][b.name] = dict(
            parent=b.parent and b.parent.name,
            head=list(b.head_local),
            end=list(b.tail_local),
            rest=[list(row) for row in b.matrix_local],
            initial=list(rig.pose.bones[b.name].rotation_quaternion),
        )
    for o in bpy.context.scene.objects:
        if o.type != "MESH" or not o.vertex_groups:
            continue
        m = o.data
        weights = {}
        regions = {}
        bad = 0
        tr = rig.matrix_world.inverted() @ o.matrix_world
        centers = [
            (n, rig.data.bones[n].head_local)
            for n in ("UpperL", "ForeL", "HandL", "UpperR", "ForeR", "HandR")
        ]
        for v in m.vertices:
            p = tr @ v.co
            near = [
                n
                for n, c in centers
                if (p - c).length < (0.105 if n.startswith("Upper") else 0.065)
            ]
            total = 0
            for g in v.groups:
                if g.weight <= 0:
                    continue
                name = o.vertex_groups[g.group].name
                total += g.weight
                rec = weights.setdefault(name, [0, 0, 0])
                rec[0] += 1
                rec[1] += g.weight
                rec[2] = max(rec[2], g.weight)
                for n in near:
                    zone = regions.setdefault(n, {})
                    zone[name] = zone.get(name, 0) + g.weight
            bad += int(abs(total - 1) > 0.001)
        data["meshes"][o.name] = dict(
            count=len(m.vertices),
            bad=bad,
            weights=weights,
            regions=regions,
            keys=[k.name for k in m.shape_keys.key_blocks] if m.shape_keys else [],
        )
    (d / (Path(src).name + ".json")).write_text(json.dumps(data, indent=1), "utf8")
    print(src, len(data["bones"]), list(data["meshes"]))
