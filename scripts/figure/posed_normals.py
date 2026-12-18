"""按抬臂帧的实际三角面，反求线性蒙皮前的形态键法线。"""

import json
from pathlib import Path
import numpy as np


def raised_normals(file):
    for pose in ["Raise45", "Raise", "Raise120"]:
        for surface in ["Skin", "Shirt"]:
            solve_key(file, pose, surface)


def solve_key(file, pose, surface):
    raw = bytearray(Path(file).read_bytes())
    size = int.from_bytes(raw[12:16], "little")
    model = json.loads(raw[20 : 20 + size])
    start = 28 + size

    def data(a, kind, count, width):
        view = model["bufferViews"][a["bufferView"]]
        assert "byteStride" not in view
        return np.frombuffer(
            raw,
            {5126: "<f4", 5125: "<u4", 5123: "<u2", 5121: "u1"}[kind],
            count * width,
            start + view.get("byteOffset", 0) + a.get("byteOffset", 0),
        ).reshape(count, width)

    def rows(index):
        a = model["accessors"][index]
        width = {"VEC3": 3, "VEC4": 4, "SCALAR": 1}[a["type"]]
        if "sparse" in a:
            s = a["sparse"]
            ids = data(
                s["indices"], s["indices"]["componentType"], s["count"], 1
            ).ravel()
            return ids, data(s["values"], a["componentType"], s["count"], width)
        return np.arange(a["count"]), data(a, a["componentType"], a["count"], width)

    skin = next(m for m in model["meshes"] if m["name"] == surface)
    key = skin["extras"]["targetNames"].index(pose)
    matrices = json.loads(Path(__file__).with_name("sample.json").read_text())[pose]
    bones = np.array(
        [
            np.array(matrices.get(model["nodes"][i]["name"], np.eye(4))).reshape(4, 4).T
            for i in model["skins"][0]["joints"]
        ]
    )
    parts = []
    points = []
    faces = []
    total = 0
    for prim in skin["primitives"]:
        if surface == "Skin" and model["materials"][prim["material"]]["name"] not in {
            "Neckline",
            "Body",
            "Biceps",
            "Arms",
        }:
            continue
        attrs = prim["attributes"]
        p, n, w, j = [
            rows(attrs[t])[1] for t in ("POSITION", "NORMAL", "WEIGHTS_0", "JOINTS_0")
        ]
        m = np.einsum("ij,ijkl->ikl", w, bones[j])
        target = prim["targets"][key]
        idx, delta = rows(target["POSITION"])
        v = p.copy()
        v[idx] += delta
        points.append(np.einsum("ijk,ik->ij", m[:, :3, :3], v) + m[:, :3, 3])
        faces.append(rows(prim["indices"])[1].astype(int).reshape(-1, 3) + total)
        ids, out = rows(target["NORMAL"])
        parts.append((total + ids, n[ids], m[ids, :3, :3], out))
        total += len(p)
    # 同位置的材质边界一起累加面积法线，避免腋下和肩缝的接缝。
    q = np.concatenate(points)
    f = np.concatenate(faces)
    _, weld = np.unique(np.round(q, 6), axis=0, return_inverse=True)
    weld = weld.ravel()
    a, b, c = q[f].transpose(1, 0, 2)
    area = np.cross(b - a, c - a)
    normals = np.zeros_like(q)
    for i in f.T:
        np.add.at(normals, weld[i], area)
    for ids, n, m, out in parts:
        local = np.linalg.solve(m, normals[weld[ids], :, None])[:, :, 0]
        local /= np.linalg.norm(local, axis=1)[:, None].clip(min=1e-12)
        x, y, z = q[ids].T
        k = (
            np.clip((abs(x) - 0.09) / 0.075, 0, 1)
            * np.clip((0.39 - abs(x)) / 0.085, 0, 1)
            * np.clip((y - 1.381) / 0.052, 0, 1)
        )
        if surface == "Shirt":
            k = (
                np.clip((abs(x) - 0.105) / 0.062, 0, 1)
                * np.clip((0.42 - abs(x)) / 0.06, 0, 1)
                * np.clip((y - 1.295) / 0.070, 0, 1)
            )
        out[:] += (local - n - out) * (k * k * (3 - 2 * k))[:, None]
        assert np.isfinite(out).all()
    Path(file).write_bytes(raw)
