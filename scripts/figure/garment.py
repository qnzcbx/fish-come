"""按实寸缝合衣片，主片与袖窿、裤裆使用公共边。"""

from math import sin, cos, exp, pi
from tailoring import grid
import numpy as np
from mathutils import Vector

A = np.array


def clamp(t):
    return max(0, min(1, t))


def smooth(t):
    t = clamp(t)
    return t * t * (3 - 2 * t)


def bell(x):
    return exp(-x * x)


def side(x):
    return "L" if x > 0 else "R"


def mix(a, b, t):
    return a * (1 - t) + b * t


def trunk(p):
    x, y, z = p
    c = smooth((y - 1370) / 130) * smooth((abs(x) - 45) / 125) * 0.81
    t = np.interp(y, [980, 1120, 1270, 1410], [0, 1, 2, 3])
    # 过肩片较皮肤分散更多拉力，肩胛上旋只传递一小部分。
    back = (
        0.25
        * smooth((-z - 7) / 63)
        * smooth((abs(x) - 18) / 76)
        * smooth((y - 1260) / 133)
        * smooth((1543 - y) / 80)
    )
    return {
        **{
            k: max(0, 1 - abs(t - i)) * (1 - c) * (1 - back)
            for i, k in enumerate(["Hips", "Spine", "Chest", "Thorax"])
        },
        "Clav" + side(x): c * (1 - back),
        "Scapula" + side(x): back,
    }


class Cloth:
    def __init__(self):
        self.P = []
        self.F = []
        self.W = []
        self.U = []
        self.ids = {}

    def patch(self, data, weld=False):
        points, faces, weights, uv = data
        idx = []
        for p, w, u in zip(points, weights, uv):
            k = tuple(np.round(p, 4))
            if not weld or k not in self.ids:
                self.ids[k] = len(self.P)
                self.P.append(p)
                self.W.append(w)
                self.U.append(u)
            idx.append(self.ids[k])
        for f in faces:
            face = list(dict.fromkeys(idx[j] for j in f))
            if len(face) > 2:
                self.F.append(face)

    def finish(self, mesh, name, color, sub=1):
        return mesh(name, self.P, self.F, self.W, color, self.U, sub, True)

    def piping(self, path, w, r=1.3):
        def section(i, a):
            t = Vector(path[min(len(path) - 1, i + 1)]) - Vector(path[max(0, i - 1)])
            t.normalize()
            b = t.cross(
                Vector((0, 0, 1)) if abs(t.z) < 0.87 else Vector((0, 1, 0))
            ).normalized()
            return (
                A(path[i]) + r * A(b * cos(a) + t.cross(b) * sin(a)),
                w[i],
                [a / 25, i / 20],
            )

        self.patch(grid(6, len(path), section))


def correct(ob, name, fun):
    if not ob.data.shape_keys:
        ob.shape_key_add(name="Basis")
    k = ob.shape_key_add(name=name, from_mix=False)
    for i, v in enumerate(k.data):
        v.co = ob.data.vertices[i].co
        x, y, z = v.co
        dx, dy, dz = fun(x * 1000, z * 1000, -y * 1000)
        v.co += Vector((dx, -dz, dy)) * 0.001


def sitfold(x, y, z):
    f = smooth((z + 49) / 135) * smooth((1250 - y) / 205) * smooth((205 - abs(x)) / 48)
    return (
        x * 0.04 * f,
        (max(0, 1110 - y) * 0.735 + 3 * sin(y * 0.055)) * f,
        (12 + 7 * sin(y * 0.075 + x * 0.02) + 0.19 * max(0, 1050 - y)) * f,
    )


def drape(ob):
    # 在细分后沿受力方向折入一条谷线，邻近形成更缓的隆起。门襟和肩缝保持平整。
    for v in ob.data.vertices:
        x, z, y = v.co * 1000
        u = abs(x)
        s = 1 if x > 0 else -1
        if u > 182 or y > 1450:
            continue

        def fold(d, w):
            return bell(d / w) - 0.65 * bell((d - 1.5 * w) / (w * 1.45))

        mask = (
            smooth((u - 15) / 28) * smooth((182 - u) / 42) * smooth((abs(z) - 30) / 48)
        )
        h = fold(u - 86 - 0.13 * (y - 1180) + s * 13, 15) * bell((y - 1200) / 175) * 3.6
        h += fold(y - 1060 - 0.56 * (u - 105) + s * 34, 17) * bell((u - 122) / 55) * 6.4
        h -= fold(y - 1105 + 0.76 * (u - 112) - s * 11, 15) * bell((u - 116) / 65) * 5.3
        h += fold(y - 1240 - 0.68 * (u - 130) + s * 15, 12) * bell((u - 145) / 44) * 5
        h += fold(u - 65 + 0.28 * (y - 950) - s * 7, 18) * bell((y - 938) / 81) * 4
        v.co.y += mask * h * 0.00073 * (1 if z > 0 else -1)
    ob.data.update()


