"""沿原始颈圈接出人台头部。保留同一张四边面皮肤及连续变形权重。"""

from math import pi, sin, cos, exp
import numpy as np
import bpy, bmesh
from tailoring import grid


def smooth(t):
    a = np.clip(t, 0, 1)
    return a * a * (3 - 2 * a)


def bell(t):
    return np.exp(-t * t)


def join(p, faces, arm, weights):
    # 在下颌和耳道以下取唯一闭环，按面绕序延续，避免按角度排序打乱边。
    faces = faces[p[faces, 1].mean(1) < 1585]
    edges = np.vstack([faces[:, [j, j - 1]] for j in range(4)])
    _, ids, count = np.unique(
        np.sort(edges), return_index=True, return_counts=True, axis=0
    )
    links = dict(edges[ids[count == 1]])
    n = len(links)
    assert n == 50
    start = max(links, key=lambda i: p[i, 2])
    row = [start]
    while len(row) < n:
        row.append(links[row[-1]])
    assert links[row[-1]] == start and len(set(row)) == n
    # 恢复斜方肌下降线。内侧高、外侧低，锁骨与胸骨交点略低。
    x, y, z = p.copy().T
    u = np.abs(x)
    p[:, 1] -= smooth((y - 1340) / 195) * (
        23 + 19 * smooth((u - 44) / 154) + 9 * bell(u / 62) * smooth(z / 64)
    )
    p[:, 2] -= smooth((y - 1480) / 99) * (13 + 6 * smooth(z / 56)) * bell(u / 120)
    for i in np.where((y > 1470) & (u < 155))[0]:
        # 后颈及肩峰使用不同权重。头部倾斜不牵动锁骨。
        f = smooth((y[i] - 1485) / 78) * smooth((151 - u[i]) / 90)
        if f:
            weights[i] = {k: w * (1 - f) for k, w in weights[i].items()}
            weights[i]["Neck"] = weights[i].get("Neck", 0) + f
    # 初始环沿用原网格的角度，再逐渐转为均匀间隔。
    angles = np.unwrap(np.arctan2(p[row, 0], p[row, 2] - 14))
    uniform = 2 * pi * np.arange(n) / n
    angles = 0.62 * uniform + 0.38 * angles
    p[row] = np.stack(
        [55 * np.sin(angles), 1560 - 6 * np.cos(angles), 13 + 56 * np.cos(angles)],
        axis=1,
    )
    for i in row:
        weights[i] = {"Neck": 0.84, "Head": 0.16}
    # 高度、半宽、前后深度、前后高度差、头部影响。
    rings = [
        (1572, 54, 70, -43, 9, 0.34),
        (1581, 54, 73, -44, 13, 0.55),
        (1590, 54, 79, -48, 15, 0.75),
        (1602, 56, 98, -52, 27, 0.92),
        (1610, 58, 115, -56, 34, 1),
        (1619, 60, 122, -60, 33, 1),
        (1631, 65, 126, -65, 26, 1),
        (1650, 71, 128, -71, 16, 1),
        (1673, 76, 131, -74, 5, 1),
        (1704, 79, 131, -77, 0, 1),
        (1735, 76, 125, -73, 0, 1),
        (1761, 68, 111, -64, 0, 1),
        (1781, 54, 91, -48, 0, 1),
        (1796, 34, 62, -23, 0, 1),
        (1802, 14, 36, 2, 0, 1),
        (1803, 0.05, 20, 19.9, 0, 1),
    ]
    points = []
    patch = []
    for j, (h, r, f, b, tilt, q) in enumerate(rings):
        a = angles + (uniform - angles) * min(1, j / 6)
        c = np.cos(a)
        X = r * np.sin(a)
        Y = h - tilt * c
        Z = (f + b + (f - b) * c) * 0.5
        # 下颌转角向后收，保留下巴到喉结的凹弧。
        if 3 <= j <= 8:
            t = bell((j - 5) / 1.9)
            Z -= t * 10 * (1 - c * c) * np.maximum(c, 0)
            Y += t * 11 * (1 - c * c)
        new = np.arange(n) + len(p) + len(points) * n
        points.append(np.stack([X, Y, Z], axis=1))
        weights.extend([{"Neck": 1 - q, "Head": q} for _ in range(n)])
        patch.extend([[row[i - 1], row[i], new[i], new[i - 1]] for i in range(n)])
        row = new
    return np.vstack([p, *points]), faces, np.array(patch)


