"""ABC 皮肤和眉睫。只读输入几何。中间按毫米运算，交付位置为米，颜色为 sRGB。"""

from pathlib import Path

import numpy as np
from scipy.interpolate import PchipInterpolator
from scipy.ndimage import gaussian_filter1d
from scipy.spatial import cKDTree

ROOT = Path(__file__).resolve().parent
CACHE = ROOT.parents[2] / ".cache/gnm"
DATA = ROOT / "data"
MODELS = ("K0-A", "K0-C", "K2-A", "K2-C")
with np.load(CACHE / "gnm_head.npz") as h:
    groups = {
        name: flags.astype(bool) for name, flags in zip(h["vertex_group_names"], h["vertex_groups"])
    }
marks = np.loadtxt(CACHE / "src/gnm/shape/data/landmarks/head_sparse_68.txt")
weights = marks[:, 1::2]
weights /= weights.sum(1, keepdims=True)
with np.load(ROOT.parent / "K2/k0/brow.npz") as brow:
    fibers, brow_f = brow["v"].astype(float) * 1000, brow["f"].copy()


def sat(x):
    return np.clip(x, 0.0, 1.0)


def ease(x):
    a = sat(x)
    return a * a * (3 - 2 * a)


def front(v, f, xy):
    """沿 Z 轴精确投射到最前方三角面，各三角面的外接球只用于加速。"""
    tri = v[f]
    take = ((tri[:, :, :2].max(1) >= xy.min(0)) & (tri[:, :, :2].min(1) <= xy.max(0))).all(1)
    tri = tri[take]
    center = tri[:, :, :2].mean(1)
    radius = np.linalg.norm(tri[:, :, :2] - center[:, None], axis=2).max(1)
    ids = cKDTree(xy).query_ball_point(center, radius + 1e-6)
    z = np.full(len(xy), -np.inf)
    for (a, b, c), items in zip(tri, ids):
        if not items:
            continue
        i = np.asarray(items)
        u, t = b - a, c - a
        det = u[0] * t[1] - u[1] * t[0]
        if abs(det) < 1e-10:
            continue
        x, y = (xy[i] - a[:2]).T
        m, n = (x * t[1] - y * t[0]) / det, (u[0] * y - u[1] * x) / det
        ok = (m >= -1e-7) & (n >= -1e-7) & (m + n <= 1.0000001)
        z[i[ok]] = np.maximum(z[i[ok]], a[2] + u[2] * m[ok] + t[2] * n[ok])
    return z


def project_lids(v, f, s):
    # 以眼球和颌面表面两张正投影深度图的交线为睫缘，保留各头型独立的眼裂。
    side = groups["left_eye" if s > 0 else "right_eye"]
    center = v[side & groups["pupils"]].mean(0)
    x = np.linspace(19, 49, 153)
    y = np.arange(-8.0, 7.51, 0.10) + center[1]
    grid = np.stack(np.meshgrid(x * s, y, indexing="ij"), -1).reshape(-1, 2)
    near = groups["skin"] & (v[:, 2] > center[2] - 18) & (v[:, 0] * s > 8)
    skin = front(v, f[near[f].all(1)], grid).reshape(len(x), -1)
    eye = front(v, f[side[f].all(1)], grid).reshape(len(x), -1)
    opened = eye > skin
    valid = opened.sum(1) > 3
    top = len(y) - 1 - opened[:, ::-1].argmax(1)
    bottom = opened.argmax(1)
    ii = np.where(valid)[0]
    return [(x[ii], y[q[ii]], eye[ii, q[ii]]) for q in [top, bottom]]


def landmarks(v):
    return (v[marks[:, ::2].astype(int)] * weights[:, :, None]).sum(1)


