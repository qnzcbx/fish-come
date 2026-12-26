"""在 Blender 后台利用 BVH 验证姿态，并追踪 A 姿同一圈材料点的面积变化。"""

from pathlib import Path
import sys, math, json, numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from body import R, P, save, norm, unit, geometry, loops, MODELS

actions = "base stand rest reach raise bend twist watch sit read seewatch".split()


def material_ring(v, f, p, q, t):
    c = p + (q - p) * t
    axis = unit(q - p)
    d = (v - c) @ axis
    d[abs(d) < 1e-8] = 1e-8
    rs = []
    for key in loops(v, f, c, axis, indices=True):
        u, w = np.divmod(key, len(v))
        b = (d[u] / (d[u] - d[w]))[:, None]
        x = v[u] * (1 - b) + v[w] * b
        error = norm((x.max(0) + x.min(0)) * 0.5 - c)
        rs.append((error, u, w, b))
    err, u, w, b = min(rs, key=lambda k: k[0])
    if err > 52:
        raise ValueError((err, p, q, t))
    return u, w, b


def area(v, r):
    u, w, b = r
    x = v[u] * (1 - b) + v[w] * b
    x = x - x.mean(0)
    return float(norm(np.cross(x, np.roll(x, -1, 0)).sum(0)) * 0.5)


def angle(a, b):
    return round(float(np.degrees(np.arccos(np.clip(unit(a) @ unit(b), -1, 1)))), 3)


def hit(v, f, regions):
    from mathutils.bvhtree import BVHTree

    tree = BVHTree.FromPolygons((v * 0.001).tolist(), f.tolist(), all_triangles=True)
    o = np.asarray(tree.overlap(tree), dtype=np.int32).reshape(-1, 2)
    o = o[o[:, 0] < o[:, 1]]
    o = o[~(f[o[:, 0], :, None] == f[o[:, 1], None, :]).any((1, 2))]
    pairs = {}
    for ii, jj in o:
        k = " × ".join(sorted([regions[ii], regions[jj]]))
        pairs[k] = pairs.get(k, 0) + 1
    rr = np.unique(o)
    t = v[f[rr]]
    area_mm2 = norm(np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0])).sum() * 0.5
    return dict(
        nonadjacent_pairs=len(o),
        region_pairs=pairs,
        participating_tri_area_mm2=round(float(area_mm2), 1),
        examples=o[:30],
    )


def label(v, f, j):
    # 仅用于对相交所在区域做近似归类。左右合计，不推断穿透深度。
    c = v[f].mean(1)
    y = c[:, 1]
    x = np.abs(c[:, 0])
    out = np.full(len(f), "torso", dtype="<U14")
    out[y < 1160] = "hip"
    out[y < 758] = "knee"
    out[(y > 1270) & (x > 115)] = "shoulder"
    for a in ("left_", "right_"):
        p = j[a + "arm"]
        q = j[a + "elbow"]
        w = j[a + "hand"]
        for s, e, r, k in [(p, q, 81, "upper_arm"), (q, w, 69, "forearm")]:
            u = unit(e - s)
            t = (c - s) @ u
            dist = norm(c - s - t[:, None] * u)
            out[(dist < r) & (t >= 0) & (t <= norm(e - s))] = k
        out[norm(c - p) < 105] = "shoulder"
        out[norm(c - q) < 69] = "elbow"
        out[(norm(c - w) < 215) & ((c - w) @ unit(w - q) > -8)] = "hand"
    return out


def run(code):
    if code not in MODELS:
        raise ValueError(f"只复测 K0 和 K2，收到 {code}")
    source = R / "k0/base.npz" if code == "K0" else R / ("data/" + code + ".npz")
    v, f, j, _ = geometry(source)
    mask = (v[f, 1].mean(1) > 500) & (v[f, 1].mean(1) < 1585)
    cf = f[mask]
    regions = label(v, cf, j)
    rings = {}
    for side in ("left", "right"):
        for name, p, q, t in [
            ("upper_arm", "arm", "elbow", 0.4),
            ("elbow", "arm", "elbow", 0.89),
            ("forearm", "elbow", "hand", 0.17),
            ("wrist", "elbow", "hand", 0.83),
            ("thigh", "leg", "knee", 0.25),
        ]:
            rings[side + "_" + name] = material_ring(v, f, j[side + "_" + p], j[side + "_" + q], t)
    base_area = {k: area(v, r) for k, r in rings.items()}
    out = {"A_area_mm2": base_area, "pose": {}}
    for act in actions:
        path = R / ("k0/" + act + ".npz") if code == "K0" else R / ("data/" + code + "-" + act + ".npz")
        if act == "base":
            vv, jj = v, j
        else:
            if not path.exists():
                continue
            vv, _, jj, _ = geometry(source, path)
        goal = R / ("k0/" + act + ".npz")
        _, _, ref, _ = geometry(R / "k0/base.npz", goal)
        delta = {k: round((area(vv, r) / base_area[k] - 1) * 100, 2) for k, r in rings.items()}
        err = {}
        for side in ("left_", "right_"):
            for a, b in [
                ("arm", "elbow"),
                ("elbow", "hand"),
                ("leg", "knee"),
                ("knee", "foot"),
                ("hand", "hand_middle_1"),
                ("hand_pinky_1", "hand_index_1"),
            ]:
                err[side + a] = angle(jj[side + b] - jj[side + a], ref[side + b] - ref[side + a])
        bend = angle(jj["left_elbow"] - jj["left_arm"], jj["left_hand"] - jj["left_elbow"])
        x = hit(vv, cf, regions)
        x["examples"] = np.flatnonzero(mask)[x["examples"]]
        out["pose"][act] = dict(
            self_intersection=x,
            left_elbow_flexion_deg=bend,
            direction_error_deg=err,
            material_ring_area_delta_pct=delta,
        )
        print(
            code,
            act,
            bend,
            x["nonadjacent_pairs"],
            x["region_pairs"],
            delta["left_elbow"],
            delta["left_wrist"],
            round(max(err.values()), 2),
            flush=True,
        )
    save(P / (code + "-motion.json"), out)


if __name__ == "__main__":
    opts = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else MODELS
    for code in opts:
        run(code)
    combined = {
        k: json.loads((P / (k + "-motion.json")).read_text(encoding="utf8"))
        for k in MODELS
        if (P / (k + "-motion.json")).is_file()
    }
    save(P / "motion.json", combined)
