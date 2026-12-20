"""从 C 重放 D 裁剪前的真实权重。只在内存中切换，比较使用同一个 D 网格及同一姿态。"""

import sys, json, collections
from pathlib import Path
import numpy as np, bpy
from mathutils import Quaternion, Matrix

here = Path(__file__).resolve().parent
sys.dont_write_bytecode = True
sys.path.insert(0, str(here))
import build as b


def open_source(label, h):
    bpy.ops.wm.open_mainfile(filepath=str(b.dest / f"{label}{h}.blend"), load_ui=False)
    b.height = h
    b.skin = bpy.data.objects["Skin"]
    b.rig = bpy.data.objects["Angler"]
    b.scale = np.linalg.norm(b.head("ForeL") - b.head("HandL")) / 0.262
    for sk in bpy.data.shape_keys:
        for k in sk.key_blocks[1:]:
            k.value = 0
    b.pose(0)


def apply(pose):
    rig = b.rig
    for pb in rig.pose.bones:
        pb.matrix_basis.identity()
    bpy.context.view_layer.update()
    rows = {n: p for n, *p in pose["bone"]}
    for pb in rig.pose.bones:
        if pb.name not in rows:
            continue
        x, y, z, i, j, k, w = rows[pb.name]
        q = Quaternion((w, i, -k, j))
        pb.matrix = (
            Matrix.Translation((x, -z, y))
            @ q.to_matrix().to_4x4()
            @ Matrix.Translation(-pb.bone.head_local)
            @ pb.bone.matrix_local
        )
        bpy.context.view_layer.update()
    for key in b.skin.data.shape_keys.key_blocks[1:]:
        key.value = pose["targets"].get(key.name, 0)


def pack(v, g):
    return [(g[a.group].name, a.weight) for a in v.groups]


def audit(h):
    open_source("C", h)
    b.topology()
    for n in ("Skin", "Shirt", "ShirtSeams", "Pants", "PantsSeams"):
        b.bind(bpy.data.objects[n])
    full = {}
    for o in bpy.context.scene.objects:
        if o.type == "MESH" and o.vertex_groups:
            a = {
                v.index: pack(v, o.vertex_groups)
                for v in o.data.vertices
                if len(v.groups) > 4
            }
            if a:
                full[o.name] = a
    b.normalize_groups()
    cut = {
        n: {
            i: pack(
                bpy.data.objects[n].data.vertices[i], bpy.data.objects[n].vertex_groups
            )
            for i in obj
        }
        for n, obj in full.items()
    }
    open_source("D", h)
    result = {"counts": {n: len(a) for n, a in full.items()}}
    labels = []
    for name, d in cut.items():
        o = bpy.data.objects[name]
        g = o.vertex_groups
        for i, row in d.items():
            before = dict(pack(o.data.vertices[i], g))
            assert all(abs(before.get(n, -1) - w) < 2e-6 for n, w in row) and len(
                before
            ) == len(row)
            if name == "Skin":
                q = [k.rstrip("LR") for k, w in full[name][i]]
                labels.append("/".join(sorted(q)))
    result["groups"] = dict(collections.Counter(labels))
    print(h, result["counts"], collections.Counter(labels).most_common(7), flush=True)
    p = b.points(b.skin.data.vertices)
    s = b.head("UpperL")
    end = b.head("ForeL")
    axis = end - s
    lat = np.array([-axis[2], 0, axis[0]]) / np.linalg.norm(axis)
    center = p.copy()
    center[:, 0] = abs(center[:, 0])
    center -= s
    x = center @ lat
    y = center[:, 1]
    t = center @ axis / (axis @ axis)
    weights = np.zeros(len(p))
    for v in b.skin.data.vertices:
        weights[v.index] = sum(
            w for n, w in pack(v, b.skin.vertex_groups) if n.startswith("Upper")
        )
    upper = (t > -0.12) & (t < 1.18) & (abs(x) < 0.083) & (abs(y) < 0.091)
    masks = {
        "shoulder": upper & (t < 0.39),
        "mid": upper & (t >= 0.39) & (t < 0.78),
        "elbow": upper & (t >= 0.78),
        "all": np.ones(len(p), bool),
    }
    clipped = np.zeros(len(p), bool)
    clipped[list(full.get("Skin", {}))] = True
    result["skin"] = {k: int(sum(m & clipped)) for k, m in masks.items()}

    def set_rows(rows):
        g = b.skin.vertex_groups
        for i, row in rows.get("Skin", {}).items():
            for j in [a.group for a in b.skin.data.vertices[i].groups]:
                g[j].remove([i])
            for n, w in row:
                g[n].add([i], w, "REPLACE")
        b.skin.data.update()

    for name in ["rod", "flex", "pole", "motion"]:
        f = b.root / f".cache/anatomy-e-{name}-{h}.json"
        if not f.exists():
            raise FileNotFoundError("请先运行 verify.py 的 fixtures 生成两种身高的取样")
        apply(json.loads(f.read_text()))
        post = b.evaluate()
        set_rows(full)
        alt = b.evaluate()
        set_rows(cut)
        dist = np.linalg.norm(alt - post, axis=1) * 1000
        result[name] = {
            k: [
                round(float(fun(dist[m & clipped])), 4) if (m & clipped).any() else 0
                for fun in (np.mean, np.max)
            ]
            for k, m in masks.items()
        }
        if name == "rod":
            print(h, result["skin"], result["rod"], flush=True)
            mat = b.matrices()["UpperL"].inverted()
            local = post @ np.array(mat)[:3, :3].T + np.array(mat)[:3, 3] - s
            result["radial"] = []
            for a in np.arange(0.05, 1.001, 0.05):
                mask = upper & (p[:, 0] > 0) & (abs(t - a) < 0.031) & (weights > 0.08)
                if not mask.any():
                    continue
                info = []
                for angle in range(0, 360, 45):
                    phi = np.radians(angle)
                    rr = x * np.cos(phi) + y * np.sin(phi)
                    ok = (
                        mask
                        & (rr > 0.005)
                        & (np.abs(y * np.cos(phi) - x * np.sin(phi)) < 0.011)
                    )
                    if not ok.any():
                        info.append(None)
                        continue
                    z = np.where(ok)[0]
                    u = z[rr[z].argmax()]
                    info.append(
                        [
                            round(rr[u] * 1000, 1),
                            round(float(weights[u]), 2),
                            round(
                                float(np.hypot(local[u] @ lat, local[u, 1]) * 1000), 1
                            ),
                        ]
                    )
                result["radial"].append(info)
    return result


