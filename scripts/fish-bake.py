"""将 Fish Kit 完成装配的索引网格烘焙为紧凑的分级顶点流。"""

import json, struct, shutil
from pathlib import Path
import numpy as np
from scipy.sparse import csr_matrix
from scipy.sparse.csgraph import connected_components
from PIL import Image

src = Path("artifacts/04-A/source")
dst = Path("public/assets/fish")
cache = Path(".cache/04")
dst.mkdir(exist_ok=True, parents=True)
shutil.copyfile(cache / "kit/fish/LICENSE.txt", dst / "LICENSE.txt")
report = {}


def bake(key, data, level):
    extra = []
    g = data["hi" if level == 0 else "lo"]
    a = {k: np.array(v).reshape(-1, n) for k, (n, v) in g["attr"].items()}
    faces = np.array(g["index"]).reshape(-1, 3)
    length = data["swim"]["length"]
    p = a["position"] / length
    piv = a["_piv"][:, [0, 2, 1]] / length
    piv[:, 2] *= -1
    kind, weight, rim = a["_fin"].T.copy()
    weight[kind == 7] /= length
    # 作者把中央鳍片统一标为 1。按独立岛相对吻端和中线的位置还原各鳍功能。
    links = csr_matrix(
        (np.ones(faces.size), (faces.ravel(), np.roll(faces, 1, 1).ravel())),
        shape=(len(p), len(p)),
    )
    _, islands = connected_components(links, directed=False)
    for n in set(islands[kind == 1]):
        ix = islands == n
        x, y, z = p[ix].mean(0)
        part = 3 if x < -0.305 else 1 if y > 0 else 2 if x < -0.087 else 5
        kind[ix] = part
        # 鳍基嵌入躯干，梢端保留最高柔度。
        v = p[ix, 0] if part == 3 else p[ix, 1] * (-1 if part == 1 else 1)
        weight[ix] = np.clip((v.max() - v) / max(0.001, np.ptp(v)), 0, 1)
    uv = a["uv"]
    # 关节和鳃盖映射保持原始图像空间，几何修形不改变这些坐标。
    box = data["headMap"]
    faceUV = (
        [box["x0"], box["z0"]] - p[:, :2] * length * box["k"] - box["box"][:2]
    ) / box["box"][2:]
    jaw = a["jaw"][:, 0]
    pivot = np.array(data["mouth"]["joint"]) / length
    piv[kind == 0, :2] = pivot
    tip = np.flatnonzero(kind == 0)
    tip = tip[p[tip, 0].argmax()]
    eye = p[kind == 6]
    anchor = dict(
        joint=pivot.tolist(),
        eye=[
            float((t.min() + t.max()) / 2)
            for t in [eye[:, 0], eye[:, 1], abs(eye[:, 2])]
        ],
        radius=float(np.ptp(eye[:, 0]) * 0.5),
    )
    verts = np.column_stack(
        [
            p,
            a["normal"],
            uv,
            kind / 10,
            weight,
            rim,
            jaw,
            piv,
            a["flutter"][:, 0],
            faceUV,
        ]
    )
    # 在切唇处缝入口腔内衬，随下颌权重共同开闭，避免侧视透出场景底色。
    if level < 2:
        body = faces[kind[faces[:, 0]] == 0]
        edges, counts = np.unique(
            np.sort(np.c_[body.ravel(), np.roll(body, 1, 1).ravel()], axis=1),
            axis=0,
            return_counts=True,
        )
        lip = np.array(data["mouth"]["lowerLip"]) / length
        throat = [pivot[0] - 0.017, pivot[1], 0]
        inner = []
        for u, v in edges[counts == 1]:
            x, y, z = (p[u] + p[v]) / 2
            if (
                x < pivot[0] - 0.012
                or abs(y - np.interp(x, lip[:, 0], lip[:, 1])) > 0.008
            ):
                continue
            wall = verts[[u, v, u]].copy()
            wall[:, 8] = 0.9
            wall[2, :3] = throat
            wall[2, 11] = 0
            wall[:, 3:6] = [1, 0, 0]
            inner.extend(wall)
        # 在口角与吻端之间补一层向内收的黏膜，前缘留开口，侧视遮住咽喉。
        prev = None
        for t in np.linspace(0, 0.79, 12):
            x = pivot[0] + t * (p[tip, 0] - pivot[0])
            y = np.interp(x, lip[:, 0], lip[:, 1])
            pair = []
            for f in [0, 1]:
                wall = verts[tip].copy()
                wall[:3] = [x, y + 0.006 - 0.012 * f, 0]
                wall[3:6] = [0, 0, 1]
                wall[8] = 0.9
                wall[11] = f
                if prev is not None:
                    inner.extend(
                        [prev[f], prev[1 - f], wall]
                        if not f
                        else [prev[1], pair[0], wall]
                    )
                pair.append(wall)
            prev = pair
        if inner:
            faces = np.vstack(
                [faces, np.arange(len(inner)).reshape(-1, 3) + len(verts)]
            )
            verts = np.vstack([verts, inner])
    # 左右腹鳍从同一张鳍条贴图分出两个鳍根。原版对照可关闭新增的那一侧。
    pelvic = np.where(kind == 5)[0]
    if len(pelvic):
        forward = faces[np.isin(faces[:, 0], pelvic)]
        assert np.all(np.isin(forward, pelvic))
        verts[pelvic, 14] = 1
        other = verts[pelvic].copy()
        other[:, 14] = -1
        faces = np.concatenate([faces, np.searchsorted(pelvic, forward) + len(verts)])
        verts = np.vstack([verts, other])
    # 鲤两对、泥鳅五对须。曲面从唇侧伸出，根部与嘴共用下颌权重。
    if key in ["magoi", "dojou"] and level != 2:
        carp = key == "magoi"
        for side in [-1, 1]:
            for i in range(2 if carp else 5):
                r = i / (1 if carp else 4)
                start = p[tip] + [
                    -0.024 - 0.018 * r if carp else -0.008 - 0.012 * r,
                    0.001 - 0.006 * r,
                    side * (0.006 + 0.008 * r),
                ]
                count = 9 if level == 0 else 4
                seg = 6 if level == 0 else 3
                offset = len(verts)
                rows = []
                for j in range(count + 1):
                    t = j / count
                    guide = (
                        np.array(
                            [
                                -0.015 - 0.054 * r,
                                -0.052 - 0.024 * r,
                                side * (0.035 + 0.017 * r),
                            ]
                        )
                        if carp
                        else np.array(
                            [
                                0.037 - 0.09 * r,
                                -0.038 + 0.009 * r,
                                side * (0.018 + 0.031 * r),
                            ]
                        )
                    )
                    center = (
                        start
                        + t * guide
                        + [
                            0.014 * t * (1 - t),
                            0.024 * t * (1 - t),
                            side * 0.01 * t * (1 - t),
                        ]
                    )
                    tangent = guide + np.array([0.014, 0.024, side * 0.01]) * (
                        1 - 2 * t
                    )
                    tangent /= np.linalg.norm(tangent)
                    x = np.cross(tangent, [1, 0, 0])
                    x /= np.linalg.norm(x)
                    y = np.cross(x, tangent)
                    for n in range(seg):
                        angle = 2 * np.pi * n / seg
                        normal = x * np.cos(angle) + y * np.sin(angle)
                        point = center + normal * (0.0034 if carp else 0.0021) * (
                            1 - 0.94 * t
                        )
                        rows.append(
                            [
                                *point,
                                *normal,
                                0.05,
                                0.27,
                                0.8,
                                t,
                                0,
                                0.35,
                                *pivot,
                                0,
                                t,
                                0,
                                0,
                            ]
                        )
                        if j:
                            z = offset + j * seg
                            u = z + n
                            v = z + (n + 1) % seg
                            extra.append([u - seg, u, v])
                            extra.append([v, v - seg, u - seg])
                verts = np.vstack([verts, rows])
        faces = np.vstack([faces, extra])
    # 最远档保留作者低模的鳃盖底色，省略独立盖片。
    part = np.rint(verts[faces[:, 0], 8] * 10)
    if level == 2:
        faces = faces[part != 7]
    used, remap = np.unique(faces.ravel(), return_inverse=True)
    verts = verts[used]
    anchor["tip"] = int(np.where(used == tip)[0][0])
    # 尾叉透明像素不能当锚点，取中轴附近仍有实体鳍膜的最末端三角形采样。
    tris = remap.reshape(-1, 3)
    tri = tris[np.rint(verts[tris[:, 0], 8] * 10) == 3]
    with Image.open(src / f"{key}.webp") as image:
        alpha = np.asarray(image)[:, :, 3]
    uv = verts[tri, 6:8]
    best = -1
    for u in range(17):
        for v in range(17 - u):
            weights = np.array([u, v, 16 - u - v]) / 16
            x, y = (weights @ verts[tri, :2]).T
            a, b = np.clip(
                (weights @ uv * [2048, 1280]).astype(int), [0, 0], [2047, 1279]
            ).T
            score = np.where(alpha[b, a] > 205, -x - 1.8 * abs(y), -1.0)
            i = score.argmax()
            if score[i] > best:
                best = score[i]
                anchor["tail"] = [tri[i].tolist(), weights.tolist()]
    assert best > 0
    header = json.dumps(anchor, separators=(",", ":")).encode()
    header += b" " * (-len(header) % 4)
    # 小数部分按有符号 16 位归一化。局部坐标单位为一条鱼的标称全长。
    payload = (
        struct.pack("<4sIII", b"FIN1", len(header), len(verts), faces.size)
        + header
        + np.rint(verts.clip(-1, 1) * 32767).astype("<i2").tobytes()
        + remap.astype("<u2").tobytes()
    )
    (dst / f"{key}-{level}.bin").write_bytes(payload)
    return dict(tris=len(faces), vertices=len(verts), bytes=len(payload))


for key in "ginbuna magoi motsugo yaritanago dojou".split():
    data = json.loads((src / (key + ".json")).read_text())
    for part in ["head", "cover"]:
        name = key + "_" + part + ".webp"
        shutil.copyfile(cache / "fish/v2" / name, dst / name)
    levels = []
    for level in range(3):
        levels.append(bake(key, data, level))
    for suffix, width in [("near", 2048), ("far", 512)]:
        out = dst / f"{key}-{suffix}.webp"
        if width == 2048:
            shutil.copyfile(src / f"{key}.webp", out)
        else:
            with Image.open(src / f"{key}.webp") as atlas:
                atlas.resize((width, width * 5 // 8), Image.Resampling.LANCZOS).save(
                    out, quality=88
                )
    size = sum(p.stat().st_size for p in dst.glob(key + "*"))
    report[key] = dict(levels=levels, total=size)
    print(key, [l["tris"] for l in levels], size)
(src / "bake.json").write_text(json.dumps(report, indent=2))