def lip_fold(h, f, lm):
    # 上、下唇内缘在闭合状态会相互遮挡，用正面深度谷定位真实唇缝。
    half = (lm[54, 0] - lm[48, 0]) * 0.455
    x = np.linspace(-half, half, 137)
    ends = lm[48, 1] + (lm[54, 1] - lm[48, 1]) * (x - lm[48, 0]) / (lm[54, 0] - lm[48, 0])
    mid = (lm[62, 1] + lm[66, 1]) * 0.5 + 0.5
    guess = mid + ease((abs(x) / half - 0.37) / 0.63) * (ends - mid)
    y = guess[:, None] + np.arange(-1.65, 1.66, 0.05)
    xy = np.stack([np.broadcast_to(x[:, None], y.shape), y], axis=-1).reshape(-1, 2)
    sel = groups["skin"] & (h[:, 2] > lm[48, 2] - 10.0)
    z = front(h, f[sel[f].all(1)], xy).reshape(y.shape)
    line = y[np.arange(len(x)), (z + 0.068 * (y - guess[:, None]) ** 2).argmin(1)]
    return x, gaussian_filter1d(line, 2.3)


def palette(p, h, f, m, lm, fold, eyelids):
    x, y, z = p.T
    c = np.tile([0.88, 0.735, 0.659], (len(p), 1))

    def mix(w, rgb):
        c[:] += sat(w)[:, None] * (np.array(rgb) - c)

    def spot(a, b, i, j):
        return np.exp(-(((abs(x) - a) / i) ** 2) - ((y - b) / j) ** 2)

    # 躯干肤色以低频渐变为主，关节、指尖和肩峰微红。
    mix(ease((y - 1480) / 130.0) * 0.30, [0.925, 0.787, 0.704])
    mix(spot(188, 1480, 125, 85) * 0.19, [0.896, 0.595, 0.515])
    mix(spot(100, 510, 72, 78) * 0.28, [0.824, 0.542, 0.47])
    mix((spot(250, 1210, 65, 78) + spot(104, 90, 60, 67)) * 0.23, [0.839, 0.555, 0.478])
    mix(
        ease((abs(x) - 159) / 51) * ease((1100 - y) / 150.0) * ease((y - 650) / 60.0) * 0.42,
        [0.908, 0.606, 0.538],
    )
    mix(
        ease((y - 1150) / 180) * ease((1500 - y) / 86) * ease((z - 50) / 45) * 0.24,
        [0.975, 0.815, 0.72],
    )
    # 以同一独立头自己的眼、鼻、唇坐标定义颜面区域。
    a = lm[30]
    forward = ease((z - a[2] + 84.0) / 47.0)
    eye_y = lm[[37, 38, 43, 44], 1].mean()
    mix(spot(42, eye_y - 31, 27, 22) * forward * 0.16, [0.952, 0.615, 0.557])
    # 眼眶仅留天然暖调，折线和睫缘另附于实际眼裂。
    mix(spot(34, eye_y - 10, 22, 5) * forward * 0.09, [0.763, 0.492, 0.455])
    mix(spot(35, eye_y + 1.1, 24, 4.1) * forward * 0.15, [0.697, 0.45, 0.385])
    mix(spot(19.8, eye_y - 6.0, 3.45, 2.85) * forward * 0.48, [0.732, 0.314, 0.259])
    mix(spot(0, a[1], 19, 17) * forward * 0.26, [0.917, 0.58, 0.529])
    mix(spot(12, a[1] - 11, 10, 4) * forward * 0.39, [0.675, 0.357, 0.31])
    mix(spot(10, a[1] - 11.1, 4.8, 2.5) * forward * 0.65, [0.354, 0.127, 0.1])
    mix(spot(0, lm[57, 1] - 12, 42, 19) * forward * 0.17, [0.625, 0.574, 0.556])

    # 顶点组索引由实接头映射，不在身体和头部之间复用索引号。
    def ids(group):
        a = m[groups[group]]
        return a[a >= 0]

    u = ids("ears")
    c[u] = c[u] * 0.69 + np.array([0.909, 0.56, 0.483]) * 0.31
    for group, rgb in [
        ("mouth_sock", [0.204, 0.059, 0.061]),
        ("tongue", [0.63, 0.265, 0.268]),
        ("gums", [0.586, 0.238, 0.23]),
        ("teeth", [0.929, 0.9, 0.847]),
        ("eye_sockets", [0.685, 0.352, 0.317]),
    ]:
        c[ids(group)] = rgb
    for name, tint in [("upper_lip", [0.726, 0.403, 0.36]), ("lower_lip", [0.866, 0.506, 0.45])]:
        u = ids(name)
        # 口角、唇内侧稍暗，唇峰偏亮。
        edge = ease((abs(x[u]) - 13.0) / 13)
        light = ease((z[u] - lm[48, 2]) / 13.0)
        # 唇红边缘渐淡，唇缝保留一条自然的暗色带。
        tint2 = np.array(tint) * (1 - 0.10 * edge[:, None]) + (light - 0.55)[:, None] * [
            0.075,
            0.068,
            0.061,
        ]
        seam = np.interp(x[u], *fold)
        dy = y[u] - seam
        fade = ease((abs(dy) - 3.0) / 6.2)
        c[u] = tint2 + (0.11 + 0.55 * fade + 0.16 * edge)[:, None] * (c[u] - tint2)
        c[u] += np.exp(-((dy / 0.83) ** 2))[:, None] * [-0.445, -0.341, -0.302]
        c[u] += (np.exp(-(((dy + 4.65) / 1.2) ** 2)) * (1 - edge))[:, None] * [0.071, 0.062, 0.058]
        if name == "lower_lip":
            warmth = 0.08 * (1.0 - 0.6 * edge) * ease((-dy - 0.21) / 1.96)
            c[u] += warmth[:, None] * (np.array([0.939, 0.281, 0.277]) - c[u])
    side = np.zeros(len(p), np.uint8)
    for g in ("teeth", "gums", "tongue", "mouth_sock"):
        side[ids(g)] = 2
    for g in ("left_eye", "right_eye"):
        u = ids(g)
        ctr = h[groups[g] & groups["pupils"]].mean(0)
        c[u] = iris_color(p[u], ctr, eyelids[1 if g == "left_eye" else -1], False)
        side[u] = 1
    return np.float32(sat(c)), side[f].max(1)


