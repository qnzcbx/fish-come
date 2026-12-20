"""只读 C 的源文件，派生 D。只向实验目录写入文件。"""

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


def rings(p, faces, center, sign):
    # 在规则四边形区域，沿对边行进，避开腋窝与手腕的极点。
    adj = {}

    def put(i, j, k):
        adj.setdefault((i, j), set()).add(k)

    for face in faces:
        if len(face) != 4:
            continue
        a, b, c, d = face
        for i, j, k in [(a, b, c), (b, c, d), (c, d, a), (d, a, b)]:
            put(i, j, k)
            put(k, j, i)

    def cross(i, j):
        return next(k for k in nbr[j] if k != i and k not in adj[i, j])

    nbr = {}
    for i, j in adj:
        nbr.setdefault(i, set()).add(j)
    a = np.argmin(np.linalg.norm(p - center - [sign * 0.04, 0, 0], axis=1))
    row = [a, max(nbr[a], key=lambda i: p[i, 1])]
    while len(row) < 120:
        nxt = cross(*row[-2:])
        if nxt == a:
            break
        row.append(nxt)
    assert len(row) == 80, len(row)
    out = {0: row}
    for d in [-1, 1]:
        out[d] = [max(nbr[i] - set(row), key=lambda j: p[j, 2] * d) for i in row]
        for k in range(2, 15):
            out[d * k] = [
                cross(i, j) for i, j in zip(out[d * (k - 2)], out[d * (k - 1)])
            ]
            assert len(set(out[d * k])) == 80
    return out


def topology():
    import bmesh

    mesh = skin.data
    p = points(mesh.vertices)
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bm.verts.ensure_lookup_table()
    quads = [f.vertices[:] for f in mesh.polygons if len(f.vertices) == 4]
    erase = []
    uv = bm.loops.layers.uv.active
    rows = {}
    for sign, side in [(1, "L"), (-1, "R")]:
        c = head("Fore" + side)
        ringset = rings(p, quads, c, sign)
        # 内侧把顶点收向斜向折线，外侧拉开间距，给肘尖留足展平的余地。
        drop = [-10, -6, 4, 9]
        ids = np.array([ringset[k] for k in sorted(ringset)])
        order = [k for k in sorted(ringset) if k not in drop]
        keep = ids[[k + 14 for k in order]]
        xyz = p[ids] - c
        heights = xyz[:, :, 2]
        assert (np.diff(heights, axis=0) > 0).all()
        x, y, _ = xyz[12].T
        crease = 0.135 * sign * x + 0.048 * y
        inner = smooth((0.019 - y) / 0.06)
        h = np.linspace(-1, 1, len(keep))[:, None]
        frac = h * (0.88 - 0.25 * inner + (0.12 + 0.25 * inner) * h * h)
        z = crease + abs(frac) * (np.where(h < 0, heights[0], heights[-1]) - crease)
        col = np.arange(80)
        lo = np.clip(
            (heights[None, :, :] < z[:, None, :]).sum(axis=1) - 1, 0, len(ids) - 2
        )
        t = (z - heights[lo, col]) / (heights[lo + 1, col] - heights[lo, col])
        a = ids[lo, col]
        b = ids[lo + 1, col]
        rows[side] = [round(float(s.mean() * 1000), 2) for s in z]
        # 同一条纵向边上插值基础点、全部键和各自UV岛的角点。
        for k in mesh.shape_keys.key_blocks:
            v = points(k.data)
            moved = v[a] + t[:, :, None] * (v[b] - v[a])
            layer = bm.verts.layers.shape[k.name]
            for i, q in zip(keep.ravel(), moved.reshape(-1, 3)):
                vert = bm.verts[int(i)]
                vert[layer] = q
                if k.name == "Basis":
                    vert.co = q
        changes = []
        for i, u, v, w in zip(keep.ravel(), a.ravel(), b.ravel(), t.ravel()):
            for loop in bm.verts[int(i)].link_loops:

                def near(j):
                    return min(
                        (l[uv].uv for l in bm.verts[int(j)].link_loops),
                        key=lambda pt: (pt - loop[uv].uv).length_squared,
                    )

                changes.append((loop, near(u).lerp(near(v), float(w))))
        for l, q in changes:
            l[uv].uv = q
        for k in drop:
            row = [bm.verts[int(i)] for i in ringset[k]]
            erase.extend(bm.edges.get((u, v)) for u, v in zip(row, row[1:] + row[:1]))
    bmesh.ops.dissolve_edges(bm, edges=erase, use_verts=True)
    # 仅合并后脑、躯干中段平坦、无接缝且无材质切换的四边形扇区。
    flat = []
    touched = set()
    for v in bm.verts:
        x, y, z = v.co
        if not (z > 1.67 and y > 0.0 or 1.13 < z < 1.34 and abs(x) < 0.122):
            continue
        if len(v.link_edges) != 4 or any(
            e.seam or not e.is_manifold for e in v.link_edges
        ):
            continue
        fs = v.link_faces
        if any(
            f in touched or len(f.verts) != 4 or f.normal.dot(v.normal) < 0.998
            for f in fs
        ):
            continue
        if len({f.material_index for f in fs}) != 1:
            continue
        if len({tuple(l[uv].uv) for l in v.link_loops}) != 1:
            continue
        flat.append(v)
        touched.update(fs)
    count = len(flat)
    bmesh.ops.dissolve_verts(bm, verts=flat)
    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()
    mesh.update()
    assert len(mesh.vertices) == len(p) - 640 - count
    assert np.allclose(
        points(mesh.vertices), points(mesh.shape_keys.key_blocks[0].data)
    )
    return dict(
        rings_mm=rows,
        flat=count,
        vertices=len(mesh.vertices),
        triangles=sum(len(f.vertices) - 2 for f in mesh.polygons),
    )


