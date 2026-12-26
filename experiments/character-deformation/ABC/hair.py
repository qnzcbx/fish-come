"""D7 原发卡和发丝在 A、C 头上的静态适配。内部用 mm，写出为 m。

运行 hair.py 生成 K0 两组发型，K2 在组装时沿 Z 平移 0.0325 m。
运行 hair.py --check 仅验证现有资产，包括发根距离、UV、面索引、色域与坐标。
"""

import sys
from pathlib import Path

import numpy as np
from scipy.spatial import cKDTree

HERE = Path(__file__).resolve().parent
DATA = HERE / "data"
SRC = HERE.parent / "K2" / "k0"


def read(p):
    with np.load(p) as a:
        return dict(a)


def smooth(a, b, x):
    t = ((x - a) / (b - a)).clip(0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def unit(v):
    return v / np.maximum(np.linalg.norm(v, axis=1, keepdims=True), 1e-12)


def retarget(xyz, head):
    x, y, z = xyz.T
    side = smooth(48, 82, abs(x))
    top = smooth(1780, 1850, y)
    front = smooth(0, 86, z)
    back = smooth(-6, -79, z)
    rise = (10.0 + 3.5 * front) * (1.0 - top) - 0.4 * top
    qx = x * (0.964 + 0.033 * top)
    qz = z + back * (4.0 + 15.0 * smooth(1810, 1668, y)) - front * (2.4 + 3.9 * (1.0 - top))
    qz += 6.5 * smooth(-18, -75, z) * smooth(1730, 1658, y)
    q = np.column_stack((qx, y + rise, qz))
    # 用新头的上颅宽度和枕部投影微调。
    region = head[(head[:, 1] > 1760) & (head[:, 1] < 1795)]
    width = np.percentile(np.abs(region[:, 0]), 99)
    rear = np.percentile(region[:, 2], 1)
    q[:, 0] *= 1.0 + (width - 76.0) * 0.008 * side
    q[:, 2] += (rear + 79.0) * back
    return q


def fit_strands(src, head, hair):
    # 原生 CURVES 的控制点在未求值的坐标中。按发根与 D7 头皮的最近点求带先验的仿射配准。
    original = src["v"].astype(float).reshape(-1, 8, 2, 3) * 1000
    center = original.mean(2)
    body = read(SRC / "base.npz")["v"].astype(float) * 1000
    tree = cKDTree(body[body[:, 1] > 1670])

    def normalized(a):
        return np.c_[(a - [0.0, 1750.0, 35.0]) / [65.0, 55.0, 80.0], np.ones(len(a))]

    root = center[:, 0]
    mat = normalized(root)
    prior = np.array([[-4.0, 0.0, 0.0], [0.0, 0.0, 0.0], [0.0, 0.0, 0.0], [0.0, 6.0, -34.0]])
    coef = prior.copy()
    solve = np.linalg.pinv(np.vstack([mat, 4 * np.eye(4)]))
    for _ in range(45):
        _, j = tree.query(root + mat @ coef)
        coef = solve @ np.vstack([tree.data[j] - root, 4 * prior])
    v = center.reshape(-1, 3)
    v += normalized(v) @ coef
    x, y, z = v.T
    # 短鬓发和额前发梢略保留弯曲，避免旧绑定状态的发丝向外悬伸。
    x *= 1.0 - 0.085 * smooth(53, 101, abs(x))
    z += smooth(-49, -112, z) * 6.0 * smooth(1800, 1685, y)
    z -= smooth(100, 143, z) * 7.0
    y += smooth(1780, 1725, y) * smooth(66, 115, z) * 4.0
    q = retarget(v, head).reshape(-1, 8, 3)
    # 用目标头皮邻域顶点的加权均值重新定位发根，沿径向内收 0.7 mm。
    scalp = head[(head[:, 1] > 1680) & (np.abs(head[:, 0]) < 82)]
    d, i = cKDTree(scalp).query(q[:, 0], k=7)
    factors = 1 / (0.7 + d) ** 2
    skin = (factors[:, :, None] * scalp[i]).sum(1) / factors.sum(1)[:, None]
    inward = unit(skin - [0.0, 1750.0, 6.0])
    t = np.linspace(0.0, 1.0, 8)
    q += (skin - 0.7 * inward - q[:, 0])[:, None, :] * smooth(0.42, 0, t)[None, :, None]
    # 散丝仅保留烘焙发卡周围的局部飞丝，发根不参与。
    tree = cKDTree(hair)
    a = q.reshape(-1, 3)
    d, i = tree.query(a, k=6)
    w = 1.0 / (d + 1.0) ** 2
    guide = (w[:, :, None] * hair[i]).sum(1) / w.sum(1)[:, None]
    weight = smooth(2.4, 13.0, d[:, 0]).reshape(-1, 8) * smooth(0.0, 0.32, t)[None, :]
    q += (guide.reshape(q.shape) - q) * weight[:, :, None] * 0.68
    q[:, 1:-1] = 0.84 * q[:, 1:-1] + 0.08 * (q[:, :-2] + q[:, 2:])
    tangent = np.gradient(q, axis=1)
    lat = unit(np.cross(tangent, q - [0.0, 1755.0, 6.0]).reshape(-1, 3)).reshape(q.shape)
    w = 0.218 - 0.168 * t**2
    d = lat * w[None, :, None]
    return np.stack((q - d, q + d), axis=2).reshape(-1, 3)


def scalp(head, tri):
    x, y, z = head.T
    # 前缘藏于额前发束之下，耳廓让空，发尾向项部过渡。
    boundary = np.interp(
        z,
        [-95, -55, -33, -20, -8, 10, 32, 48, 65, 82, 96, 117],
        [1673, 1680, 1696, 1715, 1743, 1755, 1758, 1752, 1770, 1796, 1805, 1803],
    )
    boundary += smooth(62, 98, z) * (
        2.1 + 2.8 * np.sin(0.105 * x) ** 2 - 1.8 * np.exp(-(((x + 10.0) / 8.0) ** 2))
    )
    boundary += 6.0 * np.exp(-(((z + 16.0) / 15.0) ** 2))
    inside = y - boundary
    p, q, r = head[tri].transpose(1, 0, 2)
    n = np.cross(q - p, r - p)
    normals = np.zeros_like(head)
    for t in tri.T:
        np.add.at(normals, t, n)
    norm = unit(normals)
    ids, f = np.unique(tri[(inside[tri] > -4).all(1)], return_inverse=True)
    v = head[ids] + norm[ids] * (0.98 - 3.0 * smooth(4, -4, inside[ids]))[:, None]
    c = np.array([0.085, 0.071, 0.067]) * np.ones_like(v)
    return v, f.reshape(-1, 3), c


def build(letter):
    h = read(DATA / f"K0-{letter}.npz")
    head = h["head"].astype(float) * 1000
    cards = read(SRC / "hair.npz")
    strands = read(SRC / "hair_strands.npz")
    hair = retarget(cards["v"].astype(float) * 1000, head)
    tips = fit_strands(strands, head, hair)
    card_color = np.load(SRC / "hair_rgba.npy")[:, :3]
    # D7 的发卡顶点色为线性 RGB。写为 sRGB，透明度沿用原 UV 与 k0/hair.png。
    color = np.clip(
        (1.055 * np.power(card_color, 1 / 2.4) - 0.055) * [0.98, 0.958, 0.88], 0.055, 0.24
    )
    fibres_color = strands["rgb"] * [1.04, 1.24, 1.44]
    out = {
        "Hair_v": hair,
        "Hair_f": cards["f"],
        "Hair_rgb": color,
        "Hair_uv": cards["uv"],
        "Strands_v": tips,
        "Strands_f": strands["f"],
        "Strands_rgb": fibres_color,
    }
    out["Cap_v"], out["Cap_f"], out["Cap_rgb"] = scalp(head, h["head_f"])
    out = {
        k: np.int32(q) if k.endswith("_f") else np.float32(q * 0.001 if k.endswith("_v") else q)
        for k, q in out.items()
    }
    for k, a in out.items():
        assert np.isfinite(a).all(), k
    np.savez_compressed(DATA / f"hair-{letter}.npz", **out)
    print(letter, [(k, a.shape) for k, a in out.items()], flush=True)


def contact(roots, triangles):
    """以相邻的 16 张三角面为候选，取投影点或最近边，测定距头皮的有向距离。"""
    tree = cKDTree(triangles.mean(1))
    _, idx = tree.query(roots, k=16)
    a, b, c = triangles[idx].reshape(-1, 3, 3).transpose(1, 0, 2)
    q = np.repeat(roots, 16, axis=0)
    n = unit(np.cross(b - a, c - a))
    dist = ((q - a) * n).sum(1)
    p = q - n * dist[:, None]
    inside = np.ones(len(q), bool)
    closest = np.full(len(q), np.inf)
    for u, v in [(a, b), (b, c), (c, a)]:
        d = v - u
        inside &= (np.cross(d, p - u) * n).sum(1) >= 0.0
        t = np.clip(((q - u) * d).sum(1) / np.maximum((d * d).sum(1), 1.0e-12), 0.0, 1.0)
        d2 = np.linalg.norm(q - u - t[:, None] * d, axis=1)
        closest = np.minimum(closest, d2)
    distance = np.where(inside, abs(dist), closest)
    select = np.argmin(distance.reshape(-1, 16), 1) + 16 * np.arange(len(roots))
    return np.sign(dist[select]) * distance[select]


def verify(tag):
    d = read(DATA / f"hair-{tag}.npz")
    body = read(DATA / f"K0-{tag}.npz")
    other = read(DATA / f"K2-{tag}.npz")
    v = body["head"].astype(float) * 1000
    f = body["head_f"]
    raw = read(SRC / "hair.npz")
    assert np.array_equal(raw["uv"], d["Hair_uv"]) and np.array_equal(raw["f"], d["Hair_f"])
    assert np.max(np.abs(other["head"] - body["head"] - [0, 0, 0.0325])) < 1e-6
    for part in ["Hair", "Strands", "Cap"]:
        a = d[part + "_v"] * 1000
        tri = d[part + "_f"]
        assert 0 <= tri.min() and tri.max() < len(a)
        r = d[part + "_rgb"]
        assert r.min() >= 0 and r.max() <= 1
        print(tag, part, "bounds", np.round(a.min(0), 1), np.round(a.max(0), 1))
    roots = d["Strands_v"].reshape(-1, 8, 2, 3)[:, 0].mean(1) * 1000
    distances = contact(roots, v[f])
    assert np.all((distances < 0.0) & (distances > -2.0))
    print(
        "strand roots signed clearance (mm)",
        np.round(np.percentile(distances, [0, 1, 5, 50, 95, 99, 100]), 3),
    )
    print(len(roots), "roots checked")
    print(
        "cap", np.round(np.percentile(contact(d["Cap_v"] * 1000, v[f]), [0, 1, 5, 50, 95, 100]), 3)
    )


if __name__ == "__main__":
    for letter in "AC":
        if "--check" not in sys.argv:
            build(letter)
        verify(letter)
