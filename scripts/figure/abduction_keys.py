"""在三组实际蒙皮姿势下塑形。人体和衣片沿不同的受力线展开。"""

import numpy as np
from pathlib import Path
import json


def g(a):
    return np.exp(-a * a)


def ramp(a):
    t = np.clip(a, 0, 1)
    return t * t * (3 - 2 * t)


def shape_body(v, pose):
    x, y, z = v.T.copy() * 1000
    u = abs(x)
    strength, crest, high = {
        "Raise45": (0.52, 5, 0),
        "Raise": (1, 19, 0),
        "Raise120": (1.17, 22, 1),
    }[pose]
    outer = ramp((u - 70) / 68)
    over = ramp((y - 1394) / 97) * outer
    # 外展时锁骨外端上提，三角肌越过肩峰后在肱骨外侧收束。
    dy = over * (
        crest * g((u - 179) / 57)
        + high * 11 * g((u - 156) / 53)
        + strength * 6 * g((u - 242) / 53)
    )
    dy += over * (
        (6 + high * 8) * g((u - 139) / 43)
        + high * 4 * g((u - 191) / 29)
        - high * 2 * g((u - 231) / 48)
    )
    dy += (
        strength
        * outer
        * g((u - 292) / 47)
        * (5 * g((y - 1510 - 48 * high) / 49) - 7 * g((y - 1422 - 48 * high) / 42))
    )
    dy -= strength * 6 * g((u - 218) / 66) * g((y - 1419) / 45)
    dx = strength * 8 * g((u - 144) / 37) * g((y - 1365) / 58)
    # 胸大肌止点上提，后腋襞的斜线向背阔肌逐渐消失。
    front = ramp((z - 13) / 40)
    back = ramp((11 - z) / 46)
    line = y - 1360 - 0.57 * (u - 110) - high * 17
    dz = front * (4 * g(line / 25) - 2 * g((line - 25) / 20)) * g((u - 146) / 51)
    dz += front * 6 * g((y - 1457) / 49) * g((u - 203) / 40)
    blade = u - 83 - 0.22 * (1418 - y)
    dz -= back * (
        (8 * g(blade / 34) - 2 * g((blade + 34) / 14)) * g((y - 1407) / 58)
        + 3 * g((line - 34) / 20) * g((u - 143) / 49)
        - 2 * g((line - 3) / 14) * g((u - 143) / 52)
    )
    dz -= back * 2.5 * g((y - 1437 - 0.29 * u) / 13) * g((u - 105) / 58)
    v += np.column_stack((np.sign(x) * dx, dy, dz * strength)) * 0.001


def cloth_keys(ob):
    source = json.loads(Path(__file__).with_name("sample.json").read_text())
    p = np.array([v.co[:] for v in ob.data.vertices])[:, [0, 2, 1]] * [1, 1, -1]
    names = [b.name for b in ob.vertex_groups]
    edges = np.array([e.vertices[:] for e in ob.data.edges])
    i, j = np.vstack((edges, edges[:, ::-1])).T
    count = np.bincount(i, minlength=len(p)).clip(min=1)
    for name, force, high in [
        ("Raise45", 0.53, 0),
        ("Raise", 1, 0),
        ("Raise120", 1.18, 1),
    ]:
        matrices = {k: np.array(w).reshape(4, 4).T for k, w in source[name].items()}
        eye = np.eye(4)
        m = np.array(
            [
                sum(b.weight * matrices.get(names[b.group], eye) for b in v.groups)
                for v in ob.data.vertices
            ]
        )
        xyz = np.einsum("ijk,ik->ij", m[:, :3, :3], p) + m[:, :3, 3]
        x, y, z = xyz.T * 1000
        u = abs(x)
        v = xyz.copy()
        # 在袖窿前后分散袖山余量，肩缝和腋点两侧使用同一连续曲面。
        radius = ((u - 212) / 99) ** 2 + ((y - 1454) / 126) ** 2
        k = 0.74 * ramp(1.32 - radius * 0.56) * force
        for _ in range(32):
            mean = np.stack(
                [np.bincount(i, weights=c[j], minlength=len(p)) / count for c in v.T],
                axis=1,
            )
            v += (mean - v) * k[:, None]
        top = ramp((y - 1390) / 105) * ramp((u - 80) / 70)
        dy = top * (
            (27 + 10 * high) * g((u - 226) / 62) + (16 + 6 * high) * g((u - 158) / 54)
        )
        # 袖底和前后衣片共用一条弯曲的张力线。腋下向外拉，腰部保留松量。
        pit = g((u - 167) / 50) * g((y - 1365) / 81)
        dx = 17 * pit + 8 * g((u - 144) / 38) * g((y - 1270) / 132)
        dy += 9 * pit
        dy += top * (
            9 * g((u - 129) / 44)
            - 7 * g((u - 172) / 31)
            + (8 + 7 * high) * g((u - 210) / 28)
            - 6 * high * g((u - 263) / 36)
        )
        dy += (
            top
            * high
            * (10 * g((u - 195) / 28) - 14 * g((u - 234) / 34) + 5 * g((u - 286) / 41))
        )
        dy -= 5 * g((y - 1420) / 62) * g((u - 296) / 61)
        oblique = y - 1351 - (0.6 + 0.25 * high) * (u - 155) + 0.0018 * (u - 155) ** 2
        fold = (
            8 * g((oblique - 35) / 21)
            - 4 * g((oblique - 10) / 17)
            + 5 * g((oblique + 12) / 20)
            - 3 * g((oblique + 36) / 16)
        ) * g((u - 207) / 85)
        front = ramp((z - 7) / 53)
        back = ramp((9 - z) / 49)
        # 后过肩下方的两道褶沿背部向下放量。
        path = u - 106 + 0.12 * (1434 - y) + 4 * np.sin(y * 0.029 + np.sign(x))
        pleat = (
            (6 * g(path / 12) - 4 * g((path - 14) / 10))
            * ramp((1433 - y) / 37)
            * g((y - 1363) / 160)
        )
        dz = (front - back) * 1.48 * fold - back * (
            pleat + 4 * g((u - 98) / 57) * g((y - 1396) / 53)
        )
        # 卷口上方由弯肘挤出几道错开的短褶。
        radial = p[:, 0] * 1000
        elbow = g((p[:, 1] * 1000 - 1201) / 69) * ramp((abs(radial) - 170) / 30)
        wave = (
            elbow * np.sin((p[:, 1] * 1000 + z * 0.33 + 0.32 * abs(radial)) * 0.125) * 4
        )
        dz += wave * (front - back) + (front - back) * 4.8 * g((u - 278) / 81) * g(
            (oblique - 26) / 22
        )
        dy += wave * (abs(radial) - 227) / 85
        dy -= 2.6 * g((oblique - 32) / 18) * g((u - 224) / 96)
        v += np.column_stack((dx * np.sign(x), dy, dz)) * (force * 0.001)
        d = np.linalg.solve(m[:, :3, :3], (v - xyz)[:, :, None])[:, :, 0]
        key = ob.shape_key_add(name=name, from_mix=False)
        key.data.foreach_set(
            "co", ((p + d)[:, [0, 2, 1]] * [1, -1, 1]).astype(np.float32).ravel()
        )