def ears(mesh):
    for s in (1, -1):

        def ear(i, a):
            radius, width = [
                (0.05, 57),
                (0.85, 65),
                (1.03, 77),
                (1, 83),
                (0.85, 85),
                (0.73, 81),
                (0.62, 77),
                (0.48, 81),
                (0.35, 79),
                (0.1, 76),
                (0.01, 75),
            ][i]
            t = cos(a)
            y = 1673 + radius * 29 * t
            z = 19 + radius * (15 + 2.6 * t) * sin(a) - 5 * t
            x = (
                width
                + 3
                - 4 * sin(a)
                - 3 * (1 - t)
                + 2.5 * exp(-(((a - 1.95) / 0.43) ** 2))
            )
            return [s * x, y, z], {"Head": 1}, [a, i]

        mesh("Ear" + str(s), *grid(24, 11, ear)[:3], "ead9c8", sub=1, fix=True)


def sculpt(ob):
    # 在细分后的同一张皮肤上按解剖标志塑形，分区边界不做独立缩放。
    verts = ob.data.vertices
    coords = np.empty(len(verts) * 3, dtype=np.float32)
    verts.foreach_get("co", coords)
    xyz = coords.reshape(-1, 3).astype(float) * 1000
    x, m, y = xyz.copy().T
    u = np.abs(x)
    s = np.sign(x)
    z = -m
    front = smooth((z - 25) / 42)
    back = smooth((4 - z) / 42)
    dx = np.zeros_like(x)
    dz = dx.copy()
    dy = dx.copy()
    # 锁骨略呈 S 弧，胸大肌与腋前襞相接，肩胛骨分开脊沟。
    trunk = smooth((168 - u) / 32)
    clav = 1476 + 0.17 * u - 5 * np.sin(u * 0.043)
    dz += (
        front
        * trunk
        * (10 * bell((y - clav) / 12) - 5 * bell((y - clav - 17) / 17))
        * smooth((u - 6) / 26)
    )
    dz += front * bell((u - 37 + 0.32 * (1560 - y)) / 8) * bell((y - 1531) / 44) * 4.2
    dz += (
        front
        * trunk
        * (
            9 * bell((u - 78) / 68) * bell((y - 1396) / 61)
            - 6 * bell((y - 1330 - 0.001 * (u - 75) ** 2) / 13) * bell((u - 81) / 59)
            - 5 * bell(u / 13) * bell((y - 1390) / 93)
        )
    )
    dz += (
        front
        * trunk
        * (
            3.5 * bell((u - 39) / 32) * bell((y - 1215) / 113)
            - 4 * bell(u / 14) * bell((y - 1230) / 90)
        )
    )
    dz -= (
        back
        * trunk
        * (
            12 * bell((u - 97) / 51) * bell((y - 1411) / 69)
            + 4 * bell((y - 1440 - u * 0.24) / 13) * bell((u - 100) / 63)
            - 6 * bell(u / 14) * bell((y - 1320) / 148)
        )
    )
    dz -= front * bell((u - 92) / 54) * bell((y - 1380) / 49) * 4
    dx += (
        trunk
        * smooth((u - 32) / 78)
        * (6 * bell((y - 1365) / 74) - 4 * bell((y - 1170) / 84))
    )
    # 三角肌包覆肩峰，上臂前后两侧分别表现肱二头肌、肱三头肌。
    arm = smooth((u - 141) / 30) * smooth((y - 982) / 79)
    axis = 181 + np.clip((1478 - y) / 293, 0, 1) * 44
    side = np.clip((u - axis) / 38, -1, 1)
    depth = np.clip((z - 14) / 39, -1, 1)
    cap = bell((y - 1403) / 86)
    belly = bell((y - 1309) / 72)
    dx += arm * (
        (7 + 11 * side) * cap
        + (10 * side - 3) * belly
        + 6 * side * bell((y - 1118) / 52)
    )
    dz += arm * depth * (5 * cap + 7 * belly + 7 * bell((y - 1110) / 67))
    dz += arm * (
        6 * bell((y - 1322) / 47) * smooth(depth)
        - 4 * bell((y - 1200) / 18) * smooth(depth)
        - 6 * bell((y - 1186) / 19) * smooth(-depth)
    )
    dx += arm * (2 * side * bell((y - 1194) / 20) - 2 * bell((y - 1372) / 25))
    # 髌骨、股内侧肌、胫骨前缘、腓肠肌双峰和两侧踝骨。
    leg = smooth((807 - y) / 115)
    d = u - 96
    pat = bell((y - 516) / 35) * bell(d / 31)
    calf = bell((y - 363 + 0.45 * d) / 78)
    dz += (
        leg
        * smooth((z + 19) / 55)
        * (
            10 * pat
            - 3 * bell((y - 470) / 17) * bell(d / 38)
            + 6 * bell((d + 30) / 23) * bell((y - 575) / 43)
            + 4 * bell((d - 7) / 11) * bell((y - 337) / 120)
        )
    )
    dz -= (
        leg
        * smooth((-z - 12) / 38)
        * (
            6 * calf
            - 6 * bell((y - 513) / 20) * bell(d / 42)
            + 3 * bell((y - 180) / 85) * bell(d / 13)
        )
    )
    dx += (
        leg
        * np.clip(d / 37, -1, 1)
        * (
            2 * calf
            - 2 * bell((y - 462) / 25)
            - 2 * bell((y - 220) / 83)
            + 4 * bell((y - 83 + 0.22 * d) / 16) * bell((z + 4) / 23)
        )
    )
    # 肩峰外侧回圆，肱骨头与胸大肌之间保留前束的分界。
    dy += 11 * bell((u - 178) / 45) * bell((y - 1490) / 47)
    dz -= 5 * front * bell((u - 153 - 0.4 * (y - 1410)) / 13) * bell((y - 1434) / 54)
    dz += 4 * bell((y - 495) / 14) * bell(d / 20) * smooth(z / 36)
    # 股四头肌围绕髌骨的内外轮廓，腘窝后方逐步收紧。
    dy += bell((y - 530) / 62) * bell(d / 40) * 5
    dx += (
        leg
        * np.tanh(d / 23)
        * (
            1.5 * bell((y - 520) / 28)
            - 1.8 * bell((y - 557) / 26)
            + 2 * bell((y - 593) / 40)
        )
    )
    dz += (
        leg
        * smooth((z + 13) / 42)
        * (
            -4 * bell((y - 553) / 15) * bell(d / 30)
            + 2 * bell((y - 516) / 23) * bell(d / 28)
            - 4 * bell((y - 510) / 26) * bell((abs(d) - 31) / 12)
        )
    )
    dz -= (
        leg
        * smooth((-z - 5) / 40)
        * (
            -5 * bell((y - 508) / 13) * bell(d / 31)
            + 4 * bell((y - 411) / 55) * bell((abs(d) - 18) / 12)
        )
    )
    # 下颌与眉弓之间以宽缓的弧线过渡，减弱额角的侧向折线。
    dx += 4.5 * bell((y - 1665) / 74) * smooth((u - 16) / 32)
    dz += 8 * bell((y - 1680) / 80) * np.tanh((z - 4) / 48)
    # 肩胛外侧向三角肌后束延伸，减弱俯视时肩后的凹陷。
    dz -= back * (
        9 * bell((u - 133) / 58) * bell((y - 1430) / 84)
        + 7 * bell((u - 195) / 49) * bell((y - 1404) / 91)
    )
    dz += front * 6 * bell((u - 184) / 44) * bell((y - 1435) / 67)
    dy -= 6 * bell((y - 1470) / 66) * smooth((u - 96) / 82)
    dz += front * (
        4 * bell((y - 1352) / 29) * bell((u - 79) / 63) - 3 * bell((y - 1387) / 38)
    )
    xyz[:, 0] += s * dx
    xyz[:, 1] -= dz
    xyz[:, 2] += dy
    # 松弛局部边流，混合原颈圈与延伸环，避开手指、脚趾和面部。
    edges = np.empty(len(ob.data.edges) * 2, dtype=np.int32)
    ob.data.edges.foreach_get("vertices", edges)
    a = edges.reshape(-1, 2)
    i, j = np.vstack([a, a[:, ::-1]]).T
    degree = np.bincount(i, minlength=len(xyz)).clip(min=1)
    amount = np.maximum(
        0.70 * bell((y - 1549) / 28) * bell(u / 91)
        + 0.45 * bell((y - 1634) / 33) * back,
        0.33 * bell((y - 1438) / 97) * smooth((u - 111) / 50),
    )
    amount += 0.30 * bell((y - 520) / 85)
    amount += 0.13 * bell((y - 1170) / 140) * smooth((u - 164) / 38)
    # 腕表上方的前臂由腕围逐渐过渡到肌腹，消除两份原始比例混合时留下的凹口。
    amount += 0.49 * bell((y - 1032) / 33) * smooth((u - 163) / 29)
    amount += 0.68 * bell((y - 837) / 98) * bell(u / 40)
    amount += 0.31 * bell((y - 1426) / 78) * bell((u - 152) / 39)
    for _ in range(13):
        mean = np.stack(
            [np.bincount(i, weights=k[j], minlength=len(xyz)) / degree for k in xyz.T],
            axis=1,
        )
        # 内收肌与腋窝局部放松，避免缩小已定型的面部和手足。
        factor = amount if _ < 9 else 0.78 * bell((y - 837) / 98) * bell(u / 40)
        xyz += (mean - xyz) * factor[:, None]
    xyz[:, 0] += np.tanh(xyz[:, 0] / 14) * bell(u / 48) * bell((y - 798) / 76) * 8
    xyz[(y < 2.5), 2] = 0
    xyz[(y < 6) & (z > 80), 2] += 0.07
    verts.foreach_set("co", (xyz * 0.001).astype(np.float32).ravel())
    ob.data.update()


