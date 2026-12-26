"""另以 GLR 单独估相机，独立统计未参与相机标定的手标及轮廓。"""

from fit import *


def evaluate(v, key):
    view = View(key)
    q = v[view.ids]
    # 禁用手标及轮廓，固定所有表情和几何，只求弱透视相机六自由度。
    cam = least_squares(
        lambda cam: np.r_[
            ((project(q, cam) - view.t[: view.N]) * view.w[: view.N, None]).ravel(),
            (cam - view.default) * view.prior,
        ],
        view.default,
        loss="soft_l1",
        f_scale=2.5,
    ).x
    pts = {}
    m = sparse_xyz(v)
    for name, tgt in marks[key].items():
        if name == "8":
            ii = np.flatnonzero(group("chin_region"))
            jj = ii[np.argsort(V[ii, 1])[:4]]
            src = v[jj].mean(0)
        elif name.isdigit():
            src = m[int(name)]
        else:
            src = v[extra(name)].mean(0)
        pts[name] = np.linalg.norm(project(src, cam) - tgt)
    pos, d, t, n = getcontour(v, key, cam)
    dist = ((project(pos, cam) - t) * n).sum(1)
    out = dict(
        camera=cam.tolist(),
        manual_mean_px=float(np.mean(list(pts.values()))),
        contour_mae_px=float(np.mean(np.abs(dist))),
        n_contour=len(t),
        n_manual=len(pts),
        detail_px=pts,
    )
    for name, sub in [("eye", range(36, 48)), ("nose", range(27, 36)), ("lip", range(48, 68))]:
        out[name + "_mean_px"] = float(np.mean([pts[str(i)] for i in sub if str(i) in pts]))
    return out


def meshes():
    yield "default", V
    for folder in ("", "official/"):
        for letter in ("A", "B", "C"):
            src = HERE / (folder + letter + ".npz")
            if not src.exists():
                continue
            z = np.load(src)
            v = gnm(identity=z["identity"])
            assert np.allclose(z["v"], v, atol=1e-6)
            yield folder + letter, v * 1000
    tr = HERE.parent / "checks/transfer.json"
    if tr.exists():
        tran = json.loads(tr.read_text("utf8"))
        data = HERE.parent / "data"
        mapped = np.load(data / "head-to-body.npy")
        path = data / "K2.npz"
        if path.exists():
            with np.load(path) as z:
                for item in ("raw", "v"):
                    yield (
                        "K2_" + item,
                        (z[item][mapped] - tran["shift_m"]) * 1000.0 / tran["scale"],
                    )


if __name__ == "__main__":
    scores = {}
    for name, v in meshes():
        scores[name] = {}
        for key in ("41h_3", "41a_3", "41h_0", "41a_0", "41h_2", "41a_2"):
            metrics = evaluate(v, key)
            scores[name][key] = metrics
            if key.endswith("3"):
                print(
                    name,
                    key,
                    *[
                        round(metrics[k], 2)
                        for k in (
                            "manual_mean_px",
                            "contour_mae_px",
                            "eye_mean_px",
                            "nose_mean_px",
                            "lip_mean_px",
                        )
                    ],
                )
    dump("holdout.json", scores)