def bind(obj):
    g = obj.vertex_groups
    changed = 0
    for v in obj.data.vertices:
        x, y, z = v.co
        side = "L" if x > 0 else "R"
        knee = z < 0.79
        names = [
            n + side
            for n in (
                ["Thigh", "Knee", "Shin"]
                if knee
                else ["Upper", "Elbow", "Fore", "Roll1", "Roll2", "Roll3"]
            )
        ]
        if (
            names[1] not in g
            or not v.groups
            or not all(g[u.group].name in names for u in v.groups)
        ):
            continue
        center = rig.data.bones[names[1]].head_local
        h = (z - center.z) / scale
        if not (-0.112 < h < 0.112 if knee else -0.214 < h < 0.103):
            continue
        outer = np.clip((y - center.y) * (-15 if knee else 22), -1, 1)
        width = (0.098 if knee else 0.084) - 0.012 * outer
        t = float(smooth(0.5 + 0.5 * h / width))
        mid = (0.68 + 0.105 * outer) * 4 * t * (1 - t)
        lower = (1 - mid) * (1 - t)
        w = [(1 - mid) * t, mid, lower]
        if not knee:
            # 半角骨先过渡到近端。旋前后沿桡尺骨分三段展开，表带以下保持刚性。
            q = np.interp(-h, [0.047, 0.099, 0.154, 0.201], [0, 1, 2, 3])
            w[2:] = [lower * max(0, 1 - abs(q - j)) for j in range(4)]
        for i in [u.group for u in v.groups]:
            g[i].remove([v.index])
        for n, b in zip(names, w):
            if b > 1e-7 and n not in g:
                g.new(name=n)
            if b > 1e-7:
                g[n].add([v.index], float(b), "REPLACE")
        changed += 1
    return changed


def bell(*args):
    return np.exp(-sum(a * a for a in args))


def pressure():
    # 坐下时坐骨下侧的软组织向外让位。保留裤缝和大腿前缘，支撑高度在浏览器由实际座面决定。
    for n in ("Skin", "Pants", "PantsSeams"):
        obj = bpy.data.objects[n]
        p = points(obj.data.vertices)
        k = obj.data.shape_keys.key_blocks["Seated"]
        q = points(k.data)
        x, y, h = ((p - head("Hips")) / scale).T
        band = bell(
            (abs(x) - 0.069) / 0.071, (h + 0.103) / 0.058, (y - 0.084) / 0.049
        ) * smooth((y - 0.022) / 0.04)
        q[:, 0] += scale * 0.0034 * band * np.tanh(x / 0.043)
        q[:, 1] -= scale * 0.0036 * band
        q[:, 2] += scale * 0.0028 * band
        coord(k.data, q)
        obj.data.update()