def neckline(ob):
    # 保留颈圈公共边，衣领下面的斜方肌分区向内收拢，避免肩部挤出翻领。
    obj = ob.copy()
    obj.data = ob.data.copy()
    obj.name = "ShirtNeck"
    bpy.context.collection.objects.link(obj)
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.delete(
        bm,
        geom=[
            f
            for f in bm.faces
            if obj.data.materials[f.material_index].name != "Neckline"
        ],
        context="FACES",
    )
    for v in bm.verts:
        x, m, y = v.co * 1000
        z = -m - 13
        r = np.hypot(x, z)
        # 沿原颈部向下延长至门襟，最后一圈保留原骨权重及法线方向。
        limit = np.interp(y, [1400, 1440, 1495, 1530, 1555], [104, 92, 61, 55, 55])
        k = min(1, limit / max(0.01, r))
        d = smooth((r - 57) / 23) * smooth((y - 1470) / 52)
        # 颈圈以上和头部严格共享位置。压缩仅在衣片下面发生。
        w = smooth((1550 - y) / 29)
        k = 1 + (k - 1) * w
        v.co = (x * k * 0.001, -(13 + z * k) * 0.001, (y - 24 * d * w) * 0.001)
    for f in bm.faces:
        f.material_index = 0
    bm.to_mesh(obj.data)
    bm.free()
    obj.data.materials.clear()
    obj.data.materials.append(bpy.data.materials["ead9c8"])
    obj.data.update()