def shirt(mesh):
    body = Cloth()
    seam = Cloth()
    buttons = Cloth()

    # 肩线端至腋点由前后各八段构成，胸片和袖山共享十六个控制点。
    def panel(s, f, i, u):
        a = u * pi / 2
        h = [884, 888, 900, 944, 994, 1043, 1100, 1160, 1220, 1280, 1325, 1365]
        rx = [185, 185, 185, 184, 181, 175, 166, 159, 158, 162, 165, 166]
        rz = [135, 135, 135, 134, 133, 131, 128, 125, 123, 122, 124, 126]
        if i <= 11:
            x = rx[i] * sin(a)
            y = h[i] + (55 * sin(a) ** 4 - 9 * (f < 0) * cos(a) ** 2) * smooth(
                (1040 - h[i]) / 128
            )
            # 侧缝轻收，正中门襟顺重力落下，避免腰侧拉动前后片。
            z = 16 + f * rz[i] * cos(a)
            if f > 0:
                z += (
                    (14 + 7 * bell((y - 1080) / 174))
                    * smooth((1365 - y) / 188)
                    * cos(a) ** 2
                )
        else:
            t = (i - 11) / 8
            # 领圈与肩缝。袖口前后留出三角肌深度。
            q = min(1, u * 2.5)
            x = (
                mix(
                    166 * sin(a),
                    67 * sin(q * pi / 2) + 132 * clamp((u - 0.4) / 0.6),
                    t * t,
                )
                - 2 * sin(pi * t) * u
            )
            y = mix(
                1365,
                1541
                - 31 * u**2
                - (98 * cos(q * pi / 2) ** 5 if f > 0 else 7 * cos(q * pi / 2) ** 2),
                t,
            )
            # 袖窿顶和底均按椭圆弧长布点，肩缝方向与袖片首环连续。
            circle = (1 - cos(pi * t)) * 0.5
            y += u**4 * (circle - t) * 145
            z = (
                16
                + f * mix(126 * cos(a), 71 * cos(q * pi / 2), t**3)
                + f * (79 if f > 0 else 85) * u**3.45 * sin(pi * t)
                - 6 * u**3 * sin(pi * t)
                + (34 * t**3 * cos(q * pi / 2) ** 4 if f > 0 else 0)
            )
        # 纵向重力褶由门襟两旁与后肩褶发散，侧腰少量斜向收束。
        c = smooth((1510 - y) / 130)
        wrinkle = 3.6 * sin(14 * u + 0.006 * y + s) * bell(
            (u - 0.47) / 0.32
        ) + 1.9 * cos(26 * u - 0.009 * y + s) * bell((u - 0.31) / 0.22)
        wrinkle += (
            4.6
            * bell((u - 0.74) / 0.25)
            * sin(0.056 * y + u * 8 + s)
            * bell((y - 1090) / 115)
        )
        wrinkle *= c * sin(pi * u)
        wrinkle += (
            c
            * sin(pi * u)
            * (
                2.6 * sin(26 * u - 0.002 * y + s) * bell((u - 0.4) / 0.26)
                + 6
                * sin(11 * u + 0.042 * y)
                * bell((y - 1040) / 74)
                * bell((u - 0.63) / 0.28)
            )
        )
        # 中缝、侧缝的端点要精确重合，否则自动缝合会留下细缝。
        z += f * wrinkle * (0.73 + 0.2 * bell((y - 1330) / 101))
        if f < 0:
            # 后过肩牵住两侧袖窿，下片从过肩中部两道小褶自然垂下。
            # 褶量在肩缝、背中和侧缝归零，保证前后片共享一圈点。
            base_z = z
            z -= (
                (
                    3 * bell(x / 18)
                    + 4.3 * bell((x - 24 - 0.04 * (1410 - y)) / 11)
                    - 2.4 * bell((x - 40) / 13)
                )
                * bell((y - 1340) / 131)
                * smooth((1445 - y) / 61)
            )
            z -= (
                3.4
                * sin(x * 0.075 + s * 0.7 + y * 0.007)
                * bell((x - 72) / 48)
                * bell((y - 1305) / 167)
                * smooth((1450 - y) / 54)
            )
            z -= 4.2 * bell((y - 1470) / 57) * bell((x - 87) / 49)
            blend = smooth((1521 - y) / 32) * smooth((166 - x) / 35) * smooth(x / 28)
            z = mix(base_z, z, blend)
        if i > 11:
            # 肩线以下的小斜褶从袖窿指向领窝，靠近肩缝时退净。
            fold = (
                sin((y - 0.28 * x) * 0.134 + 0.4 * s)
                * bell((x - 123) / 43)
                * bell((y - 1461) / 49)
            )
            z += (
                f * 1.8 * fold * sin(pi * t) * smooth((1 - u) / 0.15) * smooth(u / 0.28)
            )
        p = A([s * x, y, z])
        return (
            p,
            trunk(p),
            [s * u * 1.14 + 1.2, y / 220, (u - 1) * 185 - max(0, 11 - i) * 27],
        )

    for s in [1, -1]:
        for f in [1, -1]:
            body.patch(grid(21, 20, lambda i, u: panel(s, f, i, u), False), True)
            for row in [1]:
                edge = [
                    panel(s, f, row, j / 20)[0] + [0, 0, f * 1.2] for j in range(21)
                ]
                seam.piping(edge, list(map(trunk, edge)), 1.15)
        edge = [
            panel(s, 1 if j <= 8 else -1, 19 - min(j, 16 - j), 1)[0] for j in range(16)
        ]

        def sleeve(i, a):
            j = round(a * 16 / (2 * pi)) % 16
            start = edge[j]
            # 肱骨外侧从肩头垂落，内侧路径更短，袖山只在靠肩区域收拢。
            h = (1 + cos(a)) / 2
            if i <= 6:
                t = i / 6
                end = A([s * (202 + 54 * cos(a)), 1306, 12 + 61 * sin(a)])
                p = mix(start, end, t)
                p[0] += s * 35 * h * t * (1 - t) * (2 - t)
                p[1] += h * 32 * sin(pi * t) * (1 - t)
                p[2] += 2.8 * sin(a) * sin(pi * t)
                p[1] += sin(pi * t) * sin(a) * 4
                # 袖山中心顺布纹引出斜褶，靠腋点一侧的褶量更集中。
                wave = (2.4 * sin(3 * a + t * 8) + 1.8 * cos(5 * a - 3 * t)) * smooth(
                    t * 2
                )
                wave += sin(pi * t) * (
                    2.7 * sin(a * 6.0 + 1.4 * t + s)
                    + 2.2 * cos(t * 15 - 3 * a + s) * (1 - h)
                )
                p[2] += wave * sin(a)
                p[0] += wave * cos(a) * s
                d = trunk(start)
                k = smooth(t * 1.34) * (0.65 + 0.35 * h) + smooth(
                    (t - 0.22) / 0.78
                ) * 0.35 * (1 - h)
                w = {key: val * (1 - k) for key, val in d.items()}
                w["Upper" + side(s)] = k
            else:
                y, r = [
                    (1270, 57),
                    (1244, 55),
                    (1226, 54),
                    (1210, 55),
                    (1202, 53),
                    (1194, 57),
                    (1186, 60),
                    (1178, 56),
                    (1172, 55),
                    (1171, 59),
                    (1167, 63),
                    (1155, 63),
                    (1152, 61),
                    (1149, 61),
                    (1143, 62),
                    (1121, 61),
                    (1117, 59),
                    (1116, 56),
                    (1120, 55),
                    (1126, 55),
                ][i - 7]
                cuff = i >= 16
                y += (
                    s * 3
                    + sin(a * 2 + i * 0.18) * 3
                    + cos(a + 0.24 * i) * 5
                    + sin(a * 3 - 0.22 * i) * (3.1 if cuff else 4.7)
                    + 4 * sin(a + 0.7 * s) * bell((i - 18) / 3)
                )
                r += (
                    1.4 * sin(3 * a + i * 0.21)
                    + 0.85 * sin(5 * a - i * 0.11)
                    + (1 + sin(a)) * 2.25 * sin(2 * a + i * 0.94) * bell((i - 11) / 2.7)
                )
                if cuff:
                    # 卷边内层退回布面，避开桡侧肌腹。外沿向下斜落，并随缝线略起伏。
                    y += 5 * cos(a + 0.9) - 7 * sin(a) + 1.4 * cos(3 * a + s)
                    r += 1.2 * sin(a * 2 + s) * bell((i - 18) / 3)
                p = A(
                    [
                        s
                        * (
                            225
                            - 0.154 * max(0, y - 1185)
                            + (r - (5 if cuff else 4)) * cos(a)
                        ),
                        y,
                        14 + r * sin(a),
                    ]
                )
                # 让卷边和肘前肌群共享弯曲轴，同时允许袖管沿上臂向肩部移动。
                span = 58 + 14 * smooth((p[2] + 16) / 61)
                t = smooth(0.5 + (y - 1185) / (2 * span))
                mid = 3.56 * t * (1 - t)
                w = {
                    "Upper" + side(s): t * (1 - mid),
                    "Elbow" + side(s): mid,
                    "Fore" + side(s): (1 - t) * (1 - mid),
                }
            return p, w, [a * 0.27, p[1] / 220, 21 * i]

        body.patch(grid(16, 27, sleeve), True)
        for row in [23]:
            line = [sleeve(row, j * pi / 8) for j in range(17)]
            seam.piping([p for p, w, u in line], [w for p, w, u in line], 0.85)

    from collar import cut_collar

    cut_collar(panel, Cloth, trunk, mesh, seam, buttons)

    def placket(i, u):
        p = panel(1, 1, i, 0)[0] + [
            (u - 0.5) * 31,
            1.7 * smooth((i - 16) / 3),
            2.4 + 2 * sin(pi * u),
        ]
        return p, trunk(p), [u * 0.16, p[1] / 220]

    body.patch(grid(6, 20, placket, False))
    for u in [0, 1]:
        path = [placket(i, u)[0] for i in range(20)]
        seam.piping(path, list(map(trunk, path)), 1.05)
    # 领座两边顺着 V 形开口延伸至门襟，避开胸前的悬空横边。
    for s in (1, -1):
        path = [panel(s, 1, 19, j / 20)[0] + [0, 0, 1] for j in range(3)]
        seam.piping(path, list(map(trunk, path)), 0.92)
    for y in range(971, 1447, 88):
        z = np.interp(
            y,
            [panel(1, 1, i, 0)[0][1] for i in range(20)],
            [placket(i, 0.5)[0][2] for i in range(20)],
        )

        def disk(i, a):
            r, d = [(0.1, -2), (7, -1), (7, 3), (6, 4), (4, 2), (0.1, 2)][i]
            p = A([r * cos(a), y + r * sin(a), z + d])
            return p, trunk(p), [a / 10, i * 0.1]

        buttons.patch(grid(12, 6, disk))
    for obj in [
        body.finish(mesh, "Shirt", "e7d9c8", 2),
        seam.finish(mesh, "ShirtSeams", "c7b294"),
        buttons.finish(mesh, "ShirtButtons", "f6e9d2"),
    ]:
        from shoulder import fit_shirt

        fit_shirt(obj)
        drape(obj)
        correct(obj, "Seated", sitfold)
        for s in [1, -1]:

            def crease(x, y, z):
                k = (
                    bell((y - 1188) / 57)
                    * smooth((x * s - 156) / 54)
                    * smooth((z + 12) / 68)
                )
                return (
                    s * k * 3,
                    k * 3 * sin(y * 0.12),
                    k * (6 * sin(y * 0.16 + x * 0.018) - 4),
                )

            correct(obj, "Bend" + side(s), crease)
            # 前伸时三角肌牵动袖山，斜褶汇入腋前部，袖口保持原来的围度。
            if obj.name != "ShirtButtons":

                def reach(x, y, z):
                    u = s * x
                    sleeve = smooth((u - 153) / 40) * bell((y - 1326) / 104)
                    a = (z - 13) * 0.015
                    h = y - 0.35 * (u - 220) + 9 * sin(a * 2.5 + y * 0.026)
                    ripple = (
                        7 * bell((h - 1360) / 13)
                        - 4 * bell((h - 1378) / 14)
                        + 6 * bell((h - 1303) / 12)
                        - 4 * bell((h - 1318) / 12)
                        + 4 * bell((h - 1254) / 13)
                    )
                    ripple *= sleeve * (0.35 + 0.64 * smooth(a + 0.2))
                    # 袖山到内肘的布料沿斜向受力，谷线向外逐渐消失。
                    path = (
                        y - 1325 - 0.49 * z - 0.29 * (u - 224) + 0.003 * (z - 14) ** 2
                    )
                    fan = (
                        8.5 * bell(path / 13)
                        - 6.8 * bell((path - 18) / 14)
                        + 7 * bell((path + 65 - 0.37 * z) / 17)
                        - 5 * bell((path + 47 - 0.37 * z) / 14)
                    )
                    ripple += fan * smooth((u - 204) / 39) * bell((z - 4) / 67)
                    # 斜向拉力从肩峰下方分流，止于袖窿外侧；肘下不重复这些折线。
                    drag = y - 1284 - 0.56 * (z - 14) + 0.0031 * (z - 14) ** 2
                    fan_out = (
                        smooth((u - 197) / 40)
                        * bell((z - 8) / 62)
                        * smooth((y - 1160) / 54)
                    )
                    ridge = (
                        9 * bell(drag / 12)
                        - 6 * bell((drag - 16) / 13)
                        + 10 * bell((drag - 73 - 0.28 * z) / 15)
                        - 6 * bell((drag - 94 - 0.28 * z) / 18)
                        + 7 * bell((drag + 54 + 0.25 * z) / 12)
                        - 4 * bell((drag + 38 + 0.25 * z) / 11)
                    )
                    ripple += 0.42 * ridge * fan_out
                    # 背片横向拉紧，肩胛外缘向前包。斜褶从腋窝连到侧腰。
                    rear = (
                        smooth((-z - 17) / 59)
                        * bell((y - 1390) / 101)
                        * bell((u - 98) / 58)
                    )
                    sidepull = (
                        smooth((u - 107) / 47)
                        * smooth((190 - u) / 29)
                        * bell((y - 1241) / 131)
                    )
                    line = y - 0.92 * z - 1215 + 6 * sin(z * 0.045 + s)
                    drape = sidepull * (
                        8 * bell(line / 15)
                        - 6 * bell((line - 20) / 17)
                        + 7 * bell((line - 57) / 18)
                        - 5 * bell((line - 78) / 15)
                        + 6 * bell((line + 76) / 20)
                    )
                    # 屈肘时，内弯侧出现较短的斜褶，袖肘外侧展平。
                    inside = (
                        smooth((z + 15) / 57)
                        * smooth((u - 168) / 34)
                        * bell((y - 1200) / 61)
                    )
                    pinch = inside * (
                        5.5 * bell((y - 1192 + 0.43 * (u - 212) + s * 3) / 11)
                        - 4 * bell((y - 1205 + 0.40 * (u - 212)) / 13)
                        + 4.6 * bell((y - 1162 - 0.21 * (u - 227)) / 9)
                    )
                    capline = y + 0.58 * z + 0.34 * u
                    ripple += (
                        sleeve
                        * smooth((z + 38) / 72)
                        * (
                            6 * bell((capline - 1395) / 17)
                            - 5 * bell((capline - 1370) / 16)
                            + 3 * bell((capline - 1326) / 15)
                        )
                    )
                    tension = (
                        smooth((u - 45) / 114)
                        * smooth((182 - u) / 24)
                        * smooth((z - 31) / 62)
                        * bell((y - 1310) / 126)
                    )
                    d = y - 0.96 * u
                    gather = (
                        6 * bell((d - 1160) / 23)
                        - 5 * bell((d - 1189) / 21)
                        + 4 * bell((d - 1260) / 26)
                    )
                    cap = bell((y - 1410) / 60) * smooth((u - 151) / 46)
                    crown = cap * smooth((z + 12) / 86)
                    # 分散前举时压在腋下的余量，让肩头到袖管的上缘有连续切线。
                    return (
                        s
                        * (
                            (ripple + pinch) * (u - 206) / 54
                            + 4 * cap
                            + 0.81 * drape
                            + 5 * rear
                        ),
                        sleeve * 4 * sin(h * 0.051)
                        + 5 * crown
                        + 4 * rear
                        + 0.31 * pinch,
                        ripple * a
                        + tension * gather * 1.08
                        + 2 * smooth((u - 200) / 36) * bell((y - 1260) / 100)
                        + pinch
                        + 4 * rear
                        + 9 * crown
                        - 6 * cap * (1 - smooth(z / 50)),
                    )

                correct(obj, "Reach" + side(s), reach)
        if obj.name == "Shirt":
            from abduction_keys import cloth_keys, linen_reach

            linen_reach(obj)
            cloth_keys(obj)
            from collar import occlusion

            occlusion(obj)