def iris_color(p, ctr, lids, detail=True):
    x, y, z = (p - ctr).T
    r = np.hypot(x, y)
    angle = np.arctan2(y, x)
    outer = ease((r - 7) / 4)
    c = np.array([0.827, 0.81, 0.798]) + outer[:, None] * [-0.081, -0.158, -0.133]
    # 眼白和虹膜共用上睑的实际投影。明暗取决于距睑缘的距离。
    x0 = abs(p[:, 0])
    upper = np.interp(x0, lids[0][0], lids[0][1]) - p[:, 1]
    lower = p[:, 1] - np.interp(x0, lids[1][0], lids[1][1])
    shadow = np.exp(-np.maximum(upper, 0.0) / 2.1)
    c -= shadow[:, None] * [0.339, 0.365, 0.353]
    c -= np.exp(-np.maximum(lower, 0.0) / 1.23)[:, None] * [0.109, 0.145, 0.144]
    # 淡暖眼白、深褐虹膜和瞳孔。沿半径排列的虹膜纹理不随视角游动。
    brown = np.array([0.247, 0.143, 0.111]) + (-y / 6.0)[:, None] * [0.13, 0.082, 0.054]
    if detail:
        rays = (
            np.sin(47 * angle + 0.9 * r)
            + 0.57 * np.cos(21 * angle - 0.95 * r)
            + 0.47 * np.sin(68 * angle + 0.4 * r)
        )
        brown += rays[:, None] * [0.043, 0.026, 0.019]
        brown += np.exp(-(((r - 3.17 - 0.09 * rays) / 0.34) ** 2))[:, None] * [0.058, 0.025, 0.016]
    dark = [0.129, 0.084, 0.07]
    rim = ease((r - 4.65) / 1.29)
    brown += (dark - brown) * rim[:, None]
    brown += ([0.037, 0.025, 0.029] - brown) * ease((3.08 - r) / 0.92)[:, None]
    brown *= 1.0 - shadow[:, None] * 0.46
    c += ((1 - ease((r - 5.76) / 0.53)) * ease((z + 4.0) / 2.0))[:, None] * (brown - c)
    if detail:
        # 窗面高光与右下方的小反光，留出渲染器叠加光源的余量。
        ref = np.exp(-(((x + 1.65) / 1.59) ** 2) - ((y - 2.13) / 0.87) ** 2)
        light = 1 - ease((np.hypot((x + 1.63) * 0.81, y - 2.04) - 0.455) / 0.4)
        small = np.exp(-(((x - 2.75) / 0.38) ** 2) - ((y + 2.74) / 0.32) ** 2)
        c += sat(0.71 * light + 0.39 * ref + 0.59 * small)[:, None] * ([1.0, 0.989, 0.966] - c)
    return sat(c)