def armpit(h):
    # 只在 D 的绑定空间选区，两版按同一批三角面统计各自形变前后的面积。
    open_source("D", h)
    p = b.points(b.skin.data.vertices)
    start = b.head("UpperL")
    shaft = b.head("ForeL") - start
    t = (p - start) @ shaft / (shaft @ shaft)
    x = (
        (p - start)
        @ np.array([-shaft[2], 0, shaft[0]])
        / (np.linalg.norm(shaft) * b.scale)
    )
    y = (p - start)[:, 1] / b.scale
    fold = (t > 0.12) & (t < 0.42) & (x < -0.021) & (x > -0.085) & (abs(y) < 0.072)
    topology = [tuple(f.vertices) for f in b.skin.data.polygons]
    tri = np.array([list(f.vertices) for f in b.skin.data.loop_triangles])
    edges = np.sort(
        np.concatenate([tri[:, [0, 1]], tri[:, [1, 2]], tri[:, [2, 0]]]), axis=1
    )
    unique, c = np.unique(edges, return_counts=True, axis=0)
    patch = tri[fold[tri].all(1)]
    result = dict(
        triangles=len(patch), openEdges=int(fold[unique[c != 2]].any(1).sum())
    )

    def area(v):
        q = v[patch]
        return np.linalg.norm(np.cross(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0]), axis=1)

    for version, token in [("D", "e"), ("E", "new")]:
        open_source(version, h)
        assert [tuple(f.vertices) for f in b.skin.data.polygons] == topology
        rest = area(b.points(b.skin.data.vertices))
        checks = result[version] = {}
        for name in ["idle", "rod", "motion", "pole", "flex"]:
            apply(
                json.loads(
                    (b.root / f".cache/anatomy-{token}-{name}-{h}.json").read_text()
                )
            )
            ratio = area(b.evaluate()) / rest
            checks[name] = dict(
                minimum=round(float(ratio.min()), 5),
                p05=round(float(np.quantile(ratio, 0.05)), 5),
                below35=int((ratio < 0.35).sum()),
                peak=round(float(ratio.max()), 4),
            )
    print(
        "腋襞",
        h,
        result["triangles"],
        result["openEdges"],
        result["E"]["rod"],
        flush=True,
    )
    return result


if __name__ == "__main__":
    report = {h: {**audit(h), "axilla": armpit(h)} for h in [185, 180]}
    (here / "e-weights.json").write_text(json.dumps(report, indent=1), encoding="utf8")
