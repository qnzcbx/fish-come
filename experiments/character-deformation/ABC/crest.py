"""以 D7 第 141 帧的 13 组原生 CURVES 装配静态头发，不导入母版身体与父骨。"""

from pathlib import Path

import bpy
import numpy as np
from mathutils.bvhtree import BVHTree

ROOT = Path(__file__).resolve().parent
D7 = ROOT.parent / "models/D7-185-Crest.blend"
NAMES = (
    "Root | Threads",
    "Fringe | Crown",
    "Root | Forelock",
    "Root | Edges",
    "Root | Hairline",
    "Root | Sideburn",
    "Root | Sweep",
    "D6 | Nape",
    "D6 | Occipital",
    "D6 | Behind ear",
    "D6 | Flyaways",
    "D6 | Flow",
    "D7 | Crest",
)
# 原场景设为 141 帧，并更新依赖图后，13 个对象的世界矩阵逐项一致。
WORLD = np.array(
    [
        [0.999999940395, -0.000000503271, 0.000000009004, -0.000000242400],
        [0.000000507471, 1.000000119209, 0.000000108981, -0.000000152737],
        [-0.000000008950, -0.000000064282, 0.999999940395, -0.000000119209],
    ]
)
TOTAL = 66894


def fetch():
    """只追加曲线数据，复制材质以去除库弱引用，保留半径、插值类型和材质槽。"""
    previous = {x.as_pointer() for x in bpy.data.libraries}
    old_blocks = {item.as_pointer() for item in (*bpy.data.materials, *bpy.data.hair_curves)}
    with bpy.data.libraries.load(str(D7), link=False) as (src, dst):
        assert set(NAMES).issubset(src.hair_curves)
        dst.hair_curves = list(NAMES)
    data = dst.hair_curves
    assert sum(len(item.curves) for item in data) == TOTAL
    originals = {mat for item in data for mat in item.materials}
    materials = {m: m.copy() for m in originals}
    result = {}
    for name, block in zip(NAMES, data):
        small = name.split(" | ")[-1]
        piece = block.copy()
        for slot, mat in enumerate(block.materials):
            piece.materials[slot] = materials[mat]
        assert piece.surface is None and piece.library is None
        result[small] = piece
    refs = [
        x
        for x in bpy.data.libraries
        if x.as_pointer() not in previous and Path(bpy.path.abspath(x.filepath)).resolve() == D7
    ]
    disposable = [b for b in (*data, *originals) if b.as_pointer() not in old_blocks]
    bpy.data.batch_remove(ids=[*disposable, *refs])
    for m in materials.values():
        m.name = m.name.rsplit(".", 1)[0]
    return result


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def target(tag):
    with np.load(ROOT / "data" / f"K0-{tag}.npz") as z:
        v = z["head"].astype(float) * 1000
        f = z["head_f"].astype(int)
    faces = f[(v[f, 1] > 1665.0).all(1)]
    skin = BVHTree.FromPolygons(v.tolist(), faces.tolist(), all_triangles=True)
    upper = v[(v[:, 1] > 1760) & (v[:, 1] < 1795)]
    return skin, np.percentile(abs(upper[:, 0]), 99), np.percentile(upper[:, 2], 1)


def clear_fringe(q, tree):
    """沿头部前向射线检查额前碎发，按相邻控制点平滑推回皮肤外，保持发根不动。"""
    p = q.reshape(-1, 3)
    x, y, z = p.T
    rate = smooth(72.0, 58.0, abs(x)) * smooth(34.0, 52.0, z) * smooth(1812.0, 1778.0, y)
    take = np.flatnonzero(rate > 0.0)
    if not len(take):
        return
    d = np.zeros(len(p))
    for i in take:
        hit = tree.ray_cast((x[i], y[i], 165.0), (0.0, 0.0, -1.0), 130.0)[0]
        if hit is not None:
            d[i] = np.clip(hit[2] + 1.05 - z[i], 0.0, 28.0) * rate[i]
    d = d.reshape(q.shape[:2])
    # 将避让量向离开皮肤的相邻弧段渐消，避免只抬某一个发梢造成折角。
    for _ in range(3):
        w = np.pad(d, ((0, 0), (1, 1)), mode="edge")
        d = np.maximum(d, 0.70 * np.maximum(w[:, 2:], w[:, :-2]))
    w = np.pad(d, ((0, 0), (1, 1)), mode="edge")
    d = 0.2 * (w[:, :-2] + w[:, 2:]) + 0.6 * d
    q[:, :, 2] += d * smooth(0.06, 0.36, np.linspace(0.0, 1.0, q.shape[1]))[None, :]


