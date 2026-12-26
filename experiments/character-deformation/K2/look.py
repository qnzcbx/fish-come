"""从 K0 的发卡和眉毛重新绑定到 GNM，不跨拓扑套 UV。"""

from poses import *
from studio import normal
from scipy.spatial import cKDTree
from scipy.interpolate import CubicSpline

groups = load("data/groups.npz")


def color(v, c):
    return np.broadcast_to(np.float32(c), v.shape).copy()


def rgbGNM(v):
    c = color(v, [0.858, 0.693, 0.619])
    x, y, z = v.T

    def mix(w, rgb):
        c[:] += np.clip(w, 0, 1)[:, None] * (rgb - c)

    def G(a, b, c, i, j, k):
        return np.exp(-(((abs(x) - a) / i) ** 2) - ((y - b) / j) ** 2 - ((z - c) / k) ** 2)

    mix(G(0.039, 1.719, 0.126, 0.027, 0.029, 0.038) * 0.51, [0.91, 0.60, 0.53])
    mix(G(0.033, 1.751, 0.125, 0.025, 0.009, 0.023) * 0.7, [0.58, 0.327, 0.288])
    mix(G(0.016, 1.706, 0.155, 0.024, 0.008, 0.022) * 0.45, [0.76, 0.42, 0.375])
    mix(G(0.081, 1.717, 0.033, 0.025, 0.036, 0.016) * 0.56, [0.84, 0.514, 0.47])
    mix(G(0.099, 1.365, 0.124, 0.014, 0.011, 0.034) * 0.66, [0.61, 0.324, 0.262])
    for k, co in {
        "upper_lip": [0.661, 0.354, 0.34],
        "lower_lip": [0.806, 0.483, 0.452],
        "mouth_sock": [0.31, 0.118, 0.109],
        "tongue": [0.62, 0.29, 0.24],
        "gums": [0.62, 0.31, 0.29],
        "teeth": [0.9, 0.85, 0.77],
    }.items():
        c[groups[k]] = co
    # 角膜外表用于实时显示，眼内层和原始角膜在完整网格中均保留。
    for k in ["left_eye", "right_eye"]:
        ids = groups[k]
        p = v[ids]
        q = v[np.intersect1d(groups[k], groups["pupils"])].mean(0)
        radial = np.linalg.norm(p[:, :2] - q[:2], axis=1)
        c[ids] = [0.89, 0.852, 0.823]
        c[ids[(radial < 0.0074) & (p[:, 2] > q[2] - 0.005)]] = [0.127, 0.086, 0.084]
        c[ids[(radial < 0.0054) & (p[:, 2] > q[2] - 0.005)]] = [0.295, 0.182, 0.122]
        c[ids[(radial < 0.0031) & (p[:, 2] > q[2] - 0.005)]] = [0.053, 0.038, 0.038]
        # 眼内层和外层按局部半径着色，角膜使用小片高光。
        ids = ids[p[:, 2] > q[2] - 0.0015]
        for dist, amount in [(0.002, 0.13), (0.0012, 0.65)]:
            d = np.linalg.norm(v[ids, :2] - q[:2] - [-0.002, 0.0021], axis=1)
            if len(d):
                c[ids[d.argmin()]] += ([0.95, 0.94, 0.91] - c[ids[d.argmin()]]) * amount
    return c


def lashes(v):
    lm0 = points(v)
    vert = []
    tri = []
    for sel in [[39, 38, 37, 36], [42, 43, 44, 45]]:
        a = lm0[sel]
        a[:, 2] += 0.0025
        path = CubicSpline([0, 0.33, 0.68, 1], a)
        for t in np.linspace(0, 1, 64):
            p = path(t)
            d = 0.00045 + t * 0.00065
            step = len(vert)
            vert.extend(
                [
                    p + [0, -d * 0.2, 0],
                    p + [0, d, 0.0004],
                    p + [np.sign(p[0]) * 0.0015 * t, d * 1.4, 0.0023],
                ]
            )
            if step % 192:
                tri.extend(
                    [
                        [step - 3, step - 2, step],
                        [step - 2, step + 1, step],
                        [step - 2, step - 1, step + 1],
                        [step - 1, step + 2, step + 1],
                    ]
                )
    return np.float32(vert), np.int32(tri)


def orient(a, b):
    x = a.mean(0)
    y = b.mean(0)
    u, _, vt = np.linalg.svd((a - x).T @ (b - y))
    return lambda v: np.float32((v - x) @ u @ vt + y)


def cap(v):
    q = v.copy()
    q[:, 0] *= 1.015
    q[:, 1] += 0.004 + 0.007 * np.clip((1.825 - q[:, 1]) / 0.083, 0, 1)
    q[:, 2] = q[:, 2] * 1.023 + 0.032
    return q


