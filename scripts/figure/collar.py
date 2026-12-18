"""小尖领。从领圈缝合线放出领座，再绕折线向胸前翻落。"""

import numpy as np
from math import sin, cos, pi, exp
from tailoring import grid


def cut_collar(panel, Cloth, trunk, mesh, seam, buttons):
    stand, leaf = Cloth(), Cloth()

    def curve(points, u):
        # 三次插值跨过后中线，折边首尾保留尖角。
        a = u * (len(points) - 1)
        i = min(int(a), len(points) - 2)
        t = a - i
        p, q, r, h = [
            np.array(points[max(0, min(i + j, len(points) - 1))]) for j in [-1, 0, 1, 2]
        ]
        return q + 0.5 * t * (
            r - p + t * (2 * p - 5 * q + 4 * r - h + t * (3 * (q - r) + h - p))
        )

    for s in [1, -1]:

        def collar_point(u, t):
            # 折线外缘到领尖。后领高度和前领宽度分别控制。
            a = curve(
                [
                    (34, 1499, 103),
                    (48, 1519, 80),
                    (57, 1535, 53),
                    (63, 1549, 26),
                    (66, 1554, -5),
                    (61, 1554, -31),
                    (49, 1554, -52),
                    (26, 1554, -64),
                    (0, 1554, -68),
                ],
                u,
            )
            b = curve(
                [
                    (74, 1456, 119),
                    (79, 1488, 96),
                    (84, 1510, 73),
                    (90, 1525, 40),
                    (90, 1527, -4),
                    (79, 1522, -41),
                    (60, 1518, -62),
                    (34, 1516, -73),
                    (0, 1516, -77),
                ],
                u,
            )
            # 翻折上缘有回弯，领尖靠重力搭在前胸。
            p = a + (b - a) * t
            p[1] += sin(pi * t) * (4 + 3 * u) + 1.6 * s * (1 - u) ** 6 * t
            p[0] += sin(pi * t) * (5 * sin(pi * u) + 1.5 * (1 - u))
            p[2] += sin(pi * t) * cos(pi * u) * 6.2
            p[0] *= s
            return p

        def weights(p, u, t):
            w = trunk(p)
            c = 0.055 * (1 - t) * min(1, u * 4)
            return {**{k: v * (1 - c) for k, v in w.items()}, "Neck": c}

        def stand_point(i, u):
            t = i / 6
            edge = collar_point(u, 0)
            l = 0.075 + 0.725 * u
            p = panel(s, 1 if l <= 0.4 else -1, 19, min(l, 0.8 - l))[0]
            p = p + np.array([0, -4, 2 * exp(-((u / 0.15) ** 2))])
            v = edge + (p - edge) * t
            v[0] -= s * 1.8 * sin(pi * t) * sin(pi * u)
            return v, weights(v, u, t), [s * u * 1.2, t * 0.16]

        def leaf_point(i, u):
            t = [0, 0.045, 0.11, 0.26, 0.54, 0.77, 0.92, 0.98, 1][i]
            v = collar_point(u, t)
            return v, weights(v, u, t), [s * u * 1.2, t * 0.245]

        stand.patch(grid(33, 7, stand_point, False), True)
        leaf.patch(grid(33, 9, leaf_point, False), True)
        # 双层包边。距外缘约三毫米的线迹跟随领片弯折。
        for t, r in [(1, 0.81), (0.915, 0.38)]:
            line = [collar_point(j / 48, t) for j in range(49)]
            seam.piping(line, [weights(v, j / 48, t) for j, v in enumerate(line)], r)
        path = [collar_point(0, j / 18) for j in range(19)]
        seam.piping(path, list(map(trunk, path)), 0.8)
        # 解开的领扣留在领座一侧，另一侧为绣边扣眼。
        center = stand_point(2, 0.027)[0] + [s * 2, 0, 3.6]
        if s < 0:

            def disk(i, a):
                r, h = [
                    (0.05, -1),
                    (4.7, -1),
                    (5, 1.4),
                    (4, 2.1),
                    (2, 1.4),
                    (0.05, 1.4),
                ][i]
                p = center + [r * cos(a), r * sin(a), h]
                return p, trunk(p), [a * 0.12, i * 0.02]

            buttons.patch(grid(14, 6, disk))
        else:
            hole = [
                center + [2 * cos(a), 4.5 * sin(a), 0]
                for a in np.linspace(0, 2 * pi, 21)
            ]
            seam.piping(hole, list(map(trunk, hole)), 0.52)
    for cloth, name in [(stand, "ShirtStand"), (leaf, "ShirtCollar")]:
        ob = cloth.finish(mesh, name, "e7d9c8", 1)
        import bpy

        mod = ob.modifiers.new("双层薄麻布", "SOLIDIFY")
        mod.thickness = 0.00115
        mod.offset = 0
        bpy.context.view_layer.objects.active = ob
        bpy.ops.object.modifier_move_to_index(modifier=mod.name, index=0)
        bpy.ops.object.modifier_apply(modifier=mod.name)


def occlusion(ob):
    # 在过肩和前胸烘焙领片与衣身的实际距离，写入第二套 UV 的空闲分量。
    import bpy
    from mathutils.bvhtree import BVHTree

    leaf = bpy.data.objects["ShirtCollar"].data
    tree = BVHTree.FromPolygons(
        [v.co[:] for v in leaf.vertices], [f.vertices[:] for f in leaf.polygons]
    )
    shade = np.zeros(len(ob.data.vertices))
    for v in ob.data.vertices:
        if v.co.z > 1.405 and abs(v.co.x) < 0.144:
            distance = tree.find_nearest(v.co)[3]
            shade[v.index] = exp(-((distance / 0.011) ** 2))
    uv = ob.data.uv_layers[1].data
    for loop in ob.data.loops:
        uv[loop.index].uv.y = 1 - shade[loop.vertex_index]
