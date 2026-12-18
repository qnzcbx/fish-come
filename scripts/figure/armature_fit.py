"""沿上肢骨轴重新布置肌腹、尺骨缘与肘窝的截面，单位毫米。"""

import bmesh
import numpy as np
from anatomy import bell, smooth


def profile(y, knots):
    # 单调三次插值。极值点使用水平切线，不在腕骨和肘尖引入折角。
    h, value = np.array(knots, dtype=float).T
    slope = np.diff(value) / np.diff(h)
    dv = np.zeros_like(h)
    dv[1:-1] = np.where(slope[:-1] * slope[1:] > 0, (slope[:-1] + slope[1:]) / 2, 0)
    j = np.clip(np.searchsorted(h, y) - 1, 0, len(h) - 2)
    width = h[j + 1] - h[j]
    t = np.clip((y - h[j]) / width, 0, 1)
    return (
        value[j]
        + smooth(t) * (value[j + 1] - value[j])
        + width * t * (1 - t) * ((1 - t) * dv[j] - t * dv[j + 1])
    )


def fit(ob):
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    layer = bm.verts.layers.deform.active
    names = [g.name for g in ob.vertex_groups]

    def arm(v):
        return (
            sum(
                w
                for k, w in v[layer].items()
                if names[k].startswith(
                    ("Upper", "Elbow", "Fore", "Roll", "Hand", "Palm", "D")
                )
            )
            > 0.99
        )

    # 保留贯通的肘横纹，给弯曲内侧和腕部细分一圈。
    edges = [
        e for e in bm.edges if all(0.894 < v.co.z < 1.281 and arm(v) for v in e.verts)
    ]
    bmesh.ops.subdivide_edges(bm, edges=edges, cuts=1, use_grid_fill=True)
    vs = [v for v in bm.verts if 0.874 < v.co.z < 1.395 and arm(v)]
    x, m, y = np.array([v.co[:] for v in vs]).T * 1000
    s = np.sign(x)
    z = -m
    u = abs(x)
    # 用原环的实际包络作参照。左右使用同一截面表，保留尺侧和桡侧的不对称。
    # 高度、横径、前后径、横向中心、前后中心。
    table = np.array(
        [
            [880, 47, 86, 204, 22],
            [900, 39, 63, 211, 14],
            [918, 35.8, 49.5, 216, 10.4],
            [930, 39.5, 52.2, 216.7, 10.8],
            [950, 41.3, 54.3, 217, 11],
            [970, 41.7, 54, 217, 11],
            [990, 44.7, 54, 217.4, 11],
            [1010, 50.7, 56, 218, 11],
            [1030, 57.7, 60.2, 218.6, 11.6],
            [1050, 65.4, 66.4, 219.1, 12.2],
            [1070, 73.6, 73.7, 219.6, 13.3],
            [1090, 81.5, 80.6, 220, 15],
            [1110, 86.8, 85, 220, 16.8],
            [1130, 87.1, 85.2, 220, 18.1],
            [1155, 81, 82.6, 219.7, 20.1],
            [1172, 77.3, 81, 218.4, 21.1],
            [1185, 76, 80.4, 216, 20.4],
            [1200, 75.6, 79.2, 212.4, 20.3],
            [1220, 75, 86.6, 207.5, 19.8],
            [1240, 76.5, 97.2, 203.2, 17.8],
            [1260, 79.7, 106.3, 199.5, 15.6],
            [1290, 86, 115.7, 195.7, 12.9],
            [1320, 83.8, 112, 193, 10.6],
            [1360, 77, 123, 189, 7.5],
        ]
    )
    w, d, cx, cz = [profile(y, table[:, [0, i]]) for i in range(1, 5)]
    lateral = (u - cx) * 2 / w
    front = (z - cz) * 2 / d
    # 腕骨至桡侧伸肌的长弧。肱桡肌越过肘窝，肱二头肌腱向内侧过渡。
    width = profile(
        y,
        [
            (880, 48),
            (918, 45),
            (950, 47),
            (990, 54),
            (1040, 69),
            (1085, 80),
            (1127, 86),
            (1175, 80),
            (1210, 84),
            (1294, 95),
            (1360, 91),
        ],
    )
    depth = profile(
        y,
        [
            (880, 87),
            (919, 59),
            (965, 60),
            (1015, 66),
            (1075, 83),
            (1123, 95),
            (1178, 90),
            (1220, 98),
            (1290, 111),
            (1360, 117),
        ],
    )
    wgt = smooth((y - 882) / 34) * smooth((1370 - y) / 65)
    # 取椭圆与原有截面的中间形状，保留骨点。避免将肌腹还原为规则旋转体。
    norm = np.hypot(lateral, front).clip(0.8, 1.2)
    restore = 1 + (0.54 - 0.27 * smooth((y - 1180) / 110)) * (1 / norm - 1)
    nx = cx + lateral * width * 0.5 * restore
    nz = cz + front * depth * 0.5 * restore
    nx += 4.8 * bell((y - 1220) / 76) + 1.3 * bell((y - 1010) / 55)
    nz -= 5.4 * bell((y - 1165) / 68) + 2 * bell((y - 1260) / 67)
    nx += (
        2.2
        * bell((y - 1150 + 19 * front) / 56)
        * smooth(lateral)
        * smooth(front + 0.65)
    )
    nz += 3 * bell((y - 1210 - 11 * lateral) / 56) * smooth(front)
    nz -= 3.2 * bell((y - 1175) / 19) * smooth(-front)
    nz += 1.6 * bell((y - 980 - 22 * lateral) / 62) * front
    u += (nx - u) * wgt
    z += (nz - z) * wgt
    for v, a, b, h in zip(vs, s * u, z, y):
        v.co = (a * 0.001, -b * 0.001, h * 0.001)
        if not 1062 < h < 1262:
            continue
        # 肘尖的短弧与肘窝的长弧分别过渡。旋转从肘下开始，腕表处已传完。
        side = "L" if a > 0 else "R"
        span = 58 + 14 * float(smooth((b + 16) / 61))
        t = float(smooth(0.5 + (h - 1172) / (2 * span)))
        center = 3.56 * t * (1 - t)
        roll = max(0, min(3, (1172 - h - 45) / 52))
        w = {
            "Upper": t * (1 - center),
            "Elbow": center,
            "Fore": (1 - t) * (1 - center) * max(0, 1 - roll),
            "Roll1": (1 - t) * (1 - center) * max(0, 1 - abs(roll - 1)),
            "Roll2": (1 - t) * (1 - center) * max(0, 1 - abs(roll - 2)),
        }
        weights = v[layer]
        weights.clear()
        for k, weight in w.items():
            if weight > 1e-7:
                weights[names.index(k + side)] = weight
    # 重新分配细分后不均的边距，约束在肘窝及上臂相邻环。
    for _ in range(5):
        updates = []
        for v in vs:
            h = v.co.z * 1000
            if not 900 < h < 1360:
                continue
            k = 0.54 * float(smooth((h - 900) / 75) * smooth((1360 - h) / 70))
            avg = sum((e.other_vert(v).co for e in v.link_edges), v.co * 0) / len(
                v.link_edges
            )
            updates.append((v, v.co.lerp(avg, k)))
        for v, p in updates:
            v.co = p
    bm.normal_update()
    bm.to_mesh(ob.data)
    bm.free()
    ob.data.update()
