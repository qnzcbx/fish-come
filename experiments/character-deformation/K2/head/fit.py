"""共享 3D 身份 + 独立弱透视相机/表情。身高来自全身拟合，图片不能确定绝对尺度。"""

from prepare import *
import os, sys, time

os.environ.update(OPENBLAS_NUM_THREADS="1", OMP_NUM_THREADS="1")
cache = ROOT / ".cache/gnm"
sys.path.insert(0, str(cache / "src"))
import numpy as np, psutil
from PIL import ImageDraw
from scipy.spatial.transform import Rotation
from scipy.optimize import least_squares
from gnm.shape import gnm_numpy

start = time.perf_counter()
gnm = gnm_numpy.GNM.from_custom_file(str(cache / "gnm_head.npz"))
V = gnm() * 1000.0


def group(name):
    return gnm.vertex_group(name) > 0.5


def read(name):
    return json.loads((HERE / (name + ".json")).read_text("utf8"))


glr = read("glr")
ref = read("crops")
marks = read("marks")
cont = read("outlines")
# 表情每个视图只开放各区域前六个主成分，先验较强，保持中性。
idrow = np.array([i for i, n in enumerate(gnm.identity_names) if n.startswith(("head_", "eyes_"))])
erow = np.array(
    [
        i
        for i, n in enumerate(gnm.expression_names)
        if n.startswith(("left_eye_region_", "right_eye_region_", "lower_face_region_"))
        and int(n.split("_")[-1]) < 6
    ]
)
D = np.concatenate([gnm.vertex_identity_basis[idrow], gnm.expression_basis[erow]]) * 1000.0
I = len(idrow)
E = len(erow)
P = E + 6
origin = np.array([0.0, 300.0, 65.0])
# 轮廓只用真实皮肤三角边；剔除耳、颈和口腔。
ok = group("skin_exterior") & ~group("ears") & ((V[:, 1] > 231) | group("hockey_mask"))
tri = gnm.triangles[np.all(ok[gnm.triangles], axis=1)]
edges = np.unique(np.sort(np.vstack((tri[:, [0, 1]], tri[:, [1, 2]], tri[:, [0, 2]])), axis=1), axis=0)
sparse = np.loadtxt(cache / "src/gnm/shape/data/landmarks/head_sparse_68.txt")


def sparse_xyz(v):
    return (v[..., sparse[:, ::2].astype(int), :] * sparse[:, 1::2, None]).sum(-2)


def extra(name):
    region = {
        "top": V[:, 1] > 400,
        "occiput": (V[:, 1] > 270) & (V[:, 2] < -50),
        "chin": group("chin_region"),
        "earR": group("ears") & (V[:, 0] < 0),
        "earL": group("ears") & (V[:, 0] > 0),
    }[name]
    ii = np.flatnonzero(region)
    if name.startswith("ear"):
        return ii
    s = {"top": V[:, 1], "occiput": -V[:, 2], "chin": V[:, 2]}[name]
    return ii[np.argsort(s[ii])[-4:]]


M = sparse_xyz(V)
MD = sparse_xyz(D)


def projection(cam):
    return (
        Rotation.from_euler("yxz", cam[:3], degrees=True).as_matrix()[:2]
        * np.array([1, -1])[:, None]
        * cam[3]
    )


def project(q, cam):
    return (q - origin) @ projection(cam).T + cam[4:6]


def getcontour(v, key, cam):
    uv = project(v, cam)
    a, b = uv[edges[:, 0]], uv[edges[:, 1]]
    u = []
    du = []
    target = []
    normal = []
    for side, line in enumerate(cont[key]):
        for j, (x, y) in enumerate(line):
            ii = np.flatnonzero((a[:, 1] < y) != (b[:, 1] < y))
            if not len(ii):
                continue
            frac = (y - a[ii, 1]) / (b[ii, 1] - a[ii, 1])
            xs = a[ii, 0] + frac * (b[ii, 0] - a[ii, 0])
            m = np.argmax(xs) if side else np.argmin(xs)
            ia, ib = edges[ii[m]]
            t = frac[m]
            u.append(v[ia] * (1 - t) + v[ib] * t)
            du.append(D[:, ia] * (1 - t) + D[:, ib] * t)
            target.append([x, y])
            dx, dy = np.subtract(line[min(j + 1, len(line) - 1)], line[max(0, j - 1)])
            normal.append(np.array([dy, -dx]) / np.hypot(dx, dy))
    return np.array(u), np.array(du).transpose(1, 0, 2), np.array(target), np.array(normal)