def compress(ob):
    # 取实验室标准落座帧的蒙皮矩阵。将凳面约束逆变换回静止网格，避免逐帧读回顶点。
    import json
    from pathlib import Path

    pose = {
        k: A(a).reshape(4, 4).T
        for k, a in json.loads(
            Path(__file__).with_name("seat.json").read_text()
        ).items()
    }
    key = ob.data.shape_keys.key_blocks["Seated"]
    for i, v in enumerate(ob.data.vertices):
        if v.co.z < 0.68:
            continue
        mat = sum(
            g.weight * pose[ob.vertex_groups[g.group].name]
            for g in v.groups
            if ob.vertex_groups[g.group].name in pose
        )
        x, y, z = v.co
        p = mat @ A([x, z, -y, 1])
        f = smooth((0.26 - p[2]) / 0.09)
        if f and p[1] < 0.45:
            d = max(0, 0.4468 - p[1]) * f
            dx, dy, dz = np.linalg.solve(mat[:3, :3], [0, d, 0])
            key.data[i].co += Vector((dx, -dz, dy))


def pants(mesh):
    legs = Cloth()
    seams = Cloth()
    for s in [1, -1]:
        # 两条外侧弧在裆点以上合并为同一个腰圈。
        rows = [
            (87, 68, 95),
            (92, 69, 94),
            (113, 70, 85),
            (129, 74, 84),
            (155, 66, 78),
            (177, 72, 76),
            (205, 67, 72),
            (240, 67, 71),
            (320, 64, 72),
            (381, 65, 73),
            (416, 65, 73),
            (443, 65, 74),
            (466, 67, 76),
            (498, 69, 79),
            (524, 70, 77),
            (552, 69, 79),
            (628, 74, 85),
            (700, 79, 90),
            (782, 84, 98),
            (837, 87, 104),
            (864, 91, 109),
            (909, 94, 116),
            (967, 86, 112),
            (1032, 80, 103),
            (1042, 80, 102),
            (1046, 81, 102),
            (1073, 80, 101),
            (1076, 79, 98),
        ]

        def leg(i, a):
            y, rx, rz = rows[i]
            k = smooth((y - 770) / 165)
            q = smooth((y - 710) / 140)
            x = 96 - 6 * q
            ripple = bell((y - 158) / 68) * (
                9 * sin(3 * a + y * 0.042) + 8 * cos(a * 2 + y * 0.07)
            )
            ripple += 3 * sin(5 * a + y * 0.011 + s) + 7 * bell((y - 558) / 80) * cos(
                3 * a - y * 0.065
            )
            ripple += bell((y - 410) / 125) * (
                4 * sin(3 * a - 0.018 * y + s) + 3 * sin(5 * a + 0.013 * y)
            )
            ripple += 4 * bell((y - 680) / 96) * sin(4 * a - 0.024 * y + s)
            x += (rx + ripple) * sin(a)
            z = 7 + bell((y - 90) / 54) * 15 + (rz + ripple) * cos(a)
            y += (
                bell((y - 157) / 70) * 8 * sin(2 * a + s)
                + bell((y - 505) / 60) * 6 * sin(a + 0.034 * y)
                + bell((y - 100) / 45) * 16 * cos(a)
            )
            if i >= 20:
                b = min(pi, a)
                x = mix(x, (rx * 2 + 2) * sin(b), k)
                z = mix(z, 7 + rz * cos(b), k)
                if a >= pi or a < 0.01:
                    h = (a - pi) / pi if a >= pi else 1
                    x = 0
                    z = 7 - rz * cos(pi * h)
                    if i >= 21 and 0.001 < h < 0.999:
                        y = 864
                        z = 7 - 109 * cos(pi * h)

            t = smooth((y - 428) / 170)
            mid = 3.7 * t * (1 - t)
            hip = smooth((y - 833) / 153)
            w = {
                "Thigh" + side(s): t * (1 - mid) * (1 - hip),
                "Shin" + side(s): (1 - t) * (1 - mid),
                "Knee" + side(s): mid,
                "Hips": hip,
            }
            return [s * x, y, z], w, [a * 0.36, y / 240]

        def strip(start, end, n, closed):
            pts, fs, w, u = grid(
                n,
                end - start,
                lambda i, a: leg(i + start, a if closed else a * pi),
                closed,
            )
            legs.patch((pts, fs, w, u), True)

        strip(0, 21, 32, True)
        strip(20, len(rows), 17, False)
        line = [leg(i, pi / 2) for i in range(len(rows))]
        seams.piping([p for p, w, u in line], [w for p, w, u in line], 1.6)
        line = [leg(i, pi * (0.46 - (i - 20) * 0.037)) for i in range(20, 26)]
        seams.piping(
            [A(p) + [s * 1.3, 0, 1.3] for p, w, u in line], [w for p, w, u in line], 3
        )
    for ob in [
        legs.finish(mesh, "Pants", "736658"),
        seams.finish(mesh, "PantsSeams", "463c35"),
    ]:

        def bend(x, y, z):
            k = bell((y - 515) / 77)
            return (
                0,
                4 * k * sin(0.09 * y),
                k * (9 * sin(0.097 * y + 0.016 * x) - 3) * smooth((-z + 12) / 60),
            )

        correct(ob, "Seated", bend)
        compress(ob)


