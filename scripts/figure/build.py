"""在项目根目录用 Blender 后台运行。设计空间为毫米、Y 向上、正 Z 朝前。"""

import sys, json, math, bpy, bmesh
from pathlib import Path
import numpy as np
from mathutils import Vector

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).parent))
import sources

sources.check()
dest = Path("art/figure").resolve()
dest.mkdir(parents=True, exist_ok=True)
ops = bpy.ops
A = np.array
norm = np.linalg.norm


def unit(x):
    return x / norm(x)


def smooth(t):
    u = np.clip(t, 0, 1)
    return u * u * (3 - 2 * u)


def vec(x):
    return Vector((x[0], -x[2], x[1])) * 0.001


def reset():
    global rig, bones
    ops.wm.read_factory_settings(use_empty=True)
    bones = {}
    rig = bpy.data.objects.new("Angler", bpy.data.armatures.new("Figure"))
    bpy.context.collection.objects.link(rig)
    bpy.context.view_layer.objects.active = rig
    rig.show_in_front = True
    rig.data.display_type = "STICK"


def joint(name, p, parent=None, tail=None):
    bones[name] = (A(p, dtype=float), parent, tail)


def bind():
    ops.object.mode_set(mode="EDIT")
    for k, (p, parent, end) in bones.items():
        b = rig.data.edit_bones.new(k)
        b.head = vec(p)
        children = [v for n, (v, f, _) in bones.items() if f == k and norm(v - p) > 1]
        b.tail = vec(
            end if end is not None else children[0] if children else p + [0, -18, 0]
        )
        if parent:
            b.parent = rig.data.edit_bones[parent]
    ops.object.mode_set(mode="OBJECT")


def mesh(name, P, F, W, color, uv=None, sub=0, fix=False):
    data = bpy.data.meshes.new(name)
    data.from_pydata([vec(x) for x in P], [], F)
    data.update()
    ob = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(ob)
    ob.parent = rig
    mat = bpy.data.materials.get(color) or bpy.data.materials.new(color)
    mat.diffuse_color = tuple(
        (int(color[i : i + 2], 16) / 255) ** 2.2 for i in (0, 2, 4)
    ) + (1,)
    mat.roughness = 0.81
    data.materials.append(mat)
    groups = {}
    for i, d in enumerate(W):
        top = sorted(((k, w) for k, w in d.items() if w > 1e-5), key=lambda e: -e[1])[
            :4
        ]
        total = sum(v for k, v in top)
        assert total > 0, (name, i, d)
        for k, w in top:
            assert k in bones, k
            if k not in groups:
                groups[k] = ob.vertex_groups.new(name=k)
            groups[k].add([i], float(w / total), "REPLACE")
    layer = data.uv_layers.new(name="UV")
    for l in data.loops:
        i = l.vertex_index
        layer.data[l.index].uv = (
            uv[i][:2]
            if uv is not None
            else ((P[i][0] + P[i][2] * 0.42) / 200, P[i][1] / 200)
        )
    if name == "Shirt":
        # 袖窿的有向距离跟随同一张细分表面，抬臂时线迹与布面不会分离。
        seams = data.uv_layers.new(name="缝位", do_init=False)
        for loop in data.loops:
            row = uv[loop.vertex_index]
            seams.data[loop.index].uv = (row[2] if len(row) > 2 else -200, 0)
    if fix:
        bm = bmesh.new()
        bm.from_mesh(data)
        bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
        bm.to_mesh(data)
        bm.free()
    for p in data.polygons:
        p.use_smooth = True
    if sub:
        mod = ob.modifiers.new("曲面细分", "SUBSURF")
        mod.levels = mod.render_levels = sub
        bpy.context.view_layer.objects.active = ob
        ops.object.modifier_apply(modifier=mod.name)
    mod = ob.modifiers.new("全身绑定", "ARMATURE")
    mod.object = rig
    return ob


def export(name):
    bpy.context.preferences.filepaths.save_version = 0
    bpy.context.view_layer.objects.active = rig
    rig.select_set(True)
    path = str(dest / name)
    if name == "angler":
        ops.wm.save_as_mainfile(filepath=path + ".blend", compress=True)
    ops.export_scene.gltf(
        filepath=path + ".glb",
        export_animations=False,
        export_extras=True,
        export_morph_normal=True,
        export_attributes=True,
    )
    if name == "angler":
        from posed_normals import raised_normals

        raised_normals(path + ".glb")
    n = len(bones)
    ops.wm.read_factory_settings(use_empty=True)
    ops.import_scene.gltf(filepath=path + ".glb")
    arm = next(o for o in bpy.context.scene.objects if o.type == "ARMATURE")
    meshes = [
        o for o in bpy.context.scene.objects if o.type == "MESH" and o.find_armature()
    ]
    print(
        "回读",
        name,
        len(arm.data.bones),
        [(o.name, len(o.data.polygons)) for o in meshes],
    )
    assert len(arm.data.bones) >= n and meshes