def leg_profile(obj):
    # 以大腿骨长定义纵坐标。正面沿股直肌逐渐移向膝内侧，腿后侧在膝窝上方分岔。
    mesh = obj.data
    skin_layer = obj == skin
    p = points(mesh.vertices)
    hip, knee = head("ThighL"), head("ShinL")
    unit = (hip[2] - knee[2]) / 0.465
    h = (p[:, 2] - knee[2]) / unit
    x = (abs(p[:, 0]) - knee[0]) / unit
    y = p[:, 1] / unit
    sign = np.sign(p[:, 0])
    weight = smooth((h + 0.13) / 0.047) * smooth((0.49 - h) / 0.1)
    if skin_layer:
        legs = np.zeros(len(p))
        for f in mesh.polygons:
            if obj.material_slots[f.material_index].name in (
                "Legs",
                "TrainingShorts",
                "Shorts",
            ):
                legs[list(f.vertices)] = 1
        weight *= legs
    front = smooth((0.004 - y) / 0.055)
    back = smooth((y + 0.01) / 0.059)
    side = np.tanh(x / 0.044)
    # 以原有围度为约束，收回裤口上方的尖峰，重分配至股内侧和外侧肌腹。
    medial = bell((h - 0.07) / 0.049, (x + 0.031) / 0.029, (y + 0.047) / 0.037)
    lateral = bell((h - 0.161) / 0.105, (x - 0.041) / 0.046, (y + 0.042) / 0.061)
    rectus = bell((h - 0.13) / 0.076, (x - 0.009) / 0.041)
    crest = bell((h - 0.24) / 0.092)
    tendons = bell((h - 0.048) / 0.073, (abs(x) - 0.028) / 0.018)
    base = np.zeros_like(p)
    base[:, 0] = sign * (side * (0.0029 * lateral + 0.0019 * crest) - 0.0031 * medial)
    base[:, 1] = (
        front * (0.005 * crest - 0.0035 * rectus) - 0.0038 * medial - 0.0022 * lateral
    )
    base[:, 1] += back * (
        0.0023 * tendons
        + 0.0037 * bell((h - 0.155) / 0.088)
        - 0.002 * bell((h - 0.056) / 0.035)
    )
    # 髌骨下极、胫骨上缘和腓肠肌内侧不在同一截面上。
    base[:, 1] += front * (
        0.0023 * bell((h + 0.048) / 0.034)
        - 0.0019 * bell((h - 0.004) / 0.021, x / 0.032)
    )
    base[:, 0] += sign * side * 0.0019 * bell((h + 0.027) / 0.055)
    base *= unit * weight[:, None] * (1 if skin_layer else 0.37)
    for k in mesh.shape_keys.key_blocks:
        coord(k.data, points(k.data) + base)
    p += base
    coord(mesh.vertices, p)
    mesh.update()
    # 在标准承重姿态估计顶点距坐骨和座面的距离。按髋、股骨的混合矩阵逆解形态，
    # 在矢状面分配垂直压缩，在冠状面保留少量外展余量。
    key = mesh.shape_keys.key_blocks["Seated"]
    q = points(key.data)
    g = obj.vertex_groups
    thigh = {g["Thigh" + s].index for s in "LR"}
    w = np.array(
        [sum(vg.weight for vg in v.groups if vg.group in thigh) for v in mesh.vertices]
    )
    dz = (q[:, 2] - hip[2]) / unit
    dy = q[:, 1] / unit
    u = 1 - w
    along = -u * dy - w * dz
    vertical = u * dz - w * dy
    surface = smooth((vertical - 0.014) / 0.054)
    # 坐下时前侧布片和肌腹跨过大腿根。下缘在凳子前沿以外逐渐脱离支撑。
    height = surface * (
        -0.009 * bell((h - 0.26) / 0.103)
        + 0.0052 * bell((h - 0.103) / 0.066)
        + 0.004 * bell((h - 0.365) / 0.063)
    )
    height *= w * (1 if skin_layer else 0.66)
    load = (
        smooth((-vertical - 0.025) / 0.04)
        * smooth((along + 0.078) / 0.086)
        * smooth((0.285 - along) / 0.12)
    )
    support = (
        -0.079 + 0.002 * bell((along - 0.232) / 0.06) + 0.008 * (abs(x) / 0.088) ** 2
    )
    height += load * np.clip(support - vertical, -0.013, 0.012)
    distribute = sign * (
        0.0041 * side * load
        + 0.0035 * side * bell((h - 0.213) / 0.147, (y - 0.022) / 0.065)
    )
    div = (u * u + w * w).clip(min=0.5)
    seated = np.column_stack([distribute, -w * height / div, u * height / div])
    # 半角骨接管膝部后，低股骨权重不代表髋部。先按绑定时距膝关节的
    # 轴向距离排除膝和小腿，防止把膝侧错误投影到坐垫上并重复压缩。
    bearing = smooth((h - 0.076) / 0.083)
    q += unit * (weight * bearing)[:, None] * seated
    coord(key.data, q)
    mesh.update()