def shoes(mesh):
    for s in [-1, 1]:
        body = Cloth()
        sole = Cloth()
        lace = Cloth()
        trim = Cloth()
        w = {"Foot" + side(s): 1}

        # 不对称鞋楦。外侧小趾后收，内侧足弓收窄。
        def shoe(i, a):
            y, r, front, heel = [
                (-22, 0.93, 206, -78),
                (-21, 1, 209, -80),
                (-5, 1, 210, -81),
                (-1, 1.01, 210, -80),
                (1, 0.98, 209, -78),
                (10, 1, 207, -76),
                (36, 0.98, 204, -74),
                (54, 0.92, 189, -73),
                (63, 0.87, 149, -72),
                (81, 0.83, 97, -73),
                (111, 0.79, 68, -71),
                (117, 0.8, 65, -70),
                (119, 0.76, 64, -68),
                (104, 0.69, 58, -61),
            ][i]
            q = cos(a)
            z = (front + heel) / 2 + (front - heel) * np.sign(q) * abs(q) ** 0.82 / 2
            x = (
                96
                + np.sign(sin(a))
                * abs(sin(a)) ** 0.68
                * r
                * (53 + 8 * bell((z - 112) / 70) - 6 * bell((z + 38) / 52))
                - 4 * bell((z - 160) / 55)
            )
            y = y * 0.83 if y > 0 else y
            y += max(0, q) ** 5 * 5 - 11 * bell((i - 11) / 2) * sin(a) ** 2
            return [s * x, y, z], w, [a * 0.2, i * 0.1]

        sole.patch(grid(32, 5, shoe))
        body.patch(grid(32, 10, lambda i, a: shoe(i + 4, a)))
        for row in [3, 6, 11]:
            trim.piping([shoe(row, i * pi / 16)[0] for i in range(33)], [w] * 33, 1.65)
        for i in range(4):
            for k in [-1, 1]:
                path = [
                    [
                        96 * s + k * (u - 0.5) * 54,
                        57 + i * 9 + u * 8 + 5 * sin(u * pi),
                        137 - i * 18 - u * 16 - 11 * (2 * u - 1) ** 2,
                    ]
                    for u in np.linspace(0, 1, 9)
                ]
                lace.piping(path, [w] * 9, 2.2)

        def tongue(i, u):
            return (
                [
                    96 * s + (u - 0.5) * 65,
                    51 + i * 9 - 9 * (2 * u - 1) ** 2,
                    146 - i * 16,
                ],
                w,
                [u, i * 0.1],
            )

        body.patch(grid(9, 7, tongue, False))
        for obj, name, color in [
            (body, "Leather", "4e3527"),
            (sole, "Sole", "382821"),
            (lace, "Laces", "91735b"),
            (trim, "Welt", "75533b"),
        ]:
            obj.finish(mesh, "Shoe" + name + side(s), color, 0 if obj == trim else 1)


def dress(mesh, bones):
    shirt(mesh)
    pants(mesh)
    shoes(mesh)
