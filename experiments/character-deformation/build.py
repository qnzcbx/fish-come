"""以完整母版派生 B、C。只向实验目录写入文件。"""

import sys, json, math
from pathlib import Path
import bpy, numpy as np
from mathutils import Matrix

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from audit import here, root, masters

sys.path.insert(0, str(root / "scripts/figure"))
from posed_normals import raised_normals

dest = here / "models"
dest.mkdir(exist_ok=True)


def points(v):
    a = np.empty(3 * len(v), np.float32)
    v.foreach_get("co", a)
    return a.reshape(-1, 3).astype(float)


def coord(v, a):
    v.foreach_set("co", np.ascontiguousarray(a, dtype=np.float32).ravel())


def smooth(x):
    x = np.clip(x, 0, 1)
    return x * x * (3 - 2 * x)


def head(n):
    return np.array(rig.data.bones[n].head_local)


def bind(obj):
    # 内襞保留较长的混合区，外侧的骨性标志由半角骨承托。
    g = obj.vertex_groups
    changed = 0
    for v in obj.data.vertices:
        x, y, z = v.co
        side = "L" if x > 0 else "R"
        knee = z < 0.79
        name = ("Knee" if knee else "Elbow") + side
        if name not in g:
            continue
        center = rig.data.bones[name].head_local
        dz = z - center.z
        names = [
            n + side
            for n in (
                ["Thigh", "Knee", "Shin"]
                if knee
                else ["Upper", "Elbow", "Fore", "Roll1", "Roll2", "Roll3"]
            )
        ]
        if abs(dz) > (0.095 if knee else 0.23):
            continue
        if not all(g[u.group].name in names for u in v.groups) or not v.groups:
            continue
        if not knee and dz < -0.062:
            if obj != skin:
                continue
            # 让旋转覆盖桡尺骨全长，腕端保留一段刚性手表接触区。
            q = min(3, max(0, (-dz - 0.052) / 0.055))
            w = [0, 0] + [max(0, 1 - abs(q - j)) for j in range(4)]
        else:
            outer = max(-1, min(1, (y - center.y) * (-16 if knee else 27)))
            width = (0.083 if knee else 0.058) * (1 - 0.12 * outer)
            t = float(smooth(0.5 + 0.5 * dz / width))
            mid = (0.77 + 0.19 * outer) * 4 * t * (1 - t)
            w = [(1 - mid) * t, mid, (1 - mid) * (1 - t)]
        for i in [u.group for u in v.groups]:
            g[i].remove([v.index])
        for n, b in zip(names, w):
            if b > 1e-7:
                g[n].add([v.index], b, "REPLACE")
        changed += 1
    return changed


def carve():
    # 骨架定位的局部雕刻。变更同步进入原形态，避免切换时丢失基础修形。
    p = points(skin.data.vertices)
    d = np.zeros_like(p)
    for side, s in [("L", 1), ("R", -1)]:
        x, y, z = (p - head("Upper" + side)).T
        x = x * s

        def bell(a, b, c):
            return np.exp(-a * a - b * b - c * c)

        cap = bell((x - 0.009) / 0.061, y / 0.078, (z + 0.03) / 0.069)
        back = bell((x + 0.074) / 0.051, (y - 0.08) / 0.04, (z + 0.032) / 0.085)
        d[:, 1] -= 0.039 * y * cap + 0.0023 * back
        d[:, 2] += 0.0022 * bell((x + 0.013) / 0.048, y / 0.05, (z - 0.028) / 0.039)
        biceps = bell((x - 0.029) / 0.039, (y + 0.03) / 0.032, (z + 0.162) / 0.073)
        triceps = bell((x - 0.022) / 0.039, (y - 0.039) / 0.037, (z + 0.139) / 0.09)
        d[:, 1] += 0.0027 * triceps - 0.0032 * biceps
        d[:, 0] += s * 0.0022 * bell((x - 0.069) / 0.026, y / 0.043, (z + 0.11) / 0.064)
    for k in skin.data.shape_keys.key_blocks:
        coord(k.data, points(k.data) + d)
    coord(skin.data.vertices, p + d)
    skin.data.update()