def knee_contour():
    # 膝盖伸直时内侧肌腹更靠近髌骨，屈膝时沿大腿上移并保留前方骨性支撑。
    mesh = skin.data
    p = points(mesh.vertices)
    for side, s in [("L", 1), ("R", -1)]:
        x, y, h = ((p - head("Shin" + side)) / scale).T
        x = x * s
        inner = bell((x + 0.033) / 0.036, (y + 0.045) / 0.051)
        tendon = bell(x / 0.049, (y + 0.058) / 0.044)
        roll = smooth((0.085 - abs(x)) / 0.019) * smooth((0.21 - abs(h)) / 0.05)
        for deg in (90, 135):
            key = mesh.shape_keys.key_blocks["Knee" + str(deg) + side]
            v = points(key.data)
            shift = inner * (
                0.0027 * bell((h - 0.109) / 0.062) - 0.0018 * bell((h - 0.051) / 0.04)
            )
            v[:, 1] -= (
                scale
                * roll
                * (
                    shift
                    + tendon
                    * (
                        0.0053 * bell((h - 0.065) / 0.055)
                        - 0.0007 * bell((h - 0.003) / 0.038)
                    )
                )
            )
            v[:, 0] -= scale * s * roll * shift
            v[:, 2] += scale * roll * inner * 0.0038 * bell((h - 0.087) / 0.077)
            coord(key.data, v)
    mesh.update()


def normalize_groups():
    # glTF 的四影响上限也应用于可编辑源文件，避免 Blender 和浏览器各用一套权重。
    total = 0
    for obj in bpy.context.scene.objects:
        if obj.type != "MESH" or not obj.vertex_groups:
            continue
        groups = obj.vertex_groups
        for v in obj.data.vertices:
            if len(v.groups) <= 4:
                continue
            row = sorted(
                ((g.weight, g.group) for g in v.groups), key=lambda pair: -pair[0]
            )
            top = sum(w for w, _ in row[:4])
            for w, j in row[4:]:
                groups[j].remove([v.index])
            for w, j in row[:4]:
                groups[j].add([v.index], w / top, "REPLACE")
            total += 1
    return total


def carve():
    m = skin.data
    p = points(m.vertices)
    delta = np.zeros_like(p)
    keys = m.shape_keys.key_blocks
    for side, s in [("L", 1), ("R", -1)]:
        x, y, h = ((p - head("Fore" + side)) / scale).T
        x = x * s
        # 旋前圆肌的斜走、尺侧缘和上臂后外侧。避开掌根、表带及腋下。
        arm = smooth((0.071 - abs(x)) / 0.017) * smooth((0.078 - abs(y)) / 0.018)
        arm *= smooth((h + 0.22) / 0.043) * smooth((0.235 - h) / 0.09)
        front = (
            bell(
                (y + 0.048) / 0.025, (x + 0.012 + 0.24 * h) / 0.034, (h + 0.075) / 0.052
            )
            * arm
        )
        tri = bell((x - 0.007) / 0.034, (y - 0.039) / 0.034, (h - 0.094) / 0.08) * arm
        ridge = bell((x + 0.028) / 0.022, (y - 0.019) / 0.02, (h + 0.102) / 0.088) * arm
        delta[:, 1] += 0.0021 * tri - 0.0024 * front + 0.0012 * ridge
        delta[:, 0] += s * (0.0019 * front - 0.0013 * ridge + 0.0016 * tri)
        # 屈肘时肌腹缩短。复合扭转的偏移沿斜肌束分布，尺侧保留骨性轮廓。
        load = bell((h - 0.117) / 0.081, (y + 0.049) / 0.04, (x + 0.014) / 0.048) * arm
        delta[:, 1] -= 0.0012 * load
        radial = bell((h + 0.1) / 0.079, (x - 0.025) / 0.041, (y + 0.02) / 0.046) * arm
        shift = np.column_stack(
            [
                s * (0.0031 * front - 0.0013 * radial),
                -0.0026 * radial + 0.0012 * front,
                0.0037 * radial,
            ]
        )
        sk = skin.shape_key_add(name="Spin" + side, from_mix=False)
        sk.value = 0
        sk.slider_min = -1
        coord(sk.data, p + scale * shift)
        # 调整肩胛下角、三角肌止点及锁骨下窝，保留胸臂沟。
        x, y, h = ((p - head("Upper" + side)) / scale).T
        x = x * s
        cap = bell((x - 0.056) / 0.033, (y + 0.002) / 0.053, (h + 0.097) / 0.075)
        blade = bell(
            (x + 0.088 - 0.17 * h) / 0.055, (y - 0.093) / 0.035, (h + 0.065) / 0.079
        )
        delta[:, 0] += 0.0017 * s * cap
        delta[:, 1] += 0.0017 * blade + 0.0012 * bell(
            (x + 0.073) / 0.044, (y + 0.083) / 0.027, (h + 0.022) / 0.035
        )
        x, y, h = ((p - head("Knee" + side)) / scale).T
        calf = bell((s * x + 0.017) / 0.048, (y - 0.058) / 0.046, (h + 0.144) / 0.072)
        patella = bell(x / 0.038, (y + 0.057) / 0.036, (h - 0.006) / 0.041)
        delta[:, 1] += 0.0028 * calf - 0.0018 * patella
        delta[:, 0] -= 0.0015 * s * calf
    for k in keys:
        d = points(k.data) - p
        if k.name == "Seated":
            # 旧坐姿键同时包含膝窝压缩；膝部已经交给夹角驱动，不能在入座时再次挤压。
            d *= smooth((abs(p[:, 2] - head("KneeL")[2]) / scale - 0.105) / 0.073)[
                :, None
            ]
        if k.name.startswith("Reach"):
            d *= (
                1
                - 0.84
                * smooth((abs(p[:, 0]) - 0.155) / 0.038)
                * smooth((0.20 - (p[:, 2] - head("ForeL")[2])) / 0.11)
            )[:, None]
        coord(k.data, p + scale * delta + d)
    coord(m.vertices, p + scale * delta)
    # 旧的专用肘部偏移与新的连续曲面重复，衣物仍使用自身的裁片修正。
    for n in ["Check", "Flex", "RadialL", "RadialR"]:
        skin.shape_key_remove(keys[n])
    m.update()


