"""在完整母版上重定标第二体型，保留全部形态键、UV 和服装分区。"""

import bpy, json, sys

sys.dont_write_bytecode = True
from pathlib import Path
import numpy as np

base = Path("art/figure").resolve()
dest = base / "runtime"
dest.mkdir(exist_ok=True)
out = Path("artifacts/05-A-R6/body-variants").resolve()
out.mkdir(parents=True, exist_ok=True)
ops = bpy.ops
ops.wm.open_mainfile(filepath=str(base / "angler.blend"), load_ui=False)
bpy.context.preferences.filepaths.save_version = 0
rig = bpy.data.objects["Angler"]


def record(name):
    bones = {
        b.name: dict(
            parent=b.parent.name if b.parent else None,
            length=b.length,
            head=list(b.head_local),
            end=list(b.tail_local),
            rest=[list(row) for row in b.matrix_local],
        )
        for b in rig.data.bones
    }
    assert len(bones) == 74
    mesh = bpy.data.objects["Skin"].data
    # 保存头模与颈缘的共享边界，便于替换时恢复接缝与权重。
    crown = mesh.materials.find("Crown")
    face_sets = [set(), set()]
    for f in mesh.polygons:
        face_sets[int(f.material_index == crown)].update(f.vertices)
    edges = face_sets[0] & face_sets[1]
    seam = [
        (e.vertices[0], e.vertices[1])
        for e in mesh.edges
        if all(i in edges for i in e.vertices)
    ]
    (out / (name + ".json")).write_text(
        json.dumps(
            dict(
                bones=bones,
                seam=seam,
                ring={i: list(mesh.vertices[i].co) for i in edges},
                height=max(v.co.z for v in mesh.vertices)
                - min(v.co.z for v in mesh.vertices),
            ),
            indent=1,
        )
    )
    print(name, "颈缘", len(edges), "头部材质", crown)


record("master")


# 分段尺寸以米为单位。足部和掌心横截面保持，腿增加 36 毫米，躯干增加 14 毫米。
def arm(n):
    return n.startswith(("Upper", "Fore", "Roll", "Elbow", "Palm", "D", "Hand"))


def fit(xyz, a):
    x, y, h = xyz.T
    leg = np.interp(h, [0.105, 0.513, 0.90, 1.445], [0, 0.017, 0.036, 0.050])
    waist = np.interp(
        h, [0.78, 0.96, 1.16, 1.34, 1.465, 1.52], [0, 0.018, 0.052, 0.019, 0, 0]
    )
    shoulder = np.interp(h, [1.33, 1.465, 1.56], [0, 0.005, 0]) * np.clip(
        (abs(x) - 0.075) / 0.10, 0, 1
    )
    # 手臂按所属骨链独立处理。肩、肘、腕及指尖的纵向位移分别计算。
    distal = np.interp(
        h, [0.73, 0.84, 0.918, 1.172, 1.465], [0.029, 0.033, 0.033, 0.041, 0.050]
    )
    xyz[:, 0] = (
        x + (np.sign(x) * shoulder - x * waist) * (1 - a) + np.sign(x) * a * 0.005
    )
    xyz[:, 1] = y * (1 - waist * (1 - a) * 0.64)
    xyz[:, 2] = h + leg * (1 - a) + distal * a
    return xyz


for ob in bpy.context.scene.objects:
    if ob.type != "MESH":
        continue
    assert ob.find_armature() == rig and ob.matrix_world.is_identity
    mesh = ob.data
    groups = [arm(g.name) for g in ob.vertex_groups]
    a = np.array(
        [
            min(1, sum(g.weight for g in v.groups if groups[g.group]))
            for v in mesh.vertices
        ]
    )

    def adjust(v):
        xyz = np.empty(len(v) * 3, dtype=np.float32)
        v.foreach_get("co", xyz)
        fit(xyz.reshape(-1, 3), a)
        v.foreach_set("co", xyz)

    if mesh.shape_keys:
        for key in mesh.shape_keys.key_blocks:
            adjust(key.data)
        for v, k in zip(mesh.vertices, mesh.shape_keys.key_blocks[0].data):
            v.co = k.co
    else:
        adjust(mesh.vertices)
    mesh.update()
bpy.context.view_layer.objects.active = rig
ops.object.mode_set(mode="EDIT")
for b in rig.data.edit_bones:
    # 同一关节用完全相同的位移，避免改变手背与腕部绑定。
    for prop in ("head", "tail"):
        a = arm(b.name) or (b.name.startswith("Clav") and prop == "tail")
        setattr(b, prop, fit(np.array([getattr(b, prop)]), float(a))[0])
ops.object.mode_set(mode="OBJECT")
record("tall")
ops.wm.save_as_mainfile(filepath=str(out / "tall.blend"), compress=True)
path = str(dest / "tall.glb")
ops.export_scene.gltf(
    filepath=path,
    export_animations=False,
    export_extras=True,
    export_morph_normal=True,
    export_attributes=True,
)
sys.path.insert(0, str(Path("scripts/figure").resolve()))
from posed_normals import raised_normals

raised_normals(path)
ops.wm.read_factory_settings(use_empty=True)
ops.import_scene.gltf(filepath=path)
assert (
    len(next(o for o in bpy.context.scene.objects if o.type == "ARMATURE").data.bones)
    == 74
)