def brows(v):
    b = load("k0/brow.npz")
    p = b["v"].copy()
    p[:, 1] += 0.0155
    p[:, 0] *= 0.985
    ids = groups["skin_exterior"]
    q = v[ids]
    q = q[(q[:, 1] > 1.75) & (q[:, 2] > 0.075)]
    d, i = cKDTree(q[:, :2]).query(p[:, :2], k=7)
    w = 1 / (d + 0.0004) ** 2
    z = np.sum(q[i, 2] * w, axis=1) / w.sum(1)
    p[:, 2] = z + 0.0016
    b["v"] = p
    b["rgb"][:] = [0.18, 0.135, 0.125]
    return b


from details import hems, trim


def package(tag, subset=None):
    if tag not in ("K0", "K2"):
        raise ValueError(f"只支持 K0 和 K2，收到 {tag}")
    is0 = tag == "K0"
    base = load("k0/base.npz" if is0 else f"data/{tag}.npz")
    v = base["v"]
    f = base["f"]
    c = np.clip(base["rgb"] * [0.49, 0.48, 0.48] + [0.49, 0.422, 0.382], 0, 1) if is0 else rgbGNM(v)
    if is0:
        c0 = base["rgb"]
        c = np.clip(c0 * 0.82 + [0.235, 0.217, 0.205], 0, 1)
        red = (v[:, 1] > 1.63) & (v[:, 1] < 1.69) & (v[:, 2] > 0.09) & (abs(v[:, 0]) < 0.035)
        c[:] -= np.array([0.06, 0.068, 0.058]) * np.exp(
            -(((v[:, 1:2] - 1.654) / 0.019) ** 2)
            - (v[:, 0:1] / 0.036) ** 2
            - ((v[:, 2:3] - 0.11) / 0.018) ** 2
        )
    skin = groups["skin"] if not is0 else np.arange(len(v))
    cut, st, sc = hems(v, f[np.isin(f, skin).all(1)])
    strands = trim(load("k0/hair_strands.npz"))
    hair = load("k0/hair.npz")
    hair["rgb"] = color(hair["v"], [0.14, 0.13, 0.134])
    strands["rgb"][:] = strands["rgb"] * [1.12, 1.36, 1.6]
    if not is0:
        brow = brows(v)
        hair["v"] = cap(hair["v"])
        strands["v"] = cap(strands["v"])
    else:
        brow = load("k0/brow.npz")
        lash = load("k0/lash.npz")
        eye = load("k0/eye.npz")
        teeth = load("k0/teeth.npz")
    for name in subset or poses:
        key = tag + ("-" + name if name != "base" else "")
        p = base if name == "base" else load(("k0/" + name if is0 else "data/" + key) + ".npz")
        a = p["v"]
        scene = dict(Body=dict(v=a, f=f, rgb=c))
        if is0:
            move = orient(base["hair"][::120], p["hair"][::120])
            for k, q in [
                ("Brow", brow),
                ("Lash", lash),
                ("Hair", hair),
                ("Eye", eye),
                ("Teeth", teeth),
            ]:
                scene[k] = dict(q, v=p[k.lower()])
            scene["Eye"]["rgb"] = np.clip(eye["rgb"] * 1.07 + 0.027, 0, 1)
        else:
            j = list(base["names"]).index("head")

            def move(x):
                return np.float32((x - base["joints"][j]) @ p["mat"][j, :3, :3].T + p["joints"][j])

            for k, q in [("Hair", hair), ("Brow", brow)]:
                scene[k] = dict(q, v=move(q["v"]))
            lv, lf = lashes((a - p["joints"][j]) @ p["mat"][j, :3, :3] + base["joints"][j])
            scene["Lash"] = dict(v=move(lv), f=lf, rgb=color(lv, [0.18, 0.102, 0.093]))
        scene["Strands"] = dict(strands, v=move(strands["v"]))
        n = normal(a, f)
        if is0:
            sm = np.zeros_like(n)
            np.add.at(sm, base["native"], n)
            n = unit(sm[base["native"]])
        sv = cut(a + n * 0.0046)
        scene["Shorts"] = dict(v=sv, f=st, rgb=sc)
        yield key, scene, p, base


if __name__ == "__main__":
    from studio import Studio, Image

    st = Studio()
    for tag in ("K0", "K2"):
        key, scene, *_ = next(package(tag, ["rest"]))
        pic = []
        for mode in ("skin", "hair"):
            st.bind(scene, mode)
            pic.extend([np.asarray(st.frame(yaw=a, size=(400, 490), ss=1.5)) for a in [0, 60]])
        Image.fromarray(np.hstack(pic)).save(f"checks/{tag}-test.jpg", quality=94)
        st.frame(center=(0, 0.94, 0), height=2.05, size=(500, 950)).save(
            f"checks/{tag}-body.jpg", quality=94
        )