def pose(deg):
    for pb in rig.pose.bones:
        pb.matrix_basis.identity()
    bpy.context.view_layer.update()
    for side in "LR":
        for name, f in [("Fore", -1), ("Elbow", -0.5), ("Shin", 1), ("Knee", 0.5)]:
            b = rig.pose.bones[name + side]
            t = Matrix.Translation(b.bone.head_local)
            b.matrix = (
                t
                @ Matrix.Rotation(math.radians(f * deg), 4, "X")
                @ t.inverted()
                @ b.bone.matrix_local
            )
    bpy.context.view_layer.update()


def matrices():
    return {b.name: b.matrix @ b.bone.matrix_local.inverted() for b in rig.pose.bones}


def evaluate(dq=False):
    skin.modifiers[0].use_deform_preserve_volume = dq
    bpy.context.view_layer.update()
    return points(
        skin.evaluated_get(bpy.context.evaluated_depsgraph_get()).data.vertices
    )


def bake(deg):
    # 仅从可逆的关节带抽取双四元数残差，转回绑定空间，避免运行时引入另一套着色器。
    pose(deg)
    p = points(skin.data.vertices)
    dq = evaluate(True)
    lbs = evaluate()
    mats = matrices()
    groups = np.array([np.array(mats[g.name])[:3, :3] for g in skin.vertex_groups])
    m = np.zeros((len(p), 3, 3))
    for v in skin.data.vertices:
        for w in v.groups:
            m[v.index] += groups[w.group] * w.weight
    results = {}
    for side in "LR":
        for joint in ["Elbow", "Knee"]:
            knee = joint == "Knee"
            c = head(joint + side)
            x, y, z = (p - c).T
            sign = -1 if knee else 1
            r = 0.065 if knee else 0.04
            region = (
                (np.abs(z) < r * 2.15) & (np.abs(x) < r * 1.42) & (np.abs(y) < r * 1.72)
            )
            idx = np.flatnonzero(region)
            u = x[idx] / r
            v = y[idx] / r * sign
            h = z[idx] / r
            fall = smooth((2.15 - np.abs(h)) / 0.88) * smooth((1.42 - np.abs(u)) / 0.34)
            ext = smooth((v + 0.52) / 1.16)
            shift = (dq - lbs)[idx] * (fall * (0.12 + 0.34 * ext))[:, None]
            # 肘尖与髌骨向外托起，内侧肌腹沿横向让位，保留浅沟。
            rot = np.array(Matrix.Rotation(math.radians(-sign * deg / 2), 3, "X"))
            tip = np.exp(
                -(((h - (0.1 if knee else -0.08)) / 0.54) ** 2) - (u / 0.61) ** 2
            )
            inner = np.exp(-((h / 0.69) ** 2)) * (1 - ext)
            shift += ((0.024 * r * tip * ext + 0.035 * r * inner) * fall * sign)[
                :, None
            ] * rot[:, 1]
            shift[:, 0] += fall * r * u * 0.045 * inner
            # 内弯两端以半角坐标投影到同一截面。限制向内翻折的深度，让皮肤在屈曲时压短。
            tangent = rot[:, 2]
            inward = -sign * rot[:, 1]
            rel = lbs[idx] + shift - c
            fossa = smooth((0.08 - v) / 0.66) * fall
            radius = np.sqrt(np.clip(1 - (u / 1.22) ** 2, 0, 1))
            target = r * (1.69 if deg == 90 else 1.93) * radius
            if knee:
                target *= 0.81
                fossa *= 0.38
            rise = target - rel @ inward
            rise = 0.5 * (rise + np.sqrt(rise * rise + 0.000012))
            shift += (fossa * rise)[:, None] * inward
            axial = h * r * (0.23 if deg == 90 else 0.11) - rel @ tangent
            shift += (fossa * 0.78 * axial)[:, None] * tangent
            # 沿同一片连通表面扩散修正量，消除材质切口两侧的法线尖峰。
            table = np.full(len(p), -1, dtype=int)
            table[idx] = np.arange(len(idx))
            pair = np.empty(len(skin.data.edges) * 2, np.int32)
            skin.data.edges.foreach_get("vertices", pair)
            edges = table[pair.reshape(-1, 2)]
            edges = edges[(edges >= 0).all(axis=1)]
            i, j = np.concatenate([edges, edges[:, ::-1]]).T
            count = np.maximum(1, np.bincount(i, minlength=len(idx)))[:, None]
            for _ in range(5):
                accum = np.zeros_like(shift)
                np.add.at(accum, i, shift[j])
                shift = 0.46 * shift + 0.54 * accum / count
            local = np.linalg.solve(m[idx], shift[:, :, None])[:, :, 0]
            local *= np.minimum(
                1,
                (0.010 + 0.029 * fossa)
                / np.maximum(np.linalg.norm(local, axis=1), 1e-8),
            )[:, None]
            key = skin.shape_key_add(name=joint + str(deg) + side, from_mix=False)
            key.value = 0
            q = p.copy()
            q[idx] += local
            coord(key.data, q)
            results[key.name] = {
                "vertices": len(idx),
                "max_mm": round(np.linalg.norm(local, axis=1).max() * 1000, 3),
                "dq_mm": round(np.linalg.norm((dq - lbs)[idx], axis=1).max() * 1000, 3),
            }
    return results


