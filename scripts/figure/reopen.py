"""核查可编辑的 Blender 文件，以及不带外部依赖的 GLB。"""

import sys
import bpy
import json
from pathlib import Path

root = Path("art/figure").resolve()
bpy.ops.wm.open_mainfile(filepath=str(root / "angler.blend"), load_ui=False)
objects = bpy.context.scene.objects
rig = objects["Angler"]
assert len(rig.data.bones) == 74
out = {}
if "--study" in sys.argv:
    names = ["Neck", "Head", "Eye", "ClavL", "UpperL", "ForeL", "HandL"]
    out["joints"] = {
        name: [round(1000 * x, 2) for x in rig.data.bones[name].head_local]
        for name in names
    }
    skin = objects["Skin"]
    shoulder = [
        v
        for v in skin.data.vertices
        if 1.34 < v.co.z < 1.54 and 0.065 < abs(v.co.x) < 0.217
    ]
    errors = [abs(1 - sum(g.weight for g in v.groups)) for v in shoulder]
    assert max(errors) < 0.0001
    out["shoulder"] = dict(
        vertices=len(shoulder),
        max_error=max(errors),
        max_influences=max(sum(g.weight > 1e-5 for g in v.groups) for v in shoulder),
    )
    assert {"ReachL", "ReachR", "Raise", "Flex", "Check", "Seated", "Grip"} <= set(
        skin.data.shape_keys.key_blocks.keys()
    )
for name in ["Skin", "Shirt", "Pants", "ShoeLeatherL", "ShoeLeatherR"]:
    ob = objects[name]
    assert ob.find_armature() == rig
    keys = ob.data.shape_keys
    names = list(keys.key_blocks.keys()) if keys else []
    if name in ("Shirt", "Pants"):
        assert "Seated" in names
    out[name] = dict(points=len(ob.data.vertices), shapes=names)
for path in root.glob("*.glb"):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(path))
    objects = bpy.context.scene.objects
    rig = next(o for o in objects if o.type == "ARMATURE")
    # 回读时 Blender 会给骨架添加 Icosphere 控制器，仅核对 GLB 内实际声明的网格。
    with path.open("rb") as f:
        f.seek(12)
        size = int.from_bytes(f.read(4), "little")
        assert f.read(4) == b"JSON"
        scene = json.loads(f.read(size))
    assert len(scene["skins"]) == 1
    assert not any("uri" in b for b in scene["buffers"])
    nodes = [n for n in scene["nodes"] if "mesh" in n]
    assert len(nodes) == len(scene["meshes"])
    assert all(n.get("skin") == 0 for n in nodes)
    meshes = [objects[n["name"]] for n in nodes]
    assert all(o.find_armature() == rig for o in meshes)
    out[path.name] = dict(
        bones=len(rig.data.bones),
        meshes=len(meshes),
        triangles=sum(len(o.data.polygons) for o in meshes),
    )
out["blender"] = bpy.app.version_string
file = Path(
    "artifacts/05-A-study/blender.json"
    if "--study" in sys.argv
    else "artifacts/05-A-R4/perf/blender.json"
)
file.parent.mkdir(parents=True, exist_ok=True)
file.write_text(json.dumps(out, ensure_ascii=False, indent=2), encoding="utf8")
print(out)