def reshape(block, scalp):
    tree, width, rear = scalp
    count = len(block.curves)
    n = len(block.points)
    offsets = np.empty(count + 1, np.int32)
    block.curve_offset_data.foreach_get("value", offsets)
    assert np.all(np.diff(offsets) == n // count)
    raw = np.empty((n, 3), np.float32)
    block.points.foreach_get("position", raw.ravel())
    v = (raw @ WORLD[:, :3].T + WORLD[:, 3])[:, [0, 2, 1]] * [1000.0, 1000.0, -1000.0]
    x, y, z = v.T
    # 与 D7 发卡采用同一连续形变，前发际线及鬓角跟随面部，发顶高度近似不变。
    top = smooth(1780, 1850, y)
    front = smooth(0, 86, z)
    back = smooth(-6, -79, z)
    xx = x * (0.964 + 0.033 * top) * (1.0 + (width - 76.0) * 0.008 * smooth(48, 82, abs(x)))
    zz = (
        z
        + back * (4.0 + 15.0 * smooth(1810, 1668, y) + rear + 79.0)
        - front * (2.4 + 3.9 * (1.0 - top))
    )
    zz += 6.5 * smooth(-18, -75, z) * smooth(1730, 1658, y)
    yy = y + (10.0 + 3.5 * front) * (1.0 - top) - 0.4 * top
    # 额前少数离群末梢沿弧线抬高，鬓角保留其原始长度。
    guard = smooth(68.0, 54.0, abs(xx)) * smooth(49.0, 70.0, zz)
    yy += guard * 3.4 * np.logaddexp(0.0, (1759.0 - yy) / 3.4)
    q = np.column_stack((xx, yy, zz)).reshape(count, -1, 3)
    roots = q[:, 0].copy()
    for i, point in enumerate(roots):
        surf, normal, _, _ = tree.find_nearest(point)
        roots[i] = surf - normal * 0.60
    weight = smooth(0.32, 0.0, np.linspace(0.0, 1.0, q.shape[1]))
    q += (roots - q[:, 0])[:, None, :] * weight[None, :, None]
    clear_fringe(q, tree)
    result = np.ascontiguousarray(
        q.reshape(-1, 3)[:, [0, 2, 1]] * [0.001, -0.001, 0.001], dtype=np.float32
    )
    assert np.isfinite(result).all()
    block.points.foreach_set("position", result.ravel())
    block.update_tag()


def prepare():
    source = fetch()
    targets = {tag: target(tag) for tag in "AC"}
    for short, first in source.items():
        second = first.copy()
        for tag, curves in (("A", first), ("C", second)):
            curves.name = f"Crest.{tag}.{short}"
            reshape(curves, targets[tag])


def dress(scene, collection, key):
    """把一套 66,894 根原生发丝加入 collection。传入的场景和集合由调用方管理。"""
    if key not in {"K0-A", "K0-C", "K2-A", "K2-C"}:
        raise ValueError(key)
    tag = key[-1]
    if bpy.data.hair_curves.get(f"Crest.{tag}.Threads") is None:
        prepare()
    result = []
    for name in NAMES:
        short = name.split(" | ")[-1]
        block = bpy.data.hair_curves[f"Crest.{tag}.{short}"]
        obj = bpy.data.objects.new(key + "." + short, block)
        collection.objects.link(obj)
        if key.startswith("K2"):
            obj.location.y = -0.0325
        result.append(obj)
    assert len(result) == 13 and sum(len(o.data.curves) for o in result) == TOTAL
    return result