def check(label):
    pose(90)
    if label == "C":
        for key in skin.data.shape_keys.key_blocks:
            if "90" in key.name:
                key.value = 1
    xyz = points(skin.data.vertices)
    post = evaluate()
    # 对照从绑定坐标定位，允许 glTF 按材质与法线拆点。
    idx = []
    for joint in ["ElbowL", "KneeL", "ElbowR", "KneeR", "UpperL", "HandL"]:
        near = np.where(np.linalg.norm(xyz - head(joint), axis=1) < 0.105)[0]
        idx.extend(near[:: max(1, len(near) // 28)])

    def convert(p):
        return np.round(p[idx][:, [0, 2, 1]] * [1, 1, -1], 7).tolist()

    result = [convert(xyz), convert(post)]
    for k in skin.data.shape_keys.key_blocks[1:]:
        k.value = 0
    pose(0)
    return result


def export(label):
    path = dest / (label + str(height))
    bpy.context.preferences.filepaths.save_version = 0
    bpy.context.view_layer.objects.active = rig
    rig.select_set(True)
    bpy.ops.wm.save_as_mainfile(filepath=str(path.with_suffix(".blend")), compress=True)
    file = str(path.with_suffix(".glb"))
    bpy.ops.export_scene.gltf(
        filepath=file,
        export_animations=False,
        export_extras=True,
        export_morph_normal=True,
        export_attributes=True,
    )
    raised_normals(file)


stats = {}
for height in [185, 180]:
    bpy.ops.wm.open_mainfile(filepath=str(masters[height]), load_ui=False)
    rig = bpy.data.objects["Angler"]
    skin = bpy.data.objects["Skin"]
    for sk in bpy.data.shape_keys:
        for k in sk.key_blocks[1:]:
            k.value = 0
    data = stats[height] = {}
    data["A"] = check("A")
    data["changed"] = {
        o.name: bind(o)
        for o in bpy.context.scene.objects
        if o.type == "MESH"
        and o.name in ("Skin", "Shirt", "ShirtSeams", "Pants", "PantsSeams")
    }
    data["B"] = check("B")
    export("B")
    carve()
    data["keys"] = {a: bake(a) for a in [90, 135]}
    data["C"] = check("C")
    export("C")
    (here / "blender.json").write_text(json.dumps(stats), encoding="utf8")