def iris(v, f, eyelids):
    # 细分原角膜正面的三角面，用与母面相同的重心坐标取样，只在 Z 方向留 0.035 mm。
    count = 7
    pattern = [(a, b) for a in range(count + 1) for b in range(count + 1 - a)]
    lookup = {p: i for i, p in enumerate(pattern)}
    triangles = []
    for i, j in pattern:
        if i + j < count:
            triangles.append([lookup[i, j], lookup[i + 1, j], lookup[i, j + 1]])
        if i + j < count - 1:
            triangles.append([lookup[i + 1, j], lookup[i + 1, j + 1], lookup[i, j + 1]])
    ab = np.array(pattern, dtype=float) / count
    bary = np.c_[1 - ab.sum(1), ab]
    pieces = []
    for name in ["left_eye", "right_eye"]:
        eye = groups[name]
        center = v[eye & groups["pupils"]].mean(0)
        skin = eye & groups["eye_exteriors"]
        tri = v[f[skin[f].all(1)]]
        sel = (np.linalg.norm(tri[:, :, :2] - center[:2], axis=2).min(1) < 6.29) & (
            tri[:, :, 2].mean(1) > center[2] - 2
        )
        p = (bary @ tri[sel]).reshape(-1, 3)
        faces = (
            np.array(triangles)[None] + len(pattern) * np.arange(sel.sum())[:, None, None]
        ).reshape(-1, 3)
        _, idx, inv = np.unique(np.round(p, 5), axis=0, return_index=True, return_inverse=True)
        p = p[idx]
        faces = inv.reshape(-1)[faces]
        c = iris_color(p, center, eyelids[1 if name == "left_eye" else -1])
        pieces.append((p + [0, 0, 0.035], faces, c))
    return join(pieces)


def join(items):
    v, f, c = zip(*items)
    offset = np.cumsum([0] + [len(q) for q in v])
    return np.vstack(v), np.vstack([a + off for a, off in zip(f, offset)]), np.vstack(c)


def veil(h, face, x, y, rgb, bias=0.08):
    """把带状细节贴回该头型的可见表面，行沿弧线、列跨弧线。"""
    x, y = np.broadcast_arrays(x, y)
    n, k = x.shape
    xy = np.stack((x, y), axis=2).reshape(-1, 2)
    z = front(h, face, xy)
    if not np.isfinite(z).all():
        raise ValueError("眼眉投射超出表面")
    p = np.c_[xy, z + np.broadcast_to(bias, x.shape).ravel()]
    tri = np.array([[0, 1, k], [1, k + 1, k]])[None, :, :]
    base = np.arange(n * k).reshape(n, k)[:-1, :-1]
    f = (tri + base.reshape(-1, 1, 1)).reshape(-1, 3)
    return p, f, np.broadcast_to(rgb, (n, k, 3)).reshape(-1, 3)