def shorts(ob):
    # 从同一张网格切出贴身训练裤。裤脚与大腿共用顶点，不再叠第二层薄壳。
    mat = bpy.data.materials.new("TrainingShorts")
    mat.diffuse_color = (0.101, 0.092, 0.089, 1)
    mat.roughness = 0.89
    ob.data.materials.append(mat)
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    body = {"Shorts", "Legs", "Body"}

    def under(f):
        return ob.data.materials[f.material_index].name in body

    for h in (
        0.682,
        0.685,
        0.693,
        0.696,
        0.699,
        0.704,
        0.979,
        0.984,
        0.987,
        0.992,
        1.006,
        1.01,
        1.012,
    ):
        faces = [
            f
            for f in bm.faces
            if under(f)
            and min(v.co.z for v in f.verts) < h
            and max(v.co.z for v in f.verts) > h
        ]
        edges = {e for f in faces for e in f.edges}
        bmesh.ops.bisect_plane(
            bm,
            geom=[*faces, *edges],
            plane_co=(0, 0, h),
            plane_no=(0, 0, 1),
            dist=0.000001,
        )
    bm.normal_update()
    ids = set()
    for f in bm.faces:
        if under(f) and 0.682 < f.calc_center_median().z < 1.012:
            f.material_index = len(ob.data.materials) - 1
            ids.update(f.verts)
    for v in ids:
        x, z, y = v.co * 1000
        u = abs(x)
        edge = min(y - 682, 1012 - y)
        folds = exp(-(((u - 57) / 46) ** 2) - ((y - 825) / 59) ** 2) * sin(
            0.169 * y - 0.079 * u
        )
        dist = (
            2
            + 2.4 * folds
            + 2.9 * exp(-(((edge - 8) / 10) ** 2))
            - 1.7 * exp(-(((edge - (15 if y < 780 else 26)) / 2.4) ** 2))
        )
        v.co += v.normal * (0.001 * dist * smooth(edge / 4) * smooth((u - 16) / 40))
    bm.to_mesh(ob.data)
    bm.free()
    ob.data.update()
