"""按原 07 Head 与 Body 一一对应的顶点复测。内存中的比较坐标均为 mm。"""

import json
from collections import Counter
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
ABC = HERE.parent
OLD = ABC.parent / "K2"
DATA = OLD / "data"
NEW = ABC / "data/K2-C.npz"
CACHE = ABC.parents[2] / ".cache/gnm"


def lip_section(v, tri, idx, x):
    selected = tri[np.isin(tri, idx).all(1)]
    side = v[:, 0] - x
    signs = side[selected] > 0
    a = selected[np.any(signs, axis=1) & ~np.all(signs, axis=1)]
    b = np.roll(a, -1, axis=1)
    cut = (side[a] > 0) != (side[b] > 0)
    i = a[cut]
    j = b[cut]
    p = v[i, 1:] + (v[j, 1:] - v[i, 1:]) * (side[i] / (side[i] - side[j]))[:, None]
    return p.reshape(-1, 2, 2)


def section_report(v, tri, groups, mid):
    upper = lip_section(v, tri, groups["upper_lip"], mid)
    lower = lip_section(v, tri, groups["lower_lip"], mid)
    intersections = []
    for a, b in upper:
        for c, d in lower:
            A = np.column_stack((b - a, c - d))
            if abs(np.linalg.det(A)) < 1.0e-16:
                continue
            t, u = np.linalg.solve(A, c - a)
            if 0 <= t <= 1 and 0 <= u <= 1:
                intersections.append((a + t * (b - a)).tolist())
    return {
        "intersections_yz_mm": intersections,
        "min_upper_minus_max_lower_y_mm": float(upper[:, :, 0].min() - lower[:, :, 0].max()),
    }


def load(path, keys=None):
    with np.load(path) as d:
        return {k: d[k] for k in (keys if keys else d.files)}


def mm(x):
    return np.asarray(x, dtype=np.float64) * 1000


def read_old():
    orig = load(OLD / "head/C.npz", ["v", "f"])
    k = load(DATA / "K2.npz", ["v", "f", "raw", "delta", "rot", "expr", "trans"])
    rest = load(DATA / "K2-rest.npz", ["v", "expr", "trans"])
    transfer = json.loads((OLD / "checks/transfer.json").read_text(encoding="utf8"))
    m = np.load(DATA / "head-to-body.npy")
    g = load(DATA / "groups.npz")
    assert transfer["source"] == "C" and transfer["scale"] == 1.015
    assert np.array_equal(np.sort(m), g["head"])

    # 检查 07 的每张三角面确实在上轮 K2 占用同样的三个顶点。
    def sorted_tris(t):
        return Counter(map(tuple, np.sort(t, axis=1)))

    b = k["f"][np.all(np.isin(k["f"], m), axis=1)]
    assert sorted_tris(b) == sorted_tris(m[orig["f"]])
    groups = {key: np.flatnonzero(np.isin(m, a)) for key, a in g.items()}
    ref = mm(orig["v"])
    factor = transfer["scale"]
    shift = mm(transfer["shift_m"])
    if (DATA / "transfer.npz").is_file():
        goal = mm(load(DATA / "transfer.npz", ["target"])["target"][m])
        assert np.max(np.abs((goal - shift) / factor - ref)) < 0.001
    # bind 数据 raw 无姿态和落地平移，v 已带表情与落地平移。
    zero = (mm(k["raw"][m]) - shift) / factor
    base = (mm(k["v"][m]) - mm(k["trans"]) - shift) / factor
    actual = (mm(rest["v"][m]) - mm(rest["trans"]) - shift) / factor
    assert np.max(np.abs(k["rot"])) == 0 and np.array_equal(k["expr"], rest["expr"])
    for name in ["base", "rest"]:
        path = OLD / f"measure/corrections/{name}.npy"
        if path.is_file():
            assert not np.any(np.load(path)[m])
    face = groups["hockey_mask"]
    err = np.max(np.abs(base[face] - actual[face]))
    assert err < 0.001
    metadata = {
        "source": "C",
        "scale": factor,
        "transfer_shift_mm": shift.tolist(),
        "base_translation_mm": mm(k["trans"]).tolist(),
        "rest_translation_mm": mm(rest["trans"]).tolist(),
        "rest_expression_count": len(k["expr"]),
        "peak_rest_expression": float(np.abs(k["expr"]).max()),
        "base_rest_face_max_component_diff_mm": err,
        "head_vertices": len(m),
        "triangles_checked": len(b),
        "face_vertices": len(face),
    }
    # 保留旧雕刻命令对各标志量的影响。以局部增量相加验证旧网格没有被重算。
    deltas = {}
    if (DATA / "sculpt.npz").is_file():
        deltas = load(DATA / "sculpt.npz")
        assert np.max(np.abs(sum(deltas.values()) - k["delta"])) < 1.0e-6
    return {"C": ref, "K2_zero": zero, "K2_rest": actual}, orig["f"], groups, m, metadata, deltas


