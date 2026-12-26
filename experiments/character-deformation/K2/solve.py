"""分级求骨长与体表。各骨段局部剖面上的支持函数在不同拓扑之间建立轮廓约束。"""

from lab import *
from scipy.optimize import lsq_linear


def unit(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


def edges(f):
    return np.unique(np.sort(np.vstack([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]), 1), axis=0)


def section(v, e, o, n, r):
    d = (v - o) @ n
    u, w = e[(d[e[:, 0]] >= 0) != (d[e[:, 1]] >= 0)].T
    t = d[u] / (d[u] - d[w])
    p = v[u] + (v[w] - v[u]) * t[:, None] - o
    k = np.linalg.norm(p, axis=1) < r
    return p[k], u[k], w[k], t[k]


def basis(n):
    x = unit(np.cross(n, [0.0, 0.0, 1.0]))
    z = unit(np.cross(x, n))
    return np.array([x, z]).T


def landmarks(g):
    ids = regions(g)
    s = ids["skel"]
    b = ids["body"]
    hand = ids["hand"]
    a = load("k0/base.npz")
    j0 = dict(zip(a["names"], a["joints"]))
    v0 = a["v"]
    J = g.joint_identity_basis
    V = g.vertex_identity_basis
    nt = g.joint_names
    nt0 = {n: i for i, n in enumerate(nt)}
    scale = np.ones(g.identity_dim)
    sd = np.linalg.norm(g.skeletal_pca_mapping, axis=0)
    scale[s] = sd
    prior = np.diag(1 / scale)
    corr = np.linalg.pinv(g.skeletal_pca_mapping.T, rcond=0.045)
    prior[s[:, None], s] = np.eye(len(s)) / sd * 0.62
    prior = np.vstack([prior, np.eye(g.identity_dim)[s]])
    prior[-len(s) :] = corr @ np.eye(g.identity_dim)[s] * 0.5
    i = np.zeros(g.identity_dim, "f")
    e0 = edges(a["f"])
    e = edges(g.triangles_group("skin"))
    hist = []
    t = time.perf_counter()
    for it in range(11):
        v = g.vertex_positions_bind_pose(i, np.zeros(g.expression_dim, "f"))
        j = g.joint_positions_bind_pose(i)
        A = []
        B = []
        diag = {}

        def row(val, der, target, mm, label=None):
            A.append(der * 1000 / mm)
            B.append((target - val + der @ i) * 1000 / mm)
            if label:
                diag[label] = [round(float(val) * 1000, 2), round(float(target) * 1000, 2)]

        top, bot = v[:, 1].argmax(), v[:, 1].argmin()
        row(v[top, 1] - v[bot, 1], V[:, top, 1] - V[:, bot, 1], 1.85, 0.12, "height")
        for s0, side in [("l", "left_"), ("r", "right_")]:

            def idx(name):
                return nt0[side + name]

            def pos(n):
                return j0[n + "_" + s0]

            for p, q, x, y, weight in [
                ("leg", "knee", "thigh", "calf", 6),
                ("knee", "foot", "calf", "foot", 5),
                ("arm", "elbow", "upperarm", "lowerarm", 4),
                ("elbow", "hand", "lowerarm", "hand", 4),
                ("hand", "hand_middle_1", "hand", "middle_01", 4),
                ("foot", "toe_base", "foot", "ball", 6),
            ]:
                u, w = idx(p), idx(q)
                d = j[w] - j[u]
                row(
                    np.linalg.norm(d),
                    (J[:, w] - J[:, u]) @ unit(d),
                    np.linalg.norm(pos(y) - pos(x)),
                    weight,
                    side + q,
                )
            for p, x, d, mm in [
                ("arm", "upperarm", 0, 4),
                ("arm", "upperarm", 1, 6),
                ("leg", "thigh", 0, 6),
                ("leg", "thigh", 1, 7),
                ("knee", "calf", 1, 6),
            ]:
                u = idx(p)
                row(j[u, d], J[:, u, d], pos(x)[d], mm, side + p + str(d))
            for pn in ["leg", "knee", "foot", "arm", "elbow", "hand", "toe_base", "hand_middle_1"]:
                l, r = nt0["left_" + pn], nt0["right_" + pn]
                row(j[l, 1] - j[r, 1], J[:, l, 1] - J[:, r, 1], 0, 1.8)
            # 运动型原件的上臂宽度和掌缘由同一局部坐标量取
        if it >= 2:
            lset = []
            for y, r in [
                (0.93, 0.2),
                (0.98, 0.2),
                (1.03, 0.195),
                (1.08, 0.184),
                (1.14, 0.175),
                (1.19, 0.169),
                (1.23, 0.175),
                (1.29, 0.19),
                (1.35, 0.194),
                (1.39, 0.207),
                (1.588, 0.099),
            ]:
                lset.append(
                    (
                        str(y),
                        np.array([0, y, 0]),
                        np.array([0.0, 1.0, 0.0]),
                        np.array([0, y, 0]),
                        np.array([0.0, 1.0, 0.0]),
                        r,
                        np.zeros((len(i), 3)),
                    )
                )
            for tag, side in [("l", "left_"), ("r", "right_")]:
                for p, q, x, y, ts, r in [
                    ("arm", "elbow", "upperarm", "lowerarm", [0.36, 0.52, 0.70, 0.84], 0.087),
                    ("elbow", "hand", "lowerarm", "hand", [0.22, 0.38, 0.6, 0.9], 0.071),
                    ("leg", "knee", "thigh", "calf", [0.34, 0.49, 0.63, 0.84], 0.108),
                    ("knee", "foot", "calf", "foot", [0.22, 0.36, 0.48, 0.8, 0.89], 0.084),
                    ("hand", "hand_middle_1", "hand", "middle_01", [0.61], 0.067),
                ]:
                    u, w = nt0[side + p], nt0[side + q]
                    aa, bb = j0[x + "_" + tag], j0[y + "_" + tag]
                    for f in ts:
                        lset.append(
                            (
                                side + p + str(f),
                                j[u] * (1 - f) + j[w] * f,
                                unit(j[w] - j[u]),
                                aa * (1 - f) + bb * f,
                                unit(bb - aa),
                                r,
                                J[:, u] * (1 - f) + J[:, w] * f,
                            )
                        )
            for name, o, n, o0, n0, r, dj in lset:
                p, u, w, t0 = section(v, e, o, n, r)
                p0, *_ = section(v0, e0, o0, n0, r)
                if min(len(p), len(p0)) < 5:
                    continue
                theta = np.arange(12 if it >= 5 else 4) * 2 * np.pi / (12 if it >= 5 else 4)
                ax = np.stack([np.cos(theta), np.sin(theta)])
                dv, dt = basis(n) @ ax, basis(n0) @ ax
                k = (p @ dv).argmax(0)
                tar = (p0 @ dt).max(0)
                cur = (p @ dv).max(0)
                # 以截面宽度消去两个母版矢状面原点的差异
                if name[0].isdigit():
                    tar += (cur - np.roll(cur, len(cur) // 2) - tar + np.roll(tar, len(cur) // 2)) * 0.5
                if name == "1.588":
                    tar = 0.55 * tar + 0.45 * 0.059
                diag[name] = [round(float(cur.mean()) * 6283, 1), round(float(tar.mean()) * 6283, 1)]
                for a1, edge_id in enumerate(k):
                    d = V[:, u[edge_id]] * (1 - t0[edge_id]) + V[:, w[edge_id]] * t0[edge_id] - dj
                    row(
                        cur[a1],
                        d @ dv[:, a1],
                        tar[a1],
                        (10 if name[0].isdigit() else 8) * max(1, abs(cur[a1] - tar[a1]) / 0.014),
                    )
            # 对大体块增加设计稿的肩宽、胸腰差和腿部外轮廓先验
            for height, r, width, sigma in [
                (1.491, 0.30, 0.49, 9),
                (1.35, 0.195, 0.358, 10),
                (1.163, 0.18, 0.272, 9),
                (0.96, 0.20, 0.342, 10),
                (1.589, 0.10, 0.117, 8),
                (1.78, 0.11, 0.154, 7),
            ]:
                p, u, w, t0 = section(v, e, np.array([0, height, 0]), np.array([0.0, 1.0, 0.0]), r)
                if not len(p):
                    continue

                def dx(k):
                    return V[:, u[k], 0] * (1 - t0[k]) + V[:, w[k], 0] * t0[k]

                a1, a2 = p[:, 0].argmax(), p[:, 0].argmin()
                row(p[a1, 0] - p[a2, 0], dx(a1) - dx(a2), width, sigma, "width" + str(height))
        subset = s if it < 2 else np.r_[s, b, hand]
        a1 = np.vstack([A, prior * 0.98])[:, subset] * scale[subset]
        b1 = np.r_[B, np.zeros(len(prior))]
        z = lsq_linear(a1, b1, bounds=(-3.0, 3.0), method="bvls").x
        mix = 0.65 if it >= 2 and it < 10 else 1
        i[subset] = (1 - mix) * i[subset] + mix * z * scale[subset]
        hist.append(diag)
        print(
            it,
            {
                k: v
                for k, v in diag.items()
                if k
                in [
                    "height",
                    "left_knee",
                    "left_elbow",
                    "left_hand",
                    "1.14",
                    "1.35",
                    "0.98",
                    "width1.491",
                    "width1.78",
                ]
            },
        )
    save(
        "checks/solve.json",
        dict(
            history=hist,
            elapsed_s=time.perf_counter() - t,
            peak_MiB=mem(),
            z=dict(zip(g.identity_names, i / scale)),
        ),
    )
    np.save("data/body.npy", i)
    return i


if __name__ == "__main__":
    landmarks(model())