def brows(h, f, lm):
    p = fibers.copy()
    s = np.sign(p[:, 0])
    p[:, 1] += np.where(s > 0, lm[24, 1] - 1751.55, lm[19, 1] - 1750.65)
    p[:, 0] *= 0.98
    p[:, 1] -= 0.68 * np.exp(-(((abs(p[:, 0]) - 44) / 9.0) ** 2))
    p[:, 1] -= 1.1 * ease((abs(p[:, 0]) - 47.0) / 13.0)
    strand = p.reshape(-1, 7, 2, 3)
    center = strand.mean(2, keepdims=True)
    t = np.linspace(0, 1, 7)[None, :, None, None]
    strand[:] = center + (strand - center) * (1.94 - 1.42 * t)
    rng = np.random.default_rng(78)
    depth = rng.uniform(0.12, 0.26, (len(strand), 1, 1)) + 0.45 * np.sin(t[:, :, :, 0] * np.pi)
    z = front(h, f[groups["skin_exterior"][f].all(1)], p[:, :2])
    assert np.isfinite(z).all()
    p[:, 2] = z + np.broadcast_to(depth, strand.shape[:3]).ravel()
    shade = rng.uniform(-0.045, 0.065, (len(strand), 1, 1, 1)) + t * 0.054
    c = np.array([0.177, 0.127, 0.108]) + shade * [1, 0.8, 0.6]
    c += ease((20.0 - abs(center[:, :, :, 0])) / 7.0)[:, :, :, None] * [0.107, 0.088, 0.073]
    layers = [(p, brow_f, np.broadcast_to(c, strand.shape).reshape(-1, 3))]
    # 依实际眉丝的密度和走向补眉根底绒，远景下细丝不至于离散成点。
    face = f[groups["skin_exterior"][f].all(1)]
    for sign in (-1, 1):
        xx = np.linspace(11.2, 58.4, 104)
        cloud = p[p[:, 0] * sign > 0, :2]
        mid = gaussian_filter1d(
            [np.median(cloud[abs(abs(cloud[:, 0]) - x) < 1.45, 1]) for x in xx], 3.5
        )
        u = (xx - xx.min()) / np.ptp(xx)
        width = 2.32 * (0.44 + 0.56 * ease(u / 0.125)) * (1 - 0.94 * ease((u - 0.61) / 0.41))
        across = np.array([-1.0, -0.68, -0.37, 0.0, 0.4, 0.7, 1.0])
        y = mid[:, None] + width[:, None] * across
        weight = (0.32 + 0.68 * ease(u / 0.22))[:, None] * (1 - 0.83 * abs(across)[None, :] ** 2.8)
        color = np.array([0.836, 0.652, 0.551]) + weight[:, :, None] * [-0.588, -0.485, -0.421]
        layers.append(veil(h, face, sign * xx[:, None], y, color, 0.066))
    return join(layers)