class View:
    def __init__(self, key):
        self.key = key
        raw = glr[key]
        idx = np.asarray(raw["indices"])
        x, y, z = V[idx].T
        mask = group("skin_exterior")[idx] & (y > 181)
        yaw = ref[key]["yaw_prior_deg"]
        is_side = abs(yaw) > 60
        if is_side:
            mask &= x * np.sign(yaw) < 3
        if "41a" in key:
            mask &= (y < 320) & (
                ((abs(x) < 58) & (z > 40)) | ((y < 258) & (z > 15)) | group("ears")[idx]
            )
        # GLR 的遮挡估计与局部不确定度。口内、眼内、远侧和刘海区不进约束。
        idx = idx[mask]
        self.ids = idx
        self.N = len(idx)
        self.q = V[idx]
        self.d = D[:, idx]
        self.t = np.asarray(raw["xy"])[mask]
        sigma = np.asarray(raw["sigma"])[mask].mean(-1)
        w = 1 / (2.65 + sigma)
        w *= np.where(group("ears")[idx], 0.84, 1.0)
        if "41a" in key:
            w *= np.where((V[idx, 1] > 310) | group("ears")[idx], 0.4, 1.0)
        qs = []
        ds = []
        ts = []
        ws = []
        for name, pt in marks[key].items():
            if name.isdigit():
                i = int(name)
                q = M[i]
                d = MD[:, i]
                weight = 0.23 if i < 28 else 0.46 if i < 36 else 0.55 if i < 48 else 0.4
                if is_side and 36 <= i < 48:
                    weight = 0.33
                if i in (62, 66):
                    weight = 0.2
                if i == 8:
                    # 官方下巴点位于颏前缘上方，使用真实颏部最低点。
                    ii = np.flatnonzero(group("chin_region"))
                    jj = ii[np.argsort(V[ii, 1])[:4]]
                    q = V[jj].mean(0)
                    d = D[:, jj].mean(1)
                    weight = 0.32
                if "41a" in key and 17 <= i <= 26:
                    weight = 0.06
            else:
                ii = extra(name)
                q = V[ii].mean(0)
                d = D[:, ii].mean(1)
                weight = 0.15
            qs.append(q)
            ds.append(d)
            ts.append(pt)
            ws.append(weight)
        self.q = np.vstack([self.q, qs])
        self.d = np.concatenate((self.d, np.stack(ds, axis=1)), axis=1)
        self.t = np.vstack([self.t, ts])
        self.w = np.r_[w, ws]
        self.w *= ref[key]["weight"] ** 0.5
        self.default = np.array([float(yaw), 0.0, 0.0, 2.13, 414.0, 350.0])
        self.prior = np.array(
            [1 / (3 if yaw == 0 else 5 if is_side else 12), 1 / 5, 1 / 3, 1 / 0.16, 1 / 300, 1 / 300]
        )
        self.cam = self.align(self.q)

    def align(self, q):
        return least_squares(
            lambda cam: np.r_[
                ((project(q, cam) - self.t) * self.w[:, None]).ravel(),
                (cam - self.default) * self.prior,
            ],
            self.default,
            loss="soft_l1",
            f_scale=3,
        ).x

    def residual(self, idexp, cam, v, with_contours=True):
        q = self.q + (idexp @ self.d.reshape(len(idexp), -1)).reshape(-1, 3)
        uv = project(q, cam)
        err = uv - self.t
        weights = self.w[:, None] * (1.0 + (err / 10.0) ** 2) ** (-0.3)
        out = [(weights * err).ravel()]

        def jac(points, d):
            deriv = d @ projection(cam).T
            camera = np.stack(
                [
                    (project(points, cam + h) - project(points, cam - h)) / 0.0002
                    for h in np.eye(6) * 0.0001
                ]
            )
            return np.concatenate([deriv, camera]).transpose(1, 2, 0)

        grad = [(weights[:, :, None] * jac(q, self.d)).reshape(-1, I + P)]
        if with_contours:
            u, d, t, n = getcontour(v, self.key, cam)
            r = ((project(u, cam) - t) * n).sum(1)
            a = 0.53 * ref[self.key]["weight"] ** 0.5 * (1 + (r / 10.0) ** 2) ** (-0.35)
            out.append(r * a)
            grad.append((jac(u, d) * n[:, :, None]).sum(1) * a[:, None])
        return np.concatenate(out), np.vstack(grad)

    def check(self, cam, idexp, v, letter):
        q = self.q + (idexp @ self.d.reshape(len(idexp), -1)).reshape(-1, 3)
        uv = project(q, cam)
        err = np.linalg.norm(uv - self.t, axis=1)
        u, d, t, n = getcontour(v, self.key, cam)
        predicted = project(u, cam)
        r = ((predicted - t) * n).sum(1)
        im = Image.open(CROPS / (self.key + ".png")).convert("RGB")
        drawer = ImageDraw.Draw(im)
        for x, y in uv[: self.N]:
            drawer.ellipse((x - 1, y - 1, x + 1, y + 1), fill="#2d6edd")
        for p, tgt in zip(uv[self.N :], self.t[self.N :]):
            drawer.line((tuple(p), tuple(tgt)), fill="#e68f24", width=1)
            for (x, y), col in ((p, "#2d6edd"), (tgt, "#ef4034")):
                drawer.ellipse((x - 2, y - 2, x + 2, y + 2), fill=col)
        for p, tgt in zip(predicted, t):
            drawer.line((tuple(p), tuple(tgt)), fill="#e68f24", width=1)
            for (x, y), col in ((p, "#2d6edd"), (tgt, "#ef4034")):
                drawer.ellipse((x - 2, y - 2, x + 2, y + 2), fill=col)
        im.save(HERE / "checks" / f"{letter}_{self.key}.jpg", quality=95)
        return dict(
            role=ref[self.key]["role"],
            yaw_pitch_roll_deg=cam[:3].tolist(),
            pixel_per_mm=float(cam[3]),
            origin_xy_px=cam[4:].tolist(),
            rotation_matrix_yxz=Rotation.from_euler("yxz", cam[:3], degrees=True).as_matrix().tolist(),
            expression=idexp[I:].tolist(),
            glr_n=self.N,
            glr_median_px=float(np.median(err[: self.N])),
            manual_mean_px=float(np.mean(err[self.N :])),
            manual_median_px=float(np.median(err[self.N :])),
            contour_normal_mae_px=float(np.mean(abs(r))),
            manual_projection_px=uv[self.N :].tolist(),
            contour_projection_px=predicted.tolist(),
            manual_confidence_weight=self.w[self.N :].tolist(),
            glr_used_idx=self.ids.tolist(),
        )


