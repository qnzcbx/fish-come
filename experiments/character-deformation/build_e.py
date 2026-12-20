"""以 D 成品为只读母版，沿肱骨局部截面重分配上臂体积和旋转。"""

import sys, json
from pathlib import Path
import bpy, numpy as np

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from weight_study import open_source, b
from build import points, coord, head, bell, smooth


def helpers():
    rig = b.rig
    bpy.context.view_layer.objects.active = rig
    rig.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    for side in "LR":
        bones = rig.data.edit_bones
        upper = bones["Upper" + side]
        new = bones.new("Humerus" + side)
        new.head = upper.head
        new.tail = upper.head.lerp(upper.tail, 0.56)
        new.roll = upper.roll
        new.parent = upper.parent
        new.use_deform = True
    bpy.ops.object.mode_set(mode="OBJECT")


def segment(p, side):
    base = head("Upper" + side)
    long = head("Fore" + side) - base
    t = (p - base) @ long / (long @ long)
    s = 1 if side == "L" else -1
    lat = np.array([-s * long[2], 0, s * long[0]]) / np.linalg.norm(long)
    x = (p - base) @ lat / b.scale
    y = (p - base)[:, 1] / b.scale
    return t, x, y, lat


def share_arm(obj):
    p = points(obj.data.vertices)
    groups = obj.vertex_groups
    total = 0
    for side in "LR":
        name = "Upper" + side
        if not groups.get(name):
            continue
        uid = groups[name].index
        part = groups.new(name="Humerus" + side)
        t, x, y, lat = segment(p, side)
        # 肩袖跟随摆动，远端渐进接手轴转。使肘部仍完全由肱骨、半角骨与前臂承担。
        share = smooth((0.86 - t - 0.018 * np.tanh(y / 0.044)) / 0.537)
        for i in np.flatnonzero((share > 0.001) & (t > -0.36) & (abs(x) < 0.125)):
            i = int(i)
            v = obj.data.vertices[i]
            old = next((g.weight for g in v.groups if g.group == uid), 0.0)
            if old < 0.0003:
                continue
            w = {g.group: g.weight for g in v.groups}
            portion = share[i]
            if len(w) == 4:
                # 肩根仍由四个解剖区支撑。进入交接段才合并不足千分之三的尾权重，
                # 防止把四影响的所有顶点突然切到另一根骨，在三角肌下沿留下阶梯。
                others = [j for j in w if j != uid]
                least = min(others, key=w.get)
                if w[least] > 0.003 or portion > 0.997:
                    if portion < 0.5:
                        continue
                    portion = 1.0
                else:
                    best = max((j for j in others if j != least), key=w.get)
                    groups[least].remove([i])
                    groups[best].add([i], float(w[best] + w[least]), "REPLACE")
            if portion > 0.999:
                portion = 1.0
                groups[uid].remove([i])
            else:
                groups[uid].add([i], float(old * (1 - portion)), "REPLACE")
            part.add([i], float(old * portion), "REPLACE")
            total += 1
    return total