def knee_arc(ids, x, y, h, surface):
    # 仅在弯曲后的髌骨和股骨髁上消除不连续曲率。膝窝保留腱束和内折线。
    # 同一片网格做两种尺度的离散扩散，扣回宽尺度位移，避免关节整体收缩。
    local = np.full(len(skin.data.vertices), -1)
    local[ids] = np.arange(len(ids))
    edges = np.empty(2 * len(skin.data.edges), dtype=np.int32)
    skin.data.edges.foreach_get("vertices", edges)
    a, b = local[edges.reshape(-1, 2)].T
    both = (a >= 0) & (b >= 0)
    i = np.r_[a[both], b[both]]
    j = np.r_[b[both], a[both]]
    w = 1 / np.clip(np.linalg.norm(surface[i] - surface[j], axis=1), 0.004, 0.019)
    total = np.bincount(i, w, minlength=len(ids))
    w /= total[i]
    q = surface.copy()
    for n in range(56):
        neighbor = np.column_stack(
            [np.bincount(i, w * q[j, k], minlength=len(ids)) for k in range(3)]
        )
        q[total > 0] += (neighbor - q)[total > 0] * 0.7
        if n == 20:
            fine = q.copy()
    tendon = smooth((y - 0.013) / 0.046) * smooth((0.047 - abs(x)) / 0.025)
    band = smooth((0.138 - abs(h)) / 0.08) * smooth((0.085 - abs(x)) / 0.022)
    delta = (band * (1 - 0.98 * tendon))[:, None] * (
        1.22 * (fine - surface) - 0.33 * (q - surface)
    )
    # 在弯曲平面上拟合股骨髁外弧。让小腿的外缘逐步转入膝侧，
    # 膝后的两排压缩线只在腱束之间汇合，不贯穿至髌骨上方。
    lateral, depth, along = (surface + delta).T
    flank = smooth((abs(lateral) - 0.021) / 0.022) * smooth((0.099 - depth) / 0.045)
    flank *= smooth((0.087 - abs(along)) / 0.052) * smooth((depth + 0.043) / 0.028)
    crest = 0.033 - 0.065 * along + 3.8 * along**2
    radius = 0.053 - 0.076 * along + 0.7 * along**2
    arc = radius * np.sqrt(np.maximum(0.08, 1 - ((depth - crest) / 0.091) ** 2))
    delta[:, 0] += (
        0.32
        * band
        * flank
        * np.sign(lateral)
        * np.clip(arc - abs(lateral), -0.008, 0.011)
    )
    # 髌骨上缘收拢到股四头肌腱下方，避免在三分之四侧面形成突出的孤峰。
    pole = bell((along - 0.062) / 0.037, (depth + 0.033) / 0.032, lateral / 0.047)
    delta[:, 1] += band * pole * 0.0008
    return delta