def lid_layers(h, face, sign, rims):
    """眼睑褶皱、内外眦和下睑泪膜。只构造附着细节，不移动眼部原点。"""
    parts = []
    x, upper, _ = rims[0]
    lower = rims[1][1]
    upper, lower = gaussian_filter1d(upper, 2.65), gaussian_filter1d(lower, 2.65)
    u = np.linspace(0.0, 1.0, len(x))
    arch = np.sin(np.pi * u)
    # 上睑褶线沿实际睫缘向上移动，眉端延伸和鼻侧渐隐。
    y = upper + 1.11 + 1.71 * arch**0.63 + 0.31 * u
    y = gaussian_filter1d(y, 3.2)
    span = 0.12 + 0.58 * arch**0.77
    a = np.array([-1.0, -0.70, -0.28, 0.0, 0.32, 0.62, 1.0])
    strength = (0.17 + 0.83 * arch**0.42)[:, None] * np.array([0.04, 0.33, 0.78, 1.0, 0.76, 0.30, 0.05])
    color = np.array([0.756, 0.557, 0.466]) + strength[:, :, None] * [-0.438, -0.374, -0.331]
    parts.append(veil(h, face, sign * x[:, None], y[:, None] + a * span[:, None], color, 0.097))

    # 外眼角收尖，保持睫线延伸连续。
    t = np.linspace(0, 1, 18)
    dx = x[-1] - 0.84 + 2.72 * t
    y0 = np.interp(dx[0], x, upper)
    corner = y0 - 0.98 * ease(t / 0.52) + 0.26 * t
    dy = 0.53 * (1 - 0.94 * t) + 0.056
    shade = np.array([0.139, 0.074, 0.059]) + t[:, None, None] ** 1.25 * [0.448, 0.319, 0.283]
    parts.append(
        veil(
            h, face, sign * dx[:, None], corner[:, None] + dy[:, None] * [-1.0, 0.0, 1.0], shade, 0.169
        )
    )

    # 泪阜外缘浅褐，中部粉润。窄高光贴在泪湖下沿，随眦角向外渐隐。
    u = np.linspace(0.004, 0.997, 39)[:, None]
    a = np.array([-1.0, -0.84, -0.6, -0.26, 0.03, 0.42, 0.77, 1.0])
    x0 = x[0] - 3.16
    y0 = (upper[0] + lower[0]) * 0.5
    mid = y0 - 1.19 + 1.13 * u**1.48
    width = (0.12 + 0.91 * ease(u / 0.84)) * (1 - 0.89 * ease((u - 0.81) / 0.23))
    light = np.exp(-(((u - 0.59) / 0.105) ** 2) - ((a + 0.31) / 0.16) ** 2)
    edge = (1.0 - np.abs(a) ** 2.3) * np.sin(np.pi * u) ** 0.35
    tint = (
        np.array([0.589, 0.301, 0.235])
        + edge[:, :, None] * [0.226, 0.15, 0.13]
        + light[:, :, None] * [0.14, 0.294, 0.292]
    )
    parts.append(veil(h, face, sign * (x0 + 4.02 * u), mid + width * a, tint, 0.19 + edge * 0.14))
    # 下眼睑最内侧一条连续水线，色泽随位置变化。
    u = np.linspace(0, 1, len(x))[:, None]
    lo = lower[:, None] - 0.09
    band = 0.09 + 0.22 * np.sin(np.pi * u) ** 0.46
    a = np.array([-1.0, -0.59, -0.14, 0.38, 1.0])
    light = np.exp(-(((u - 0.307) / 0.088) ** 2)) + 0.74 * np.exp(-(((u - 0.57) / 0.069) ** 2))
    shade = np.array(
        [
            [0.635, 0.339, 0.268],
            [0.651, 0.328, 0.271],
            [0.846, 0.60, 0.493],
            [0.812, 0.619, 0.55],
            [0.69, 0.492, 0.446],
        ]
    )
    tint = shade[None] + (light * np.exp(-(((a - 0.19) / 0.48) ** 2)))[:, :, None] * [
        0.128,
        0.263,
        0.295,
    ]
    parts.append(veil(h, face, sign * x[:, None], lo + band * a, tint, 0.105))
    return parts


