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
    # 只取从腰部连到两条裤腿的主片，排除框选范围内的前臂。
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    faces = np.asarray(faces)
    edges = (faces.ravel(), faces[:, [1, 2, 0]].ravel())
    n, group = connected_components(coo_matrix((np.ones(faces.size), edges),
                                           shape=(len(ids), len(ids))), directed=False)
    keep = group == np.bincount(group).argmax()
    faces = (np.cumsum(keep)-1)[faces[keep[faces[:,0]]]]
    out = np.asarray(out)[keep]
    ids = np.int32(ids)[keep]
    w = np.float32(out)[:, None]

    def mix(a):
        return a[ids[:, 0]] * (1 - w) + a[ids[:, 1]] * w

    h = mix(v)[:, 1]
    c = np.tile([0.211, 0.24, 0.285], (len(h), 1))
    c[h > 1.11] = [0.142, 0.158, 0.182]
    c[h < 0.858] = [0.152, 0.185, 0.22]
    return mix, np.int32(faces), c