def bake(deg, soft=False):
    pose(deg)
    p = points(skin.data.vertices)
    lbs = evaluate()
    mats = matrices()
    groups = np.array([np.array(mats[g.name])[:3, :3] for g in skin.vertex_groups])
    m = np.zeros((len(p), 3, 3))
    for v in skin.data.vertices:
        for w in v.groups:
            m[v.index] += groups[w.group] * w.weight
    out = {}
    for side, s in [("L", 1), ("R", -1)]:
        c = head("Fore" + side)
        x, y, h = ((p - c) / scale).T
        idx = np.flatnonzero((abs(x) < 0.077) & (abs(y) < 0.084) & (abs(h) < 0.217))
        x, y, h = x[idx], y[idx], h[idx]
        arm = smooth((0.077 - abs(x)) / 0.019) * smooth((0.084 - abs(y)) / 0.02)
        a = math.radians(deg * 0.5)
        sin, cos = math.sin(a), math.cos(a)
        rot = np.array(Matrix.Rotation(-a, 3, "X"))
        half = (lbs[idx] - c) @ rot / scale
        inner = smooth((0.021 - y) / 0.061)
        length = 0.091 + 0.014 * inner + (0.04 * inner if deg > 90 else 0)
        if soft:
            # 深屈肘时，在半角空间提前给肘窝压缩留出切向距离。
            length += (0.022 if deg > 90 else 0.006) * inner * inner
        t = np.minimum(1, abs(h) / length)

        # 在半角局部空间构造曲面。两端按长骨切向接回，内襞压缩，外弧延展。
        def blend(start, end, left, right):
            return (
                start
                + (end - start) * smooth(t)
                + length * t * (1 - t) * ((1 - t) * left - t * right)
            )

        base = y * cos - length * sin
        center = y * (1 + (0.305 if deg == 90 else 0.68) * inner)
        normal = blend(center, base, 0, -sin)
        tangent = np.sign(h) * blend(
            0,
            length * cos + y * sin,
            (1.33 + 0.28 * sin) * (1 - inner) + (0.245 if deg == 90 else 0.078) * inner,
            cos,
        )
        if soft:
            slack = np.maximum(0.006 - (length * cos + y * sin), 0)
            tangent += np.sign(h) * slack * smooth(t) * inner
        shift = np.zeros_like(half)
        fall = arm * smooth((1 - t) / 0.32)
        crease = bell((h - 0.16 * s * x) / 0.017, x / 0.026)
        tip = bell((h + 0.004) / 0.024, x / 0.024)
        shift[:, 1] = (
            normal - half[:, 1] + 0.0029 * tip * (1 - inner) + 0.00115 * inner * crease
        ) * fall
        shift[:, 2] = (tangent - half[:, 2]) * fall
        shift[:, 0] = (0.041 * inner + 0.018) * x * fall * bell(h / 0.045)
        if soft:
            shift[:, 0] += 0.0027 * np.tanh(x / 0.015) * inner * fall * bell(h / 0.059)
            shift[:, 1] += 0.0021 * inner * bell((h + 0.012) / 0.035, x / 0.034) * fall
        shift[:, 1] -= (
            arm
            * 0.0034
            * bell((h - 0.124) / 0.063, (y + 0.049) / 0.039, (x * s + 0.014) / 0.044)
        )
        local = np.linalg.solve(m[idx], (shift @ rot.T)[:, :, None])[:, :, 0] * scale
        key = skin.data.shape_keys.key_blocks["Elbow" + str(deg) + side]
        q = p.copy()
        q[idx] += local
        coord(key.data, q)
        out[side] = round(float(np.linalg.norm(local, axis=1).max() * 1000), 2)
        if soft:
            continue
        # 髌骨在前面承担伸展，膝窝沿半角面向两侧挤压。小腿后缘比大腿更厚，分开取样长度。
        c = head("Knee" + side)
        x, y, h = ((p - c) / scale).T
        ids = np.flatnonzero((abs(x) < 0.088) & (abs(h) < 0.201) & (abs(y) < 0.115))
        x, y, h = x[ids], y[ids], h[ids]
        rot = np.array(Matrix.Rotation(a, 3, "X"))
        half = (lbs[ids] - c) @ rot / scale
        inner = smooth((y + 0.012) / 0.065)
        length = 0.115 + inner * (
            0.036 - 0.018 * np.tanh(h / 0.036) + (0.035 if deg > 90 else 0)
        )
        t = np.minimum(1, abs(h) / length)
        base = y * cos + length * sin
        mid = y * (1 + inner * (0.366 if deg == 90 else 0.7))
        n = blend(mid, base, 0, sin)
        tangent = np.sign(h) * blend(
            0, length * cos - y * sin, 1.57 * (1 - inner) + 0.22 * inner, cos
        )
        shift = np.zeros_like(half)
        fall = smooth((1 - t) / 0.46) * smooth((0.088 - abs(x)) / 0.024)
        shift[:, 1] = (
            n - half[:, 1] - 0.0026 * (1 - inner) * bell(x / 0.035, (h - 0.01) / 0.03)
        ) * fall
        shift[:, 2] = (tangent - half[:, 2]) * fall
        shift[:, 0] = 0.045 * inner * x * bell(h / 0.05) * fall
        shift += knee_arc(ids, x, y, h, half + shift)
        local = np.linalg.solve(m[ids], (shift @ rot.T)[:, :, None])[:, :, 0]
        key = skin.data.shape_keys.key_blocks["Knee" + str(deg) + side]
        q = p.copy()
        q[ids] += scale * local
        coord(key.data, q)
    return out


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