def sculpt():
    skin = b.skin
    mesh = skin.data
    p = points(mesh.vertices)
    keys = mesh.shape_keys.key_blocks
    change = np.zeros_like(p)
    additions = {}
    folds = {}
    for side, s in [("L", 1), ("R", -1)]:
        t, x, y, lat = segment(p, side)
        # 躯干与上臂在垂臂时相距仅数毫米，用原始蒙皮标签隔开两层。
        influence = np.array(
            [
                sum(
                    g.weight
                    for g in v.groups
                    if skin.vertex_groups[g.group].name
                    in ("Upper" + side, "Elbow" + side, "Fore" + side)
                )
                for v in mesh.vertices
            ]
        )
        arm = (
            smooth((influence - 0.045) / 0.65)
            * smooth((t + 0.16) / 0.31)
            * smooth((1.06 - t) / 0.27)
        )
        medial = smooth((0.002 - x) / 0.042)
        posterior = smooth((y + 0.01) / 0.056)
        anterior = smooth((0.011 - y) / 0.055)
        # 三角肌止点是斜向的，后束更长，肱肌向肘外上髁延伸。独立约束四个半径。
        length = t + 0.076 * np.tanh(-y / 0.051)
        width = (
            0.0050 * bell((length - 0.347) / 0.153)
            - 0.0031 * bell((t - 0.567) / 0.178)
            + 0.0006 * bell((t - 0.79) / 0.082)
        )
        inside = (
            0.0038 * bell((t - 0.378) / 0.117)
            - 0.0039 * bell((t - 0.452) / 0.084)
            - 0.0045 * bell((t - 0.566) / 0.179)
        )
        depth = -0.0097 * bell((t - 0.24) / 0.235) - 0.0043 * bell((t - 0.557) / 0.28)
        chest = 0.0007 * bell((t - 0.37) / 0.16) - 0.0057 * bell((t - 0.68) / 0.24)
        dx = (width * smooth(x / 0.039) - inside * medial) * arm
        dy = (depth * posterior - chest * anterior) * arm
        change += dx[:, None] * lat
        change[:, 1] += dy
        # 腋襞向肋侧展开，后襞低于前襞。肩胛内侧缘单独过渡，不在后背加球体。
        fold = bell((x + 0.043) / 0.026, (t - 0.258) / 0.142)
        change[:, 1] += fold * (0.0026 * posterior - 0.002 * anterior)
        change[:, 0] += s * 0.0028 * fold * smooth((0.6 - influence) / 0.48)
        move = np.zeros_like(p)
        belly = bell((t - 0.49) / 0.233, (x + 0.006) / 0.042)
        move[:, 1] = arm * (
            -0.0036 * belly * anterior + 0.0019 * posterior * bell((t - 0.414) / 0.217)
        )
        move += (
            lat
            * (
                arm
                * (
                    0.0023 * bell((t - 0.62) / 0.25) * smooth(x / 0.038)
                    - 0.0025 * bell((t - 0.45) / 0.215) * medial
                )
            )[:, None]
        )
        move[:, 2] = 0.0039 * belly * arm * anterior
        additions["Brachial" + side] = move
        # 内外旋叠加前伸时，肱三头长头向后腋襞平滑过渡。单侧变化不跨过脊柱。
        move = np.zeros_like(p)
        move[:, 1] = (
            arm * (0.0031 * posterior - 0.0025 * anterior) * bell((t - 0.375) / 0.228)
        )
        move += (
            lat
            * (
                arm
                * (0.0019 * smooth(x / 0.041) - 0.0042 * medial)
                * bell((t - 0.355) / 0.197)
            )[:, None]
        )
        move[:, 1] += (
            0.0029
            * bell((x + 0.085) / 0.048, (y - 0.089) / 0.036, (t - 0.18) / 0.234)
            * smooth((0.75 - influence) / 0.62)
        )
        additions["Axilla" + side] = move
        # 过渡区的原截面有成圈的突阶。只在同层表面沿截面法向收分，保留肘端骨点和腋襞。
        v = change @ lat + x
        w = change[:, 1] + y
        u = v + 0.0035 * smooth((t - 0.18) / 0.24)
        front = smooth((0.016 - w) / 0.034)
        rx = 0.040 + 0.0046 * bell((t - 0.484) / 0.259) + 0.0013 * medial
        ry = (
            0.047
            + 0.0072 * bell((t - 0.403) / 0.29)
            + 0.0024 * front * bell((t - 0.61) / 0.186)
        )
        rho = np.sqrt((u / rx) ** 2 + ((w - 0.001) / ry) ** 2)
        correct = (
            smooth((influence - 0.28) / 0.68)
            * smooth((t - 0.19 - 0.077 * posterior) / 0.224)
            * smooth((0.843 - t) / 0.213)
        )
        correct *= 0.77 * smooth((rho - 0.37) / 0.46)
        ratio = np.clip(1 / np.maximum(rho, 0.2) - 1, -0.27, 0.195) * correct
        change += lat * (u * ratio)[:, None]
        change[:, 1] += (w - 0.001) * ratio
        # 前、后腋襞共享一条薄的过渡带。内侧肌腹不能和胸背牵引在这里叠加挤压。
        transition = (
            smooth((-x - 0.010) / 0.027)
            * smooth((0.473 - t) / 0.182)
            * smooth((t - 0.018) / 0.139)
            * smooth((0.094 + x) / 0.033)
        )
        folds[side] = transition
        change *= (1 - 0.71 * transition)[:, None]
        for tag in ("Axilla", "Brachial"):
            additions[tag + side] *= (1 - 0.96 * transition)[:, None]
    q = p + change * b.scale
    for k in keys:
        delta = points(k.data) - p
        if k.name.startswith("Reach"):
            t, x, y, _ = segment(p, k.name[-1])
            # 旧前伸键还带有整段上臂的轴转与横向位移。只留胸背与肩峰的牵引。
            delta *= (
                1
                - (0.89 * (1 - 0.62 * folds[k.name[-1]]))
                * smooth((t + 0.04) / 0.48)
                * smooth((x + 0.099) / 0.065)
                * smooth((1.29 - t) / 0.36)
            )[:, None]
        if k.name.startswith("Spin"):
            t, x, y, _ = segment(p, k.name[-1])
            delta *= (0.43 + 0.57 * smooth((t - 0.67) / 0.36))[:, None]
        coord(k.data, q + delta)
    coord(mesh.vertices, q)
    for n, v in additions.items():
        k = skin.shape_key_add(name=n, from_mix=False)
        # Blender 新键初值为 1，必须先关闭，避免肘部烘焙和对照采样重复叠加肌腹与腋襞。
        k.value = 0.0
        coord(k.data, q + v * b.scale)
    mesh.update()
    return round(float(np.linalg.norm(change, axis=1).max() * 1000), 2)


