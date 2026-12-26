"""裁剪裤管与腰，发梢适配。"""

import numpy as np


def hems(v, f):
    cent = v[f].mean(1)
    tri = f[(abs(cent[:, 0]) < 0.205) & (cent[:, 1] > 0.80) & (cent[:, 1] < 1.18)]
    out = []
    ids = []
    faces = []
    indexes = {}

    def point(i, j, t):
        k = (i, j)
        if k not in indexes:
            indexes[k] = len(ids)
            ids.append((i, j))
            out.append(t)
        return indexes[k]

    for abc in tri:
        heights = v[abc, 1]
        if min(heights) > 1.135 or max(heights) < 0.847:
            continue
        poly = []
        for i, j in zip(abc, abc[[1, 2, 0]]):
            if 0.847 <= v[i, 1] <= 1.135:
                poly.append(point(i, i, 0))
            for lim in (0.847, 1.135):
                a, b = sorted((i, j))
                if (v[a, 1] - lim) * (v[b, 1] - lim) < 0:
                    poly.append(point(a, b, (lim - v[a, 1]) / (v[b, 1] - v[a, 1])))
        for i in range(1, len(poly) - 1):
            faces.append([poly[0], poly[i], poly[i + 1]])
    ids = np.int32(ids)
    w = np.float32(out)[:, None]

    def mix(a):
        return a[ids[:, 0]] * (1 - w) + a[ids[:, 1]] * w

    h = mix(v)[:, 1]
    c = np.tile([0.211, 0.24, 0.285], (len(h), 1))
    c[h > 1.11] = [0.142, 0.158, 0.182]
    c[h < 0.858] = [0.152, 0.185, 0.22]
    return mix, np.int32(faces), c


def trim(d):
    v = d["v"].copy()
    # 由原始发卡轻量补充发丝，避开眉眼，整理向前突出和两鬓的散丝。
    x, y, z = v.T
    s = np.clip((z - 0.055) / 0.051, 0, 1) * np.clip((1.811 - y) / 0.08, 0, 1)
    v[:, 1] += s * 0.041
    v[:, 2] -= np.maximum(0, z - 0.095) * 0.77
    v[:, 0] *= 1 - 0.144 * np.clip((abs(x) - 0.065) / 0.04, 0, 1)
    v[:, 0] += np.tanh(x / 0.02) * 0.013 * s
    v[::2] = v[::2] * 0.72 + v[1::2] * 0.28
    v[1::2] = v[1::2] * 0.72 + v[::2] * 0.28
    d["v"] = v
    return d