def frame(x, y):
    x = unit(x)
    z = unit(np.cross(x, y))
    return np.column_stack((x, np.cross(z, x), z))


def rot(a, b):
    return A(Vector(a).rotation_difference(Vector(b)).to_matrix())


def human(final):
    reset()

    def read(k):
        return Path(".cache/hands/mh-" + k).read_text(encoding="utf8")

    obj = read("base.obj")
    raw = (
        A([r.split()[1:4] for r in obj.splitlines() if r.startswith("v ")], float) * 100
    )
    faces = A(
        [
            [int(k.split("/")[0]) - 1 for k in l.split()[1:]]
            for l in obj.split("g body")[1].split("g ")[0].splitlines()
            if l.startswith("f ")
        ]
    )
    sk = json.loads(read("default.mhskel"))
    weights = json.loads(read("default_weights.mhw"))["weights"]
    v = raw.copy()
    m = np.loadtxt(".cache/asian-male-young.gz")
    v[m[:, 0].astype(int)] += 100 * m[:, 1:]

    def j(k, a=v, point="head"):
        return a[sk["joints"][sk["bones"][k][point]]].mean(0)

    N = 13380
    p = v[:N]

    # 把成人比例定到统一的足底、膝、髋和肩线。候选保留按身高等比缩放的臂长。
    def torso(p):
        x, y, z = p.T
        return np.stack(
            [
                x * 0.99,
                np.interp(y, [-819, 34, 466, 810], [0, 958, 1478, 1800]),
                (z + 10) * 0.99,
            ],
            axis=-1,
        )

    P = torso(p)
    W = [{} for _ in range(N)]
    influence = {}
    for k, items in weights.items():
        a = influence[k] = np.zeros(N)
        for i, w in items:
            if i < N:
                a[i] = w

    def amount(*names):
        return sum(influence[n] for n in names)

    for k, y, parent in [
        ("Root", 0, None),
        ("Hips", 958, "Root"),
        ("Spine", 1050, "Hips"),
        ("Chest", 1200, "Spine"),
        ("Thorax", 1350, "Chest"),
        ("Neck", 1518 if final else 1530, "Thorax"),
        ("Head", 1591 if final else 1580, "Neck"),
        ("Eye", 1699 if final else 1692, "Head"),
    ]:
        joint(
            k,
            [0, y, 121 if k == "Eye" else (-8 if final and k == "Neck" else 0)],
            parent,
        )
    arm = np.zeros(N)
    leg = arm.copy()
    for s, suffix in [(1, "L"), (-1, "R")]:
        end = "." + suffix

        def J(k, *args):
            return j(k + end, *args)

        def add(k, pos, parent, tail=None):
            joint(
                k + suffix,
                pos,
                parent if parent in ("Hips", "Thorax") else parent + suffix,
                tail,
            )

        a, b, c = map(J, ["upperarm01", "lowerarm01", "wrist"])
        u = 296 if final else norm(b - a) * 1.105
        f = 254 if final else norm(c - b) * 1.105
        S = A([s * 178, 1465, 11] if final else [s * 181, 1478, 13])
        E = S + [0, -u, 0]
        E[0] += s * 44
        E = E.astype(float)
        E[1] = S[1] - math.sqrt(u * u - 44**2)
        H = E + [0, -f, 0]
        add("Clav", [s * 19, 1482, 78] if final else [s * 27, 1501, 71], "Thorax", S)
        if final:
            add("Scapula", [s * 36, 1436, -14], "Thorax", [s * 135, 1460, -67])
        add("Upper", S, "Clav", E)
        add("Elbow", E, "Upper")
        add("Fore", E, "Upper", H)
        for i in range(1, 4):
            add("Roll" + str(i), E + (H - E) * i / 4, "Fore", H)
        add("Hand", H, "Fore")
        # 保留旧手部的原始掌骨、虎口和指节尺寸，掌背朝外，拇指朝前。
        basis = frame([0, -1, 0], [0, 0, -1])
        if s < 0:
            basis[:, 2] *= -1

        def local(a):
            return np.column_stack(
                (
                    unit(J("wrist", a) - J("lowerarm01", a)),
                    unit(J("finger5-1", a) - J("finger2-1", a)),
                )
            )

        def mat(a):
            r = frame(*local(a).T)
            r[:, 2] *= s
            return basis @ r.T

        def hand(x):
            return (x - J("wrist", raw)) @ mat(raw).T + H

        for i in range(1, 5):
            add("Palm" + str(i), hand(J("metacarpal" + str(i), raw)), "Hand")
        for i in range(1, 6):
            for k in range(1, 4):
                name = "finger%d-%d" % (i, k)
                add(
                    f"D{i}{k}",
                    hand(J(name, raw)),
                    f"D{i}{k - 1}" if k > 1 else "Hand" if i == 1 else f"Palm{i - 1}",
                    hand(J(name, raw, "tail")),
                )
        upper = amount("upperarm01" + end, "upperarm02" + end)
        fore = amount("lowerarm01" + end, "lowerarm02" + end)
        digits = {
            k: w
            for k, w in influence.items()
            if k.endswith(end) and k.startswith(("wrist", "metacarpal", "finger"))
        }
        fingers = sum(digits.values())
        total = upper + fore + fingers
        arm += total
        ru = rot(b - a, E - S)
        pu = (p - a) @ ru.T
        pu += np.outer(pu @ unit(E - S), unit(E - S)) * (u / norm(b - a) - 1)
        pu += S
        pf = (p - c) @ mat(v).T
        pf[:, 1] *= f / norm(c - b)
        pf += H
        ph = hand(raw[:N])
        # 表带下的椭圆渐变，前臂桡尺旋转分三段过渡。
        x, y, z = (ph - H).T
        r = np.maximum(0.1, np.hypot(z / 28, (x * s + 5) / 21))
        blend = smooth((y + 15) / 38) * smooth((112 - y) / 49)
        ph[:, 0] = H[0] + s * ((s * x + 5) * (1 - blend + blend / r) - 5)
        ph[:, 2] = H[2] + z * (1 - blend + blend / r)
        pf += (ph - pf) * smooth((155 - y) / 70)[:, None]
        P += (pu - torso(p)) * upper[:, None] + (pf - torso(p)) * (fore + fingers)[
            :, None
        ]
        for i in np.where(total > 0)[0]:
            t = smooth((P[i, 1] - E[1] + 55) / 110)
            h = total[i]
            d = W[i]
            d["Upper" + suffix] = t * h
            distal = h * (1 - t)
            vhand = smooth((19 - y[i]) / 32) if P[i, 1] < E[1] - 100 else 0
            for k, w in digits.items():
                if w[i]:
                    name = (
                        "Hand"
                        if k.startswith("wrist")
                        else "Palm" + k[10]
                        if k.startswith("metacarpal")
                        else "D" + k[6] + k[8]
                    )
                    d[name + suffix] = vhand * w[i]
            d["Hand" + suffix] = d.get("Hand" + suffix, 0) + vhand * fore[i]
            roll = np.clip((E[1] - P[i, 1] - 45) / 52, 0, 3)
            for n, key in enumerate(["Fore", "Roll1", "Roll2", "Roll3"]):
                d[key + suffix] = distal * (1 - vhand) * max(0, 1 - abs(roll - n))
            if final and abs(P[i, 1] - E[1]) < 55:
                mid = 0.8 * 4 * t * (1 - t)
                for k in d:
                    d[k] *= 1 - mid
                d["Elbow" + suffix] = mid * h
        hip, knee, foot = map(J, ["upperleg01", "lowerleg01", "foot"])
        A0 = A([s * 96, 958, 0])
        B = A([s * 96, 513, 0])
        C = A([s * 96, 74, 0])
        add("Thigh", A0, "Hips", B)
        add("Knee", B, "Thigh")
        add("Shin", B, "Thigh", C)
        add("Foot", C, "Shin", [s * 96, 26, 135])
        add("Toe", [s * 96, 26, 135], "Foot", [s * 96, 23, 195])
        thigh = amount("upperleg01" + end, "upperleg02" + end)
        shin = amount("lowerleg01" + end, "lowerleg02" + end)
        toe = sum(
            w for k, w in influence.items() if k.endswith(end) and k.startswith("toe")
        )
        sole = amount("foot" + end)
        leg += thigh + shin + sole + toe
        for weight, a0, a1, b0, b1 in [
            (thigh, hip, knee, A0, B),
            (shin, knee, foot, B, C),
        ]:
            r = (p - a0) @ rot(a1 - a0, b1 - b0).T * 1.045
            r[:, 1] *= norm(b1 - b0) / norm(a1 - a0) / 1.045
            P += (r + b0 - torso(p)) * weight[:, None]
        P += ((p - foot) * 1.113 + C - torso(p)) * (sole + toe)[:, None]
        for i in np.where(thigh + shin + toe + sole > 0)[0]:
            d = W[i]
            t = smooth((P[i, 1] - B[1] + 75) / 150)
            mid = 3.2 * t * (1 - t) if final else 0
            d["Thigh" + suffix] = (thigh[i] + shin[i]) * t * (1 - mid)
            d["Shin" + suffix] = (thigh[i] + shin[i]) * (1 - t) * (1 - mid)
            d["Knee" + suffix] = (thigh[i] + shin[i]) * mid
            d["Foot" + suffix] = sole[i]
            d["Toe" + suffix] = toe[i]
            if P[i, 1] < 1:
                P[i, 1] = 0
        for i, w in enumerate(amount("clavicle" + end, "shoulder01" + end)):
            if w:
                W[i]["Clav" + suffix] = w
    for i, (_, y, _) in enumerate(P):
        left = max(0, 1 - sum(W[i].values()))
        keys = ["Hips", "Spine", "Chest", "Thorax", "Neck", "Head"]
        t = np.interp(y, [990, 1110, 1270, 1430, 1545, 1580], range(6))
        for n, key in enumerate(keys):
            if abs(t - n) < 1:
                W[i][key] = left * (1 - abs(t - n))
    if final:
        from anatomy import join, sculpt, shorts, ears, neckline

        P, faces, crown = join(P, faces, arm, W)
    for i, (x, y, z) in enumerate(P):
        if not final and y > 1490 and y < 1640 and abs(x) < 92:
            t = smooth((y - 1490) / 54)
            P[i, 2] = z + t * (np.clip(z, -40, 76) - z)
            P[i, 0] = x + t * (np.clip(x, -51, 51) - x)
    bind()
    # 依衣物覆盖范围分面，白模保留完整的上下肢。头罩取代原有面部。
    regions = {}
    for face in faces:
        x, y, z = P[face].mean(0)
        if not final and y > 1618:
            continue
        key = (
            ("Arms" if y < 1120 else "Biceps")
            if arm[face].mean() > 0.45
            else "Neckline"
            if (
                y > 1482
                and abs(x) < 84
                and z < 103
                and z > -62
                or final
                and y > 1410
                and abs(x) < 72
                and z > 38
            )
            else "Feet"
            if y < 115
            else "Legs"
            if y < 695
            else "Shorts"
            if y < 1030
            else "Body"
        )
        regions.setdefault(key, []).append(face)
    if final:
        regions["Crown"] = crown.tolist()
    # 在同一张拓扑上完成细分后才按材质拆分，边界上的位置、法线和权重完全共用。
    fs = [f for region in regions.values() for f in region]
    ids, ix = np.unique(fs, return_inverse=True)
    ob = mesh("Skin", P[ids], ix.reshape(-1, 4).tolist(), [W[i] for i in ids], "d8af90")
    ob.data.materials.clear()
    start = 0
    for k, (key, group) in enumerate(regions.items()):
        material = bpy.data.materials.new(key)
        material.diffuse_color = (0.69, 0.445, 0.307, 1)
        material.roughness = 0.72
        ob.data.materials.append(material)
        for i in range(start, start + len(group)):
            ob.data.polygons[i].material_index = k
        start += len(group)
    bpy.context.view_layer.objects.active = ob
    mod = ob.modifiers.new("统一细分", "SUBSURF")
    mod.levels = mod.render_levels = 1
    ops.object.modifier_move_to_index(modifier=mod.name, index=0)
    ops.object.modifier_apply(modifier=mod.name)
    from tailoring import head

    if final:
        sculpt(ob)
        from shoulder import refine

        refine(ob)
        from armature_fit import fit

        fit(ob)
        shorts(ob)
        ears(mesh)
        neckline(ob)
        from correct import correct_skin

        correct_skin(ob)
    else:
        head(mesh)
    if final and "--dress" in sys.argv:
        from garment import dress

        dress(mesh, bones)
    export("angler" if final else "makehuman")


if "--all" in sys.argv:
    from quaternius import candidate

    candidate(reset, bind, joint, export, mesh)
    human(False)
human(True)