def raised(file):
    # 每个样本都从实际屈伸矩阵构建近端肱骨的摆动。旧样本没有近端骨，
    # 若把缺省矩阵当单位阵，抬臂时反求出的法线会在上臂中段翻面。
    raw = bytearray(Path(file).read_bytes())
    size = int.from_bytes(raw[12:16], "little")
    doc = json.loads(raw[20 : 20 + size])

    def values(a, k, n, w):
        buf = doc["bufferViews"][a["bufferView"]]
        start = 28 + size + buf.get("byteOffset", 0) + a.get("byteOffset", 0)
        return np.frombuffer(
            raw, {5126: "f", 5125: "I", 5123: "H", 5121: "B"}[k], n * w, start
        ).reshape(n, w)

    def get(i):
        a = doc["accessors"][i]
        width = {"SCALAR": 1, "VEC3": 3, "VEC4": 4}[a["type"]]
        if "sparse" in a:
            q = a["sparse"]
            ii = q["indices"]
            return values(ii, ii["componentType"], q["count"], 1).ravel(), values(
                q["values"], a["componentType"], q["count"], width
            )
        return np.arange(a["count"]), values(a, a["componentType"], a["count"], width)

    samples = json.loads((b.root / "scripts/figure/sample.json").read_text())
    from mathutils import Matrix, Vector

    for label in ["Raise45", "Raise", "Raise120"]:
        matrices = samples[label].copy()
        for side in "LR":
            upper = np.array(matrices["Upper" + side]).reshape(4, 4).T.copy()
            rel = Matrix(upper.tolist()).to_quaternion()
            q = Matrix(
                np.array(matrices["Clav" + side]).reshape(4, 4).T.tolist()
            ).to_quaternion()
            d = head("Fore" + side) - head("Upper" + side)
            d = Vector((d[0], d[2], -d[1])).normalized()
            carry = ((q @ d).rotation_difference(rel @ d) @ q).slerp(rel, 0.18)
            s = head("Upper" + side)[[0, 2, 1]] * np.array([1, 1, -1])
            mat = upper.copy()
            mat[:3, :3] = np.array(carry.to_matrix())
            mat[:3, 3] += (upper[:3, :3] - mat[:3, :3]) @ s
            matrices["Humerus" + side] = mat.T.ravel()
        bones = np.array(
            [
                np.array(matrices.get(doc["nodes"][i]["name"], np.eye(4)))
                .reshape(4, 4)
                .T
                for i in doc["skins"][0]["joints"]
            ]
        )
        for mesh in doc["meshes"]:
            if mesh["name"] not in ["Skin", "Shirt"]:
                continue
            k = mesh["extras"]["targetNames"].index(label)
            xyz = []
            parts = []
            faces = []
            count = 0
            for prim in mesh["primitives"]:
                attrs = prim["attributes"]
                p, n, w, j = [
                    get(attrs[key])[1]
                    for key in ("POSITION", "NORMAL", "WEIGHTS_0", "JOINTS_0")
                ]
                if not prim.get("targets"):
                    continue
                target = prim["targets"][k]
                m = np.einsum("ij,ijkl->ikl", w, bones[j])
                ids, v = get(target["POSITION"])
                z = p.copy()
                z[ids] += v
                xyz.append((m[:, :3, :3] @ z[:, :, None])[:, :, 0] + m[:, :3, 3])
                faces.append(get(prim["indices"])[1].astype(int).reshape(-1, 3) + count)
                ids, out = get(target["NORMAL"])
                parts.append(
                    (count + ids.astype(int), n[ids], m[ids, :3, :3], out, p[ids])
                )
                count += len(p)
            z = np.concatenate(xyz)
            f = np.concatenate(faces)
            weld = np.unique(np.round(z, 6), axis=0, return_inverse=True)[1].ravel()
            normal = np.zeros_like(z)
            area = np.cross(z[f[:, 1]] - z[f[:, 0]], z[f[:, 2]] - z[f[:, 0]])
            for ids in f.T:
                np.add.at(normal, weld[ids], area)
            for ids, n, m, out, p in parts:
                local = np.linalg.solve(m, normal[weld[ids], :, None])[:, :, 0]
                local /= np.linalg.norm(local, axis=1)[:, None].clip(min=1e-10)
                strength = smooth((abs(p[:, 0]) - 0.065) / 0.088) * smooth(
                    (p[:, 1] - 1.17) / 0.21
                )
                delta = local - n - out
                out += (
                    delta
                    * (
                        strength
                        * np.minimum(
                            0.94, 1 / np.linalg.norm(delta, axis=1).clip(min=0.02)
                        )
                    )[:, None]
                )
                assert np.isfinite(out).all()
    Path(file).write_bytes(raw)


