"""用 D7 的 13 个真实发丝组为 Web/CPU 制作低密度三角带。仅从工程读取。"""

from pathlib import Path
import numpy as np, bpy

P = Path(__file__).resolve().parent
s = bpy.context.scene
s.frame_set(141)
verts = []
faces = []
colors = []
n = 0
rng = np.random.default_rng(141)
for ob in s.objects:
    if ob.type != "CURVES" or ob.hide_render:
        continue
    c = ob.data
    a = np.array(ob.matrix_world, "f")
    points = np.empty((len(c.points), 3), "f")
    c.points.foreach_get("position", points.ravel())
    points = points @ a[:3, :3].T + a[:3, 3]
    points = points[:, [0, 2, 1]] * np.array([1, 1, -1], "f")
    offs = np.empty(len(c.curves) + 1, np.int32)
    c.curve_offset_data.foreach_get("value", offs)
    print(ob.name, len(c.curves), np.median(np.diff(offs)), flush=True)
    # 不同区域的散丝以一致的密度随机采样。保留走向，侧向加宽补偿采样间隙。
    for i in rng.choice(len(c.curves), max(1, len(c.curves) // 20), replace=False):
        v = points[offs[i] : offs[i + 1]]
        if len(v) < 2:
            continue
        v = v[np.round(np.linspace(0, len(v) - 1, min(len(v), 8))).astype(int)]
        radial = v - [0, 1.759, 0]
        tangent = np.gradient(v, axis=0)
        w = np.cross(tangent, radial)
        w = w / np.maximum(1e-8, np.linalg.norm(w, axis=1, keepdims=True))
        u = np.linspace(0, 1, len(v))[:, None]
        d = w * (0.00045 - 0.00037 * u**2)
        f = np.array(
            [[n + 2 * i, n + 2 * i + 2, n + 2 * i + 1, n + 2 * i + 3] for i in range(len(v) - 1)]
        )
        faces.append(f[:, [0, 1, 2, 2, 1, 3]].reshape(-1, 3))
        vtx = np.stack((v - d, v + d), 1).reshape(-1, 3)
        verts.append(vtx)
        colors.append(np.tile(np.array([0.135, 0.102, 0.084]) * rng.uniform(0.61, 1.4), (len(vtx), 1)))
        n += len(vtx)
np.savez(
    P / "hair_strands.npz",
    v=np.vstack(verts).astype("f"),
    f=np.vstack(faces).astype("i"),
    rgb=np.vstack(colors).astype("f"),
)
