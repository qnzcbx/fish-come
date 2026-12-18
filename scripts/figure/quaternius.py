"""保留原版 T 姿和变形组，统一到引擎的骨骼命名与米制。"""


def candidate(reset, bind, joint, export, mesh):
    import bpy, numpy as np
    from pathlib import Path

    reset()
    bpy.ops.import_scene.gltf(filepath=str(Path(".cache/q.glb").resolve()))
    obj = bpy.data.objects["SuperHero_Male"]
    arm = obj.find_armature()

    def point(p):
        return np.array([p.x, p.z, -p.y]) * 1000

    points = np.array([point(obj.matrix_world @ v.co) for v in obj.data.vertices])
    shift = np.array([0, points[:, 1].min(), -36])
    scale = 1800 / np.ptp(points[:, 1])
    names = dict(
        root="Root",
        pelvis="Hips",
        spine_01="Spine",
        spine_02="Chest",
        spine_03="Thorax",
        neck_01="Neck",
        Head="Head",
    )
    for side in "lr":
        for name, new in dict(
            clavicle="Clav",
            upperarm="Upper",
            lowerarm="Fore",
            hand="Hand",
            thigh="Thigh",
            calf="Shin",
            foot="Foot",
            ball="Toe",
        ).items():
            names[name + "_" + side] = new + side.upper()
        for i, d in enumerate(["thumb", "index", "middle", "ring", "pinky"]):
            for k in range(1, 4):
                names[f"{d}_0{k}_{side}"] = f"D{i + 1}{k}" + side.upper()
    for name, key in names.items():
        b = arm.data.bones[name]
        joint(
            key,
            (point(arm.matrix_world @ b.head_local) - shift) * scale,
            names[b.parent.name] if b.parent else None,
            (point(arm.matrix_world @ b.tail_local) - shift) * scale,
        )
    joint("Eye", [0, 1688, 126], "Head")
    W = [
        {
            names[obj.vertex_groups[g.group].name]: g.weight
            for g in v.groups
            if obj.vertex_groups[g.group].name in names
        }
        for v in obj.data.vertices
    ]
    print("补全无权重点", sum(not w for w in W))
    valid = np.array([bool(w) for w in W])
    for i in np.where(~valid)[0]:
        W[i] = W[
            np.argmin(
                np.where(valid, np.linalg.norm(points - points[i], axis=1), np.inf)
            )
        ]
    F = [list(f.vertices) for f in obj.data.polygons]
    for o in list(bpy.context.scene.objects):
        if o.name != "Angler":
            bpy.data.objects.remove(o, do_unlink=True)
    bpy.context.view_layer.objects.active = bpy.data.objects["Angler"]
    bind()
    mesh("Study", (points - shift) * scale, F, W, "ede0d4")
    export("quaternius")
