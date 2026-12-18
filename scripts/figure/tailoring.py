"""无脸头模、服装纸样与鞋楦。坐标使用人物设计空间，全部绑定在同一骨架上。"""

from math import sin, cos, pi, exp
import numpy as np


def grid(n, m, fun, closed=True):
    P = []
    F = []
    W = []
    U = []
    for i in range(m):
        for j in range(n):
            p, w, uv = fun(i, j * 2 * pi / n if closed else j / (n - 1))
            P.append(p)
            W.append(w)
            U.append(uv)
            if i and (j or closed):
                a = i * n + (j - 1) % n
                b = i * n + j
                F.append([a - n, b - n, b, a])
    return P, F, W, U


def head(mesh):
    rings = [
        (1573, 3, 83, 79),
        (1576, 27, 106, 42),
        (1583, 43, 115, -2),
        (1602, 57, 119, -26),
        (1640, 68, 130, -49),
        (1690, 76, 133, -63),
        (1736, 76, 126, -59),
        (1771, 62, 107, -41),
        (1792, 39, 79, -18),
        (1801, 15, 48, 13),
        (1802, 0.2, 31, 30),
    ]

    def skull(i, a):
        y, r, front, back = rings[i]
        q = cos(a)
        return (
            [
                r * sin(a),
                y + max(0, 1620 - y) * 0.38 * (1 - q) / 2,
                (front + back + (front - back) * q) * 0.5,
            ],
            {"Head": 1},
            [a, i * 0.23],
        )

    mesh("Crown", *grid(40, len(rings), skull)[:3], "ead9c8", sub=1, fix=True)
    for s in [1, -1]:

        def ear(i, a):
            h, x = [
                (0.01, 65),
                (1, 72),
                (1.1, 82),
                (0.75, 86),
                (0.63, 78),
                (0.4, 76),
                (0.03, 75),
            ][i]
            return (
                [
                    s * (x - 4 * sin(a)),
                    1659 + h * 26 * cos(a),
                    23 + h * 15 * sin(a) - 5 * cos(a),
                ],
                {"Head": 1},
                [a, i],
            )

        mesh("Ear" + str(s), *grid(20, 7, ear)[:3], "ead9c8", sub=1, fix=True)