def read_new(ref, m, groups, meta):
    final = load(NEW, ["v", "head", "mapping", "f", "head_f", "protected"])
    assert np.array_equal(m, final["mapping"])
    target_faces = m[final["head_f"]]
    actual_faces = final["f"][np.all(np.isin(final["f"], m), axis=1)]
    assert Counter(map(tuple, np.sort(target_faces, axis=1))) == Counter(
        map(tuple, np.sort(actual_faces, axis=1))
    )
    h = final["head"].astype(float)
    v = final["v"][m].astype(float)
    if h[:, 1].max() < 5:
        h *= 1000
    if v[:, 1].max() < 5:
        v *= 1000
    assert h.shape == ref.shape == v.shape
    offset = (h - ref).mean(0)
    assert np.max(np.abs(h - ref - offset)) < 0.001
    delta = v - h
    sel = groups["hockey_mask"]
    assert np.max(np.abs(delta[sel])) < 0.001
    meta["new"] = {
        "source": "ABC/data/K2-C.npz",
        "translation_mm": offset.tolist(),
        "source_head_alignment_max_component_mm": float(np.abs(h - ref - offset).max()),
        "actual_face_max_vertex_error_vs_placed_head_mm": float(
            np.linalg.norm(delta[sel], axis=1).max()
        ),
        "mapped_verts": len(v),
        "full_mesh_verts": len(final["v"]),
    }
    return v - offset


def landmarks(x):
    src = np.loadtxt(CACHE / "src/gnm/shape/data/landmarks/head_sparse_68.txt")
    i = src[:, ::2].astype(int)
    w = src[:, 1::2]
    w = w / w.sum(1, keepdims=True)
    return (x[i] * w[:, :, None]).sum(1)


def features(x, groups):
    p = landmarks(x)
    eyes = [(36, 39), (45, 42)]
    widths = [abs(p[a, 0] - p[b, 0]) for a, b in eyes]
    angles = [np.degrees(np.arctan2(p[a, 1] - p[b, 1], abs(p[a, 0] - p[b, 0]))) for a, b in eyes]
    return {
        "eye_width": np.mean(widths),
        "canthus_angle_deg": np.mean(angles),
        "eye_aperture": np.mean(
            [p[a, 1] - p[b, 1] for a, b in [(37, 41), (38, 40), (43, 47), (44, 46)]]
        ),
        "inner_canthus": p[42, 0] - p[39, 0],
        "outer_canthus": p[45, 0] - p[36, 0],
        "alar_width": p[35, 0] - p[31, 0],
        "mouth_width": p[54, 0] - p[48, 0],
        "lip_landmarks_62_66_y": p[62, 1] - p[66, 1],
        "lip_height": p[51, 1] - p[57, 1],
        "lower_height": p[33, 1] - x[groups["chin_region"], 1].min(),
        "jaw_width": p[12, 0] - p[4, 0],
        "eye_to_menton": p[[36, 39, 42, 45], 1].mean() - x[groups["chin_region"], 1].min(),
    }


def stats(delta, groups):
    out = {}
    for k in [
        "hockey_mask",
        "chin_region",
        "nose_region",
        "upper_lip",
        "lower_lip",
        "left_orbital_region",
        "right_orbital_region",
        "ears",
        "eyes",
    ]:
        d = np.linalg.norm(delta[groups[k]], axis=1)
        out[k] = {
            "count": len(d),
            "rms": np.sqrt((d * d).mean()),
            "p95": np.percentile(d, 95),
            "max": d.max(),
        }
    return out


def evaluate():
    stages, f, groups, m, meta, deltas = read_old()
    ref = stages["C"]
    if NEW.exists():
        stages["K2-C"] = read_new(ref, m, groups, meta)
    face = groups["hockey_mask"]
    metrics = {}
    centered = {}
    for k, x in stages.items():
        # 每张网格只减一个三维平移量，不按单个分区对齐，不重估旋转与缩放。
        shift = (x[face] - ref[face]).mean(0)
        centered[k] = x - shift
        cut = section_report(x, f, groups, landmarks(x)[[62, 66], 0].mean())
        metrics[k] = {
            "features": features(x, groups),
            "median_lip_cut": cut,
            "centroid_delta_mm": shift.tolist(),
            "placement_corrected": stats(x - ref, groups),
            "centered": stats(centered[k] - ref, groups),
        }
    z = stages["K2_zero"]
    impact = {}
    for key, d in deltas.items():
        if key.startswith(("C05", "C06", "C07", "C08")):
            part = mm(d[m]) / meta["scale"]
            absent = features(z - part, groups)
            impact[key] = {n: val - absent[n] for n, val in metrics["K2_zero"]["features"].items()}
    report = {
        "meta": meta,
        "stages": metrics,
        "old_expression_change": stats(stages["K2_rest"] - z, groups),
        "old_expression_change_centered": stats(centered["K2_rest"] - centered["K2_zero"], groups),
        "old_sculpt_leave_one_out_mm_or_degrees": impact,
    }
    return centered, f, report


if __name__ == "__main__":
    meshes, f, result = evaluate()
    print(result["meta"])
    for k, q in result["stages"].items():
        print(k, *[round(a, 4) for a in q["centroid_delta_mm"]])
        print("features", {name: round(float(val), 3) for name, val in q["features"].items()})
        print("rms", {name: round(float(val["rms"]), 4) for name, val in q["centered"].items()})
    print(
        "expr",
        {
            name: round(float(val["rms"]), 4)
            for name, val in result["old_expression_change"].items()
        },
    )
    if "K2-C" in meshes:
        (HERE / "metrics.json").write_text(
            json.dumps(result, indent=2, ensure_ascii=False), encoding="utf8"
        )