def seam_on_seat():
    # 只处理明线的承重样本。以管线的边界环开始逐环走访，将平滑的中心路径投回外裤片。
    from mathutils import Matrix, Vector
    from mathutils.bvhtree import BVHTree

    cloth = bpy.data.objects["Pants"]
    seam = bpy.data.objects["PantsSeams"]
    b.pose(0)
    # 按坐骨承担重量时的骨盆后倾和两侧股骨外展角建立参考面。
    pelvis = b.rig.pose.bones["Hips"]
    org = Matrix.Translation(pelvis.bone.head_local)
    pelvis.matrix = (
        org
        @ Matrix.Rotation(-0.022, 4, "X")
        @ org.inverted()
        @ pelvis.bone.matrix_local
    )
    bpy.context.view_layer.update()
    for s, sign in [("L", 1), ("R", -1)]:
        bone = b.rig.pose.bones["Thigh" + s]
        t = Matrix.Translation(bone.bone.head_local)
        bone.matrix = (
            t
            @ Matrix.Rotation(0.234 * sign, 4, "Z")
            @ Matrix.Rotation(-1.54 if b.height == 185 else -1.50, 4, "X")
            @ t.inverted()
            @ bone.bone.matrix_local
        )
    for o in (cloth, seam):
        o.data.shape_keys.key_blocks["Seated"].value = 1
    bpy.context.view_layer.update()
    net = cloth.evaluated_get(bpy.context.evaluated_depsgraph_get()).data
    tree = BVHTree.FromPolygons(
        [v.co for v in net.vertices], [tuple(f.vertices) for f in net.polygons]
    )
    hm = seam.evaluated_get(bpy.context.evaluated_depsgraph_get()).data
    y = points(hm.vertices)
    base = points(seam.data.vertices)
    paths = []
    graph = [set() for _ in base]
    for a in seam.data.edges:
        i, j = a.vertices
        graph[i].add(j)
        graph[j].add(i)
    todo = set(range(len(base)))
    while todo:
        root = todo.pop()
        part = {root}
        stack = [root]
        while stack:
            for i in graph[stack.pop()] & todo:
                todo.remove(i)
                part.add(i)
                stack.append(i)
        edge = {i for i in part if len(graph[i]) == 3}
        first = min(edge, key=lambda i: base[i, 2])
        row = {first}
        while True:
            add = set.union(*(graph[i] for i in row)) & edge - row
            if not add:
                break
            row |= add
        path = []
        while row:
            path.append(sorted(row))
            part -= row
            row = set.union(*(graph[i] for i in row)) & part
        assert not part and min(map(len, path)) >= 6
        paths.append(path)
    delta = np.zeros_like(y)
    for path in paths:
        center = np.array([y[idx].mean(0) for idx in path])
        line = center.copy()
        for _ in range(8):
            line[1:-1] = 0.26 * line[:-2] + 0.48 * line[1:-1] + 0.26 * line[2:]
        sign = np.sign(line[0, 0])
        pocket = len(path) < 20
        for i, ids in enumerate(path):
            blend = float(
                smooth((base[ids, 2].mean() - head("ThighL")[2] + 0.187) / 0.093)
            )
            if not blend:
                continue
            v = line[i].copy()
            if pocket:
                # 袋口沿前上方转折，后端从侧缝旁抬起。两条压线不能用同一条水平切线。
                u = i / (len(path) - 1)
                # 以髋侧连续裤片为落点，避开大腿折返面与后片之间的深度跳变。
                v[1] = (
                    line[-1, 1]
                    + (0.049 - 0.039 * u + 0.002 * np.sin(np.pi * u)) * b.scale
                )
                v[2] = line[0, 2] + (line[-1, 2] - line[0, 2]) * (
                    0.71 * u + 0.29 * u * u
                )
            hit = tree.ray_cast(
                Vector((sign * 0.45, v[1], v[2])), Vector((-sign, 0, 0))
            )[0]
            if hit is None or abs(hit.x - v[0]) > 0.060:
                continue
            dr = v - center[i]
            dr[0] = hit.x - center[i, 0] + sign * (0.0026 if not pocket else 0.0019)
            delta[ids] = dr * blend
    key = seam.data.shape_keys.key_blocks["Seated"]
    v = points(key.data)
    mats = b.matrices()
    for pt in seam.data.vertices:
        i = pt.index
        if not delta[i].any():
            continue
        m = sum(
            g.weight * np.array(mats[seam.vertex_groups[g.group].name])[:3, :3]
            for g in pt.groups
        )
        v[i] += np.linalg.solve(m, delta[i])
    coord(key.data, v)
    for o in (seam, cloth):
        o.data.shape_keys.key_blocks["Seated"].value = 0
    b.pose(0)
    return round(float(np.linalg.norm(delta, axis=1).max() * 1000), 3)


def create(h):
    open_source("D", h)
    helpers()
    report = {"max_mm": sculpt()}
    report["weights"] = {
        n: share_arm(bpy.data.objects[n])
        for n in ("Skin", "Shirt", "ShirtSeams", "ShirtNeck")
    }
    report["influences"] = max(
        len(v.groups)
        for ob in bpy.context.scene.objects
        if ob.type == "MESH"
        for v in ob.data.vertices
    )
    assert report["influences"] <= 4
    b.pose(0)
    # 重采样肘窝，沿用 D 的膝部样本，不重复修改臀腿。
    for a in (90, 135):
        b.bake(a, soft=True)
    report["seam_max_mm"] = seam_on_seat()
    report["compare"] = b.check("D")
    b.export("E", raised)
    return report


if __name__ == "__main__":
    heights = (
        [int(x) for x in sys.argv[sys.argv.index("--") + 1 :]]
        if "--" in sys.argv
        else [185, 180]
    )
    records = {h: create(h) for h in heights}
    if len(records) == 2:
        (b.here / "e-build.json").write_text(
            json.dumps(records, indent=2), encoding="utf8"
        )
    print(list(records), flush=True)