def check(label):
    pose(90)
    if label in ("C", "D"):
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


def sleeves():
    # 袖口和明线继承附近皮肤的位移场。保留原来的围度与外侧压褶，不让褶谷钻进肘窝。
    from mathutils.kdtree import KDTree

    p = points(skin.data.vertices)
    for side, s in [("L", 1), ("R", -1)]:
        c = head("Fore" + side)
        x, y, h = ((p - c) / scale).T
        selected = np.flatnonzero((abs(x) < 0.071) & (abs(h) < 0.14) & (abs(y) < 0.075))
        tree = KDTree(len(selected))
        for i in selected:
            tree.insert(p[i], int(i))
        tree.balance()
        for name in ("Shirt", "ShirtSeams"):
            obj = bpy.data.objects[name]
            keys = obj.data.shape_keys.key_blocks
            q = points(obj.data.vertices)
            x, y, h = ((q - c) / scale).T
            band = (
                smooth((0.09 - h) / 0.062)
                * smooth((h + 0.11) / 0.024)
                * smooth((0.092 - abs(x)) / 0.016)
            )
            idx = np.flatnonzero(band > 0)
            nearest = np.array(
                [[(i, d) for _, i, d in tree.find_n(pt, 12)] for pt in q[idx]]
            )
            ids = nearest[:, :, 0].astype(int)
            w = 1 / (nearest[:, :, 1] ** 2 + 0.00008)
            w /= w.sum(axis=1)[:, None]
            bend = keys["Bend" + side]
            old = points(bend.data) - q
            inner = smooth((0.027 - y) / 0.067)
            limit = 1 - 0.83 * band * inner
            for deg in (90, 135):
                key = (
                    bend
                    if deg == 90
                    else obj.shape_key_add(name="Deep" + side, from_mix=False)
                )
                key.value = 0
                change = (
                    points(
                        skin.data.shape_keys.key_blocks["Elbow" + str(deg) + side].data
                    )
                    - p
                )
                inherited = np.einsum("ijk,ij->ik", change[ids], w)
                target = q + old * limit[:, None]
                target[idx] += inherited * band[idx, None]
                coord(key.data, target)
            obj.data.update()