def fit(letter, views):
    t = time.perf_counter()
    count = len(views)
    size = I + P * count
    theta = np.r_[np.zeros(I), np.concatenate([np.r_[np.zeros(E), v.cam] for v in views])]
    prior = np.r_[
        np.ones(I) * (1.7 if count == 4 else 2.1),
        np.concatenate([np.r_[np.ones(E) * 3.8, v.prior] for v in views]),
    ]
    means = np.r_[np.zeros(I), np.concatenate([np.r_[np.zeros(E), v.default] for v in views])]
    for it in range(12):
        h = np.diag(prior**2)
        g = (theta - means) * prior**2
        for i, view in enumerate(views):
            j = I + P * i
            cols = np.r_[:I, j : j + P]
            idexp = theta[cols[: I + E]]
            cam = theta[j + E : j + P]
            v = V + (idexp.astype(np.float32) @ D.reshape(len(idexp), -1)).reshape(-1, 3)
            r, J = view.residual(idexp, cam, v, it > 0)
            h[np.ix_(cols, cols)] += J.T @ J
            g[cols] += J.T @ r
        delta = np.linalg.solve(h + np.diag(np.diag(h)) * 0.002, g)
        theta -= 0.78 * delta
        theta[:I] = theta[:I].clip(-3.0, 3.0)
        if np.linalg.norm(delta) < 0.002:
            break
    ident = np.zeros(gnm.identity_dim, np.float32)
    ident[idrow] = theta[:I]
    v = gnm(identity=ident)
    np.savez(
        HERE / f"{letter}.npz", v=v, f=gnm.triangles, identity=ident, identity_names=gnm.identity_names
    )
    records = {}
    for i, view in enumerate(views):
        j = I + P * i
        cam = theta[j + E : j + P]
        idexp = np.r_[theta[:I], theta[j : j + E]]
        vv = V + (idexp.astype(np.float32) @ D.reshape(len(idexp), -1)).reshape(-1, 3)
        records[view.key] = view.check(cam, idexp, vv, letter)
    for key in ("41h_3", "41a_3"):
        view = allviews[key]
        idexp = np.r_[theta[:I], np.zeros(E)]
        q = view.q + (idexp @ view.d.reshape(len(idexp), -1)).reshape(-1, 3)
        cam = view.align(q)
        records[key] = view.check(cam, idexp, v * 1000, letter)
    print(letter, "id", ident[:12], np.linalg.norm(ident), flush=True)
    for key, r in records.items():
        print(
            key,
            *(
                round(r[name], 2)
                for name in ("manual_mean_px", "glr_median_px", "contour_normal_mae_px")
            ),
            np.round(r["yaw_pitch_roll_deg"], 1),
            round(r["pixel_per_mm"], 2),
            flush=True,
        )
    dump(
        f"{letter}.json",
        dict(
            algorithm="GLR edge_xxs + sparse68 + silhouette / IRLS",
            elapsed_s=time.perf_counter() - t,
            iteration=it + 1,
            identity=ident.tolist(),
            expression_names=[str(gnm.expression_names[i]) for i in erow],
            origin_xyz_mm=origin.tolist(),
            views=records,
        ),
    )


if __name__ == "__main__":
    (HERE / "checks").mkdir(exist_ok=True)
    allviews = {key: View(key) for key in marks}
    A = [allviews[f"41h_{i}"] for i in [0, 1, 2, 4]]
    B = [allviews[f"41a_{i}"] for i in [0, 1, 2, 4]]
    for variant, views in [("C", A + B), ("A", A), ("B", B)]:
        fit(variant, views)
    dump(
        "runtime.json",
        dict(
            total_s=time.perf_counter() - start,
            peak_working_set=psutil.Process().memory_info().peak_wset,
        ),
    )