def lashes(h, f, eyelids):
    all_lashes = []
    rng = np.random.default_rng(845)
    face = f[(groups["skin"] | groups["eye_exteriors"])[f].all(1)]
    for sign in (-1, 1):
        rims = eyelids[sign]
        all_lashes.extend(lid_layers(h, face, sign, rims))
        for n, (x, y, z) in enumerate(rims):
            upper = n == 0
            direction = 1 if upper else -1
            function = PchipInterpolator(
                x, np.c_[gaussian_filter1d(y, 1.75), gaussian_filter1d(z, 1.75)]
            )

            def pose(t, x=x, sign=sign, function=function):
                pos = x[0] + t * (x[-1] - x[0])
                return np.c_[sign * pos, function(pos)]

            t = np.linspace(0.006, 0.997, 82)
            start = pose(t)
            taper = np.sin(np.pi * t) ** 0.27
            d = (0.78 + 1.01 * t if upper else 0.51 + 0.16 * t) * taper
            base = np.array([0.121, 0.069, 0.053] if upper else [0.536, 0.273, 0.217])
            a = np.linspace(-0.32, 0.89, 9) if upper else np.linspace(0.46, 1.23, 5)
            tone = base + ease((a - a[0]) / np.ptp(a))[None, :, None] * np.array(
                [0.185, 0.106, 0.091] if upper else [0.133, 0.135, 0.12]
            )
            c = tone + ease((0.24 - t) / 0.23)[:, None, None] * [0.191, 0.079, 0.051]
            yp = start[:, 1, None] + direction * d[:, None] * a
            all_lashes.append(veil(h, face, start[:, 0, None], yp, c, 0.13))
            # 单束由短的弯曲渐细发丝构成，外眼角向外散开。
            ct = 77 if upper else 31
            u = np.linspace(0.13 if upper else 0.33, 0.986, ct) + rng.uniform(-0.006, 0.006, ct)
            root = pose(u)
            root[:, 2] += 0.16
            along = np.linspace(0, 1, 6)[None, :, None]
            curl = np.sin(np.pi * u * 0.85) ** 0.55
            bend = (curl * rng.uniform(0.76, 1.22, ct))[:, None, None]
            dx = (0.05 + 2.2 * u + rng.normal(0, 0.26, ct)) * sign
            end = np.c_[dx, np.full(ct, 0.72 * direction), 2.4 + 1.9 * u][:, None, :]
            length = 1.18 if upper else 0.44
            arc = root[:, None, :] + length * bend * (
                along * end + along**2 * [0, 1.48 * direction, -0.36]
            )
            w = (0.074 if upper else 0.039) * (1 - 0.92 * along)
            v = np.stack((arc - w * [1, 0, 0], arc + w * [1, 0, 0]), axis=2).reshape(-1, 3)
            v[:, 2] = np.maximum(v[:, 2], front(h, face, v[:, :2]) + 0.107)
            ff = np.array([[0, 1, 2], [1, 3, 2]]) + 2 * np.arange(5)[:, None, None]
            ff = (ff.reshape(-1, 3)[None] + 12 * np.arange(ct)[:, None, None]).reshape(-1, 3)
            c = np.tile(base * 0.87, (len(v), 1))
            all_lashes.append((v, ff, c))
    return join(all_lashes)


def make(key):
    with np.load(DATA / (key + ".npz")) as q:
        h = q["head"].astype(float) * 1000
        f = q["head_f"]
        v = q["v"].astype(float) * 1000
        lm = landmarks(h)
        eyelids = {s: project_lids(h, f, s) for s in [-1, 1]}
        c, side = palette(v, h, q["f"], q["mapping"], lm, lip_fold(h, f, lm), eyelids)
        assert c.shape == v.shape and np.isfinite(c).all()
        assert side.shape == (len(q["f"]),) and set(np.unique(side)) == {0, 1, 2}
        protect = q["protected"]
        assert np.array_equal(h[protect], v[q["mapping"][protect]])
    result = {"Body_rgb": c, "Body_side": side}
    for label, (p, faces, rgb) in [
        ("Brow", brows(h, f, lm)),
        ("Lash", lashes(h, f, eyelids)),
        ("Iris", iris(h, f, eyelids)),
    ]:
        assert p.shape == rgb.shape and np.isfinite(p).all()
        assert np.isfinite(rgb).all() and faces.min() >= 0 and faces.max() < len(p)
        a, b, c = p[faces].transpose(1, 0, 2)
        normals = np.cross(b - a, c - a)
        assert np.linalg.norm(normals, axis=1).min() > 1e-8
        flip = normals[:, 2] < 0.0
        faces = faces.copy()
        faces[flip] = faces[flip, ::-1]
        result[label + "_v"] = np.float32(p * 0.001)
        result[label + "_f"] = np.int32(faces)
        result[label + "_rgb"] = np.float32(sat(rgb))
    np.savez(DATA / f"skin-{key}.npz", **result)
    print(
        key, np.bincount(side), {k: len(v) for k, v in result.items() if k.endswith("_v")}, flush=True
    )


if __name__ == "__main__":
    for key in MODELS:
        make(key)