def posed_normals(file):
    # 在 Blender 的完整网格上取姿态法线。导出后材质边界的两个顶点使用同一个源点。
    raw = bytearray(Path(file).read_bytes())
    size = int.from_bytes(raw[12:16], "little")
    g = json.loads(raw[20 : 20 + size])

    def rows(n):
        attr = g["accessors"][n]

        def read(d, kind, shape):
            buf = g["bufferViews"][d["bufferView"]]
            assert "byteStride" not in buf
            start = 28 + size + buf.get("byteOffset", 0) + d.get("byteOffset", 0)
            return np.frombuffer(
                raw,
                {5126: "<f4", 5123: "<u2", 5121: "u1", 5125: "<u4"}[kind],
                int(np.prod(shape)),
                start,
            ).reshape(shape)

        if "sparse" not in attr:
            return np.arange(attr["count"]), read(attr, 5126, (attr["count"], 3))
        sp = attr["sparse"]
        return read(
            sp["indices"], sp["indices"]["componentType"], (sp["count"],)
        ), read(sp["values"], 5126, (sp["count"], 3))

    model = next(m for m in g["meshes"] if m["name"] == "Skin")
    p = points(skin.data.vertices)

    def gl(v):
        return (v[:, [0, 2, 1]] * [1, 1, -1]).astype(np.float32)

    lookup = {v.tobytes(): i for i, v in enumerate(gl(p))}
    parts = []
    for prim in model["primitives"]:
        if g["materials"][prim["material"]]["name"] not in ("Biceps", "Arms", "Legs"):
            continue
        xyz = rows(prim["attributes"]["POSITION"])[1]
        parts.append(
            (
                prim,
                np.array([lookup[v.tobytes()] for v in xyz]),
                rows(prim["attributes"]["NORMAL"])[1],
            )
        )
    for deg in (90, 135):
        pose(deg)
        mats = matrices()
        groups = np.array([np.array(mats[g.name])[:3, :3] for g in skin.vertex_groups])
        m = np.zeros((len(p), 3, 3))
        for v in skin.data.vertices:
            for w in v.groups:
                m[v.index] += groups[w.group] * w.weight
        active = [k for k in skin.data.shape_keys.key_blocks if str(deg) in k.name]
        for k in active:
            k.value = 1
        bpy.context.view_layer.update()
        mesh = skin.evaluated_get(bpy.context.evaluated_depsgraph_get()).data
        ns = np.empty(len(p) * 3, dtype=np.float32)
        mesh.vertices.foreach_get("normal", ns)
        local = np.linalg.solve(m, ns.reshape(-1, 3, 1))[:, :, 0]
        normal = gl(local / np.linalg.norm(local, axis=1)[:, None].clip(min=1e-9))
        for k in active:
            key = model["extras"]["targetNames"].index(k.name)
            knee = k.name.startswith("Knee")
            c = head(k.name[: 4 if knee else 5] + k.name[-1])
            for prim, idx, n in parts:
                ids, out = rows(prim["targets"][key]["NORMAL"])
                j = idx[ids]
                x, y, h = ((p[j] - c) / scale).T
                amount = smooth((0.114 - abs(h)) / 0.035) * smooth(
                    (0.096 - abs(x)) / 0.03
                )
                # 极深屈曲时压缩面可能反向，限制相邻姿态间的法线翻转。
                change = normal[j] - n[ids] - out
                out += (
                    change
                    * (
                        amount
                        * np.minimum(
                            0.91, 0.94 / np.linalg.norm(change, axis=1).clip(min=0.01)
                        )
                    )[:, None]
                )
            k.value = 0
    pose(0)
    Path(file).write_bytes(raw)


def export(label, shoulder_normals=raised_normals):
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
    shoulder_normals(file)
    posed_normals(file)


if __name__ == "__main__":
    stats = {}
    for height in [185, 180]:
        bpy.ops.wm.open_mainfile(filepath=str(dest / f"C{height}.blend"), load_ui=False)
        rig = bpy.data.objects["Angler"]
        skin = bpy.data.objects["Skin"]
        for sk in bpy.data.shape_keys:
            for k in sk.key_blocks[1:]:
                k.value = 0
        data = stats[height] = {}
        scale = np.linalg.norm(head("ForeL") - head("HandL")) / 0.262
        data["C"] = check("C")
        data["mesh"] = topology()
        print(height, data["mesh"]["vertices"], flush=True)
        data["changed"] = {
            o.name: bind(o)
            for o in bpy.context.scene.objects
            if o.name in ("Skin", "Shirt", "ShirtSeams", "Pants", "PantsSeams")
        }
        data["four_weights"] = normalize_groups()
        carve()
        pressure()
        for name in ("Skin", "Pants", "PantsSeams"):
            leg_profile(bpy.data.objects[name])
        data["max_mm"] = {a: bake(a) for a in (90, 135)}
        knee_contour()
        sleeves()
        data["D"] = check("D")
        export("D")
        bpy.ops.wm.open_mainfile(filepath=str(masters[height]), load_ui=False)
        rig = bpy.data.objects["Angler"]
        skin = bpy.data.objects["Skin"]
        for k in skin.data.shape_keys.key_blocks[1:]:
            k.value = 0
        data["A"] = check("A")
        (here / "blender.json").write_text(json.dumps(stats), encoding="utf8")
