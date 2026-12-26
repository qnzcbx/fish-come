"""以 Head 中性网格重求 Body 脸部残差。"""

from poses import *
from scipy.optimize import lsq_linear


def transfer(g, letter="C"):
    i = np.load("data/body.npy")
    m = np.load("data/head-to-body.npy")
    v = g(identity=i)
    hv = load(f"head/{letter}.npz")["v"]
    target = v.copy()
    target[m] = hv
    src = points(target)
    dst = points(v)
    # 按两轮试配选等比尺度，以鼻根定位后协同求小幅平移，保留身体颈根。
    scale = 1.015
    shift = dst[27] - scale * src[27]

    target[m] = hv * scale + shift
    r = regions(g)
    sub = np.r_[r["face"], r["eyes"], r["teeth"]]
    w = np.zeros(len(v))
    w[m] = np.clip((v[m, 1] - 1.58) * 12, 0, 1) * 0.18
    for key, weight in [
        ("hockey_mask", 1.4),
        ("eyes", 1.1),
        ("teeth", 0.42),
        ("upper_lip", 2),
        ("lower_lip", 2),
        ("left_orbital_region", 2.1),
        ("right_orbital_region", 2.1),
        ("ears", 0.6),
        ("chin_region", 2.0),
    ]:
        w[g.vertex_group_indices(key)] = weight
    L = g.vertex_identity_basis[sub][:, m, :].transpose(1, 2, 0)
    mask = w[m, None, None]
    X = np.concatenate((L, np.broadcast_to(-np.eye(3) * 0.001, (len(m), 3, 3))), 2)
    Y = target[m] - v[m]
    A = (X * mask).reshape(-1, len(sub) + 3) * 1000
    B = (Y * mask[:, :, 0]).flatten() * 1000
    prior = np.diag(np.r_[np.ones(len(sub)) * 14, [12, 12, 12]])
    H = A.T @ A + prior @ prior
    K = A.T @ B
    mat = np.linalg.cholesky(H).T
    q = lsq_linear(
        mat,
        np.linalg.solve(mat.T, K),
        bounds=(-np.r_[np.ones(len(sub)) * 3, 10, 10, 10], np.r_[np.ones(len(sub)) * 3, 10, 10, 10]),
        method="bvls",
    ).x
    i[sub] = q[:-3]
    target[m] += q[-3:] * 0.001
    before = g(identity=i)
    # 以小幅脊柱调整补偿顶点改变带来的身高误差，禁止整体缩放。
    sp = g.identity_names.index("skel_spine_2")
    for it in range(3):
        u = g(identity=i)
        a, b = u[:, 1].argmax(), u[:, 1].argmin()
        i[sp] += (1.85 - u[a, 1] + u[b, 1]) / (
            g.vertex_identity_basis[sp, a, 1] - g.vertex_identity_basis[sp, b, 1]
        )
    after = g(identity=i)
    dy = np.median(
        after[g.vertex_group_indices("hockey_mask"), 1]
        - before[g.vertex_group_indices("hockey_mask"), 1]
    )
    target[m, 1] += dy

    def rms(a):
        return np.sqrt(np.mean(np.sum(a**2, axis=1))) * 1000

    out = dict(
        source=letter,
        scale=scale,
        shift_m=shift + q[-3:] * 0.001 + [0, dy, 0],
        z_range=[q[:-3].min(), q[:-3].max()],
        updated_spine=i[sp],
        target_points=points(target),
        native_points=points(after),
    )
    for name in [
        "hockey_mask",
        "eyes",
        "chin_region",
        "nose_region",
        "upper_lip",
        "left_orbital_region",
        "ears",
        "teeth",
    ]:
        sel = g.vertex_group_indices(name)
        out[name] = [rms(x[sel] - target[sel]) for x in [v, after]]
    print({k: v for k, v in out.items() if "points" not in k})
    np.savez("data/transfer.npz", target=target, identity=i)
    save("checks/transfer.json", out)
    return i


if __name__ == "__main__":
    transfer(model())
