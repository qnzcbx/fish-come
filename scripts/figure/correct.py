"""对白模的腋前襞、腹股沟与膝窝做姿势空间矫正，回写绑定空间。"""

import json
from pathlib import Path
import numpy as np


def correct_skin(ob):
    source = json.loads(Path(__file__).with_name("sample.json").read_text())
    verts = ob.data.vertices
    p = np.array([v.co[:] for v in verts])[:, [0, 2, 1]] * [1, 1, -1]
    edges = np.array([e.vertices[:] for e in ob.data.edges])
    a, b = np.vstack((edges, edges[:, ::-1])).T
    names = [g.name for g in ob.vertex_groups]
    ob.shape_key_add(name="Basis")
    for pose in [
        "Reach",
        "Raise45",
        "Raise",
        "Raise120",
        "Seated",
        "Grip",
        "Flex",
        "Check",
    ]:
        matrices = {k: np.array(w).reshape(4, 4).T for k, w in source[pose].items()}
        identity = np.eye(4)
        m = np.array(
            [
                sum(g.weight * matrices.get(names[g.group], identity) for g in v.groups)
                for v in verts
            ]
        )
        xyz = np.einsum("ijk,ik->ij", m[:, :3, :3], p) + m[:, :3, 3]
        x, y, z = xyz.T * 1000
        u = abs(x)
        if pose == "Reach":
            region = (
                ((u - 153) / 50) ** 2 + ((y - 1414) / 56) ** 2 + ((z - 75) / 57) ** 2
            )
            region = np.minimum(
                region,
                ((u - 194) / 58) ** 2 + ((y - 1480) / 56) ** 2 + ((z - 92) / 74) ** 2,
            )
            region = np.minimum(
                region,
                ((u - 190) / 61) ** 2 + ((y - 1455) / 62) ** 2 + ((z - 135) / 82) ** 2,
            )
            # 保留外侧肘尖，只在肌腱内侧沿两骨间的短弧重新分配边距。
            inner = (
                ((u - 193) / 39) ** 2 + ((y - 1342) / 35) ** 2 + ((z - 275) / 66) ** 2
            )
            region = np.minimum(region, inner)
            steps = 29
        elif pose in ("Flex", "Check"):
            # 以内侧肘窝为主，在弯曲后的表面消除折回，保留肘尖的骨性凸起。
            width = p[:, 0] * 1000 if pose == "Check" else abs(p[:, 0]) * 1000
            radius = ((p[:, 1] * 1000 - 1170) / 76) ** 2
            region = (
                radius
                + np.maximum(0, (174 - width) / 18) ** 2
                + np.maximum(0, (4 - 1000 * p[:, 2]) / 57) ** 2
            )
            steps = 7 if pose == "Flex" else 10
        elif pose.startswith("Raise"):
            region = (
                ((u - 192) / 120) ** 2 + ((y - 1500) / 67) ** 2 + ((z - 11) / 130) ** 2
            )
            # 抬臂时后束下缘被肱骨带动，沿三头肌方向展开局部折回。
            region = np.minimum(
                region,
                ((u - 247) / 72) ** 2 + ((y - 1440) / 49) ** 2 + ((z + 37) / 46) ** 2,
            )
            steps = 42 if pose == "Raise120" else 23
        elif pose == "Grip":
            # 斜握竿柄时三处指节内弯的局部折痕，避免改变指腹接触。
            region = np.minimum.reduce(
                [
                    ((x - cx) ** 2 + (y - cy) ** 2 + (z - cz) ** 2) / r**2
                    for cx, cy, cz, r in [
                        (-141, 821, 549, 8),
                        (-167, 788, 517, 7),
                        (-171, 861, 507, 6),
                    ]
                ]
            )
            steps = 8
        else:
            hip = ((u - 95) / 86) ** 2 + ((y - 572) / 94) ** 2 + ((z - 106) / 85) ** 2
            knee = ((u - 191) / 68) ** 2 + ((y - 460) / 50) ** 2 + ((z - 369) / 65) ** 2
            region = np.minimum(hip, knee)
            steps = 30
        # 仅在关节处扩散，让凹褶压缩后仍能展开。衣物和骨骼不参与。
        f = np.clip(1.18 - region * 0.58, 0, 1)
        f = 0.74 * f * f * (3 - 2 * f)
        active = f[a] > 0
        i, j = a[active], b[active]
        deg = np.bincount(i, minlength=len(x)).clip(min=1)
        v = xyz.copy()
        for _ in range(steps):
            mean = np.stack(
                [np.bincount(i, weights=c[j], minlength=len(x)) / deg for c in v.T],
                axis=1,
            )
            v += (mean - v) * f[:, None]
        if pose.startswith("Raise"):
            from abduction_keys import shape_body

            shape_body(v, pose)
        if pose == "Reach":
            # 肱骨前举后，三角肌包向前束，后腋襞到肩胛下角沿肋骨前移。
            from abduction_keys import g, ramp

            cap = g((u - 193) / 54) * g((y - 1474) / 50)
            v[:, 1] += 0.001 * (
                5 * cap * g((z - 40) / 42) - 9 * cap * g((z - 125) / 43)
            )
            v[:, 2] += 0.001 * (
                5 * g((u - 140) / 48) * g((y - 1420) / 88) * ramp(-z / 54) + 4 * cap
            )
            # 胸大肌下束向肱骨内侧展开，肩峰至肱二头肌保持长弧。
            fold = g((u - 146) / 34) * g((y - 1408) / 54) * g((z - 99) / 47)
            v[:, 2] += 0.012 * fold
            v[:, 0] += np.sign(x) * (
                0.004 * fold
                + 0.004 * g((u - 217) / 37) * g((z - 129) / 88) * g((y - 1438) / 66)
            )
            v[:, 1] += (
                0.009 * g((u - 187) / 60) * g((y - 1444) / 50) * g((z - 146) / 36)
            )
            # 肩头下侧连到后腋襞，肱三头肌沿肱骨长轴前下行。
            # 肩峰向肱骨头包覆，前束在止点处退净，不延伸成平直的上缘。
            outer = (
                ramp((u - 121) / 58)
                * ramp((p[:, 1] * 1000 - 1110) / 100)
                * ramp((y - 1210) / 80)
            )
            underside = ramp((1422 - 0.46 * z - y) / 61)
            shoulder = outer * g((z - 38) / 74) * g((y - 1452) / 68)
            v[:, 0] += (
                np.sign(x)
                * 0.001
                * (10 * shoulder + 4 * outer * g((z - 177) / 64) * g((y - 1364) / 42))
            )
            v[:, 1] += (
                0.001
                * outer
                * (
                    underside
                    * (
                        8 * g((z - 20) / 69)
                        - 14 * g((z - 147) / 87)
                        - 4 * g((z - 216) / 57)
                    )
                    + ramp((y - 1400 + 0.52 * z) / 69)
                    * (
                        5 * g((z - 52) / 53)
                        - 9 * g((z - 139) / 48)
                        - 11 * g((z - 230) / 66)
                    )
                )
            )
            v[:, 2] -= 0.009 * shoulder
            # 肘窝弯曲内缘从二头肌腱逐渐过渡到桡侧，不在关节轴处跳变。
            v[:, 1] += (
                0.001
                * g((u - 195) / 51)
                * ramp((y - 1296) / 40)
                * (
                    6.8 * g((z - 276) / 23)
                    + 4.5 * g((z - 302) / 21)
                    - 2.6 * g((z - 247) / 24)
                )
            )
        if pose == "Seated":
            # 将折回的前髋表面展开成圆弧，弧长由绑定状态腰线到大腿的纵向距离决定。
            w, h, d = p.T * 1000
            w = abs(w)
            scale = (
                np.clip((d - 28) / 38, 0, 1)
                * np.clip((160 - w) / 32, 0, 1)
                * np.clip((140 - abs(h - 938)) / 76, 0, 1)
            )
            scale = scale * scale * (3 - 2 * scale)
            nodes = [795, 839, 875, 901, 929, 950, 968, 990, 1012, 1050, 1080]
            arc_y = np.interp(
                h, nodes, [623, 610, 599, 594, 591, 591, 593, 599, 610, 630, 650]
            )
            arc_z = np.interp(
                h, nodes, [199, 164, 146, 137, 130, 126, 124, 123, 124, 130, 137]
            )
            v[:, 1] += scale * (arc_y / 1000 - v[:, 1])
            v[:, 2] += scale * ((arc_z - 0.35 * (w - 70)) / 1000 - v[:, 2])
        delta = np.linalg.solve(m[:, :3, :3], (v - xyz)[:, :, None])[:, :, 0]
        if pose == "Reach":
            # 前伸键只能覆盖胸肩和上臂，不能将未采样的手指或腰胯当成腋下点。
            delta *= np.clip((p[:, 1:2] - 1.086) / 0.05, 0, 1)
            assert not np.any(delta[p[:, 1] < 1.086])
        for side in ["L", "R"] if pose == "Reach" else [""]:
            key = ob.shape_key_add(name=pose + side, from_mix=False)
            mask = (x > 0 if side == "L" else x < 0) if side else np.ones_like(x)
            q = p + delta * mask[:, None]
            key.data.foreach_set(
                "co", (q[:, [0, 2, 1]] * [1, -1, 1]).astype(np.float32).ravel()
            )
    # 两侧独立，按肱骨与前臂的实测夹角驱动。屈肘时肱桡肌沿桡侧滑向肘窝。
    from anatomy import bell, smooth

    x, y, z = p.T * 1000
    for side, sign in [("L", 1), ("R", -1)]:
        front = smooth((z - 6) / 44) * smooth((sign * x - 162) / 31)
        bulge = (
            8 * bell((y - 1133 - 0.12 * (sign * x - 217)) / 23)
            + 4 * bell((y - 1186) / 47)
        ) * front
        q = p.copy()
        q[:, 2] += bulge * 0.001
        key = ob.shape_key_add(name="Radial" + side, from_mix=False)
        key.data.foreach_set(
            "co", (q[:, [0, 2, 1]] * [1, -1, 1]).astype(np.float32).ravel()
        )
    ob.data.update()