def linen_reach(ob):
    """在前伸后的空间安排斜褶，反算为左右两个独立的纸样位移。"""
    source = json.loads(Path(__file__).with_name("sample.json").read_text())["Reach"]
    names = [group.name for group in ob.vertex_groups]
    matrices = [np.array(source.get(name, np.eye(4))).reshape(4, 4).T for name in names]
    m = np.array(
        [sum(matrices[b.group] * b.weight for b in v.groups) for v in ob.data.vertices]
    )

    def pleat(d, w):
        return g(d / w) - 0.64 * g((d - 1.55 * w) / (1.28 * w))

    for s, side in [(1, "L"), (-1, "R")]:
        key = ob.data.shape_keys.key_blocks["Reach" + side]
        p = np.array([v.co[:] for v in key.data])[:, [0, 2, 1]] * [1, 1, -1]
        x, y, z = (np.einsum("ijk,ik->ij", m[:, :3, :3], p) + m[:, :3, 3]).T * 1000
        u = x * s
        # 袖山前倾，褶根在上臂内侧，逐渐向背部扇开。
        sleeve = ramp((u - 175) / 48) * ramp((p[:, 1] * 1000 - 1158) / 39)
        fan = sleeve * (
            10
            * g((z - 82) / 77)
            * pleat(y - 1392 - 0.17 * z - 0.0019 * (z - 71) ** 2, 11)
            + 11
            * g((z - 141) / 85)
            * pleat(y - 1338 - 0.23 * z - 0.0015 * (z - 110) ** 2, 13)
            + 9
            * g((z - 189) / 77)
            * pleat(y - 1266 - 0.41 * z - 0.0017 * (z - 118) ** 2, 14)
            + 10 * g((y - 1324) / 51) * pleat(z - 256 - 0.68 * (y - 1320), 9)
            + 5 * g((y - 1334) / 37) * pleat(z - 270 - 0.12 * (y - 1320), 7)
        )
        # 前臂离开身体，后片向腋前点斜拉，侧缝附近保留长褶。
        seam = (
            ramp((u - 75) / 66)
            * ramp((189 - u) / 28)
            * ramp((1345 - y) / 65)
            * ramp((y - 925) / 83)
        )
        arc = y - 1163 - 1.23 * z + 0.0018 * z * z
        pull = seam * (
            11 * pleat(arc, 21)
            + 7 * pleat(arc + 102 - 0.53 * z, 15)
            - 4 * g((arc - 64) / 25)
        )
        drop = sleeve * g((z - 86) / 98) * g((y - 1361) / 50)
        v = np.column_stack(
            (s * (fan + pull), -12 * drop + 0.19 * fan, pull * (z - 14) / 137)
        )
        # 前伸后，后腋点仍由躯干托住。袖底向肘部放出斜弧，袖山包住三角肌。
        # 袖底与肩线各自受力，不能沿手臂轴整体下移。
        cap = ramp((u - 125) / 57) * ramp((p[:, 1] * 1000 - 1150) / 64)
        under = ramp((1431 - 0.42 * z - y) / 68)
        crest = ramp((y - 1376 + 0.48 * z) / 85)
        v[:, 1] += cap * (
            under
            * (4 * g((z + 6) / 72) - 35 * g((z - 138) / 102) - 9 * g((z - 219) / 58))
            + crest
            * (12 * g((z - 60) / 83) - 17 * g((z - 170) / 61) - 10 * g((z - 227) / 50))
        )
        v[:, 0] += (
            s
            * cap
            * (
                5 * g((y - 1442) / 84) * g((z - 48) / 72)
                + 7 * g((z - 185) / 67) * under
            )
        )
        v[:, 2] -= cap * 3 * g((y - 1440) / 88) * g((z - 26) / 80)
        # 卷边和胸前辅料各自有独立的缝线，端点不参与塑形。
        d = np.linalg.solve(m[:, :3, :3], v[:, :, None])[:, :, 0]
        q = p + d * 0.001
        key.data.foreach_set(
            "co", (q[:, [0, 2, 1]] * [1, -1, 1]).astype(np.float32).ravel()
        )
