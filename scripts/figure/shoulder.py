"""青年男体肩带。沿胸廓、肩峰、肱骨的不同方向塑形，设计单位为毫米。"""

import bmesh
import numpy as np
from anatomy import bell as g, smooth as ramp


def fit_shirt(ob):
    # 肩缝和袖口随同一组骨位下移，门襟不动。
    for v in ob.data.vertices:
        x, z, y = v.co * 1000
        w = ramp((abs(x) - 66) / 115) * ramp((y - 1030) / 76)
        v.co.z -= 0.013 * w
        v.co.x -= np.sign(x) * 0.003 * w
        # 后片弧度跨过肩胛外缘，在腋下逐渐退净。
        v.co.y += (
            0.001 * ramp(z / 52) * g((abs(x) - 139) / 43) * g((y - 1422) / 96) * 22
        )
        # 后袖窿通过后片斜向放量，肩峰附近减去多余的袖山吃势。
        v.co.y += (
            0.001
            * ramp(z / 48)
            * (
                9 * g((abs(x) - 153) / 32) * g((y - 1380) / 48)
                - 4 * g((abs(x) - 189) / 26) * g((y - 1457) / 59)
            )
        )
        v.co.y -= 0.008 * ramp(-z / 67) * g((abs(x) - 149) / 34) * g((y - 1413) / 79)
        v.co.z -= 0.002 * g((abs(x) - 188) / 26) * g((y - 1510) / 40)
    ob.data.update()


def refine(ob):
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    # 局部加密肩胸而不拆开腋底，增加足够的边环留给骨性起伏。
    selected = [e for e in bm.edges if all(1.273 < v.co.z < 1.557 for v in e.verts)]
    bmesh.ops.subdivide_edges(bm, edges=selected, cuts=1, use_grid_fill=True)
    bm.normal_update()
    layer = bm.verts.layers.deform.active
    for side in ["L", "R"]:
        ob.vertex_groups.new(name="Scapula" + side)
    names = [g.name for g in ob.vertex_groups]
    for v in bm.verts:
        x, m, y = v.co * 1000
        u = abs(x)
        if not 1330 < y < 1556 or u < 18:
            continue
        side = "L" if x > 0 else "R"
        weights = v[layer]
        # 肩胛冈、肩峰与锁骨一起转动。腋底靠肋骨一侧保留胸廓的权重。
        clav = names.index("Clav" + side)
        arm = names.index("Upper" + side)
        thorax = names.index("Thorax")
        amount = (
            0.68 * ramp((y - 1330) / 114) * ramp((1556 - y) / 44) * ramp((u - 18) / 75)
        )
        cap = ramp((u - 134) / 86) * ramp((1520 - y) / 106)
        support = ramp((u - 28) / 127) * ramp((y - 1352) / 118)
        if m > 0:
            support = max(support, 0.57 * ramp((u - 47) / 72) * ramp((y - 1348) / 74))
        wanted = {
            arm: cap,
            clav: (1 - cap) * support,
            thorax: (1 - cap) * (1 - support),
        }
        # 内侧缘跟随胸椎，外侧缘更多跟随肩胛，不能把整个背部带到肱骨上。
        blade = names.index("Scapula" + side)
        share = (
            0.82
            * ramp((m - 3) / 58)
            * ramp((u - 23) / 58)
            * ramp((197 - u) / 58)
            * ramp((1545 - y) / 66)
            * ramp((y - 1328) / 64)
        )
        wanted = {k: w * (1 - share) for k, w in wanted.items()}
        wanted[blade] = share
        amount = max(amount, share)
        mixed = {
            k: weights.get(k, 0) * (1 - amount) + wanted.get(k, 0) * amount
            for k in set(weights.keys()) | set(wanted)
        }
        active = sorted(mixed, key=mixed.get, reverse=True)[:4]
        total = sum(mixed[k] for k in active)
        weights.clear()
        for k in active:
            if mixed[k] > 1e-6:
                weights[k] = mixed[k] / total
    bm.to_mesh(ob.data)
    bm.free()
    ob.data.update()
    verts = ob.data.vertices
    p = np.array([v.co[:] for v in verts])[:, [0, 2, 1]] * [1000, 1000, -1000]
    x, y, z = p.T.copy()
    u = abs(x)
    a = np.sign(x)
    front = ramp((z - 11) / 49)
    back = ramp((10 - z) / 48)
    # 保持头顶高度，把下颌下缘收回。后颈从枕骨一直过渡到第七颈椎。
    head = ramp((y - 1526) / 50)
    dy = head * g((y - 1580) / 91) * 9
    dx = -head * ramp((u - 28) / 39) * 3.9
    dz = -head * (4 * g((y - 1660) / 116) * np.tanh((z - 20) / 75))
    dz -= back * g(u / 43) * (5 * g((y - 1540) / 56) - 3 * g((y - 1610) / 52))
    # 斜方肌前缘向下外展开，锁骨外端保留肩峰的小台阶。
    dy += g((y - 1530) / 71) * (
        5 * g((u - 52) / 37) - 9 * g((u - 120) / 53) + 3 * g((u - 187) / 43)
    )
    dy += 9 * g((y - 1480) / 53) * g((u - 207) / 45)
    dy += 2 * g((u - 158) / 17) * g((y - 1500) / 24)
    # 锁骨内侧圆头、S 形骨干与外端。上窝位于两侧胸锁乳突肌之间。
    c = 1488 + 6 * np.sin((u - 70) / 47) - 3 * g((u - 36) / 23)
    shaft = ramp((u - 6) / 18) * ramp((166 - u) / 41)
    dz += front * (
        shaft
        * (3.6 * g((y - c) / 9) - 2.2 * g((y - c - 13) / 13) - 1 * g((y - c + 14) / 13))
        + 3 * g((u - 17) / 8) * g((y - 1487) / 9)
        - 6 * g(u / 12) * g((y - 1491) / 14)
    )
    tendon = 13 + 0.34 * (y - 1490)
    dz += (
        front
        * (2.25 * g((u - tendon) / 9) - 1.45 * g((u - tendon - 14) / 11))
        * g((y - 1537) / 65)
    )
    # 胸肌靠近胸骨处平缓，沿腋前襞向肱骨汇入，避开原网格的水平硬折。
    pec = ramp((161 - u) / 37) * front
    line = 1320 + 0.0024 * (u - 76) ** 2 + 17 * ramp((u - 100) / 49)
    dz += pec * (
        8 * g((y - 1392) / 69) * g((u - 80) / 72)
        + 5 * g((y - 1328) / 20) * g((u - 78) / 65)
        - 4 * g((y - line) / 12) * g((u - 82) / 77)
        - 3 * g((y - 1355) / 20) * g((u - 73) / 60)
    )
    # 三角肌前束的斜沟与后束。外缘在上臂上三分之一收束，再接入肌腹。
    groove = 145 - 0.50 * (y - 1417)
    dz += front * (
        7 * g((u - 181) / 39) * g((y - 1411) / 68)
        - 7 * g((u - groove) / 13) * g((y - 1443) / 60)
    )
    dz += front * 6 * g((u - 143) / 21) * g((y - 1382) / 40)
    dz -= back * (
        7 * g((u - 181) / 37) * g((y - 1415) / 59)
        - 5 * g((u - 150 + 0.4 * (y - 1420)) / 15) * g((y - 1431) / 60)
    )
    # 肩胛冈、内侧缘和下角，沿着背阔肌接向后腋襞。
    spine = 1439 + 0.34 * u
    dz -= back * (
        4 * g((y - spine) / 13) * g((u - 105) / 59)
        - 1.4 * g((y - spine + 16) / 16) * g((u - 91) / 57)
        - 5 * g((u - 57 + 0.18 * (y - 1415)) / 15) * g((y - 1400) / 76)
        + 6 * g((u - 102) / 41) * g((y - 1370) / 51)
        + 5 * g((u - 144) / 19) * g((y - 1384) / 40)
        - 3 * g(u / 13) * g((y - 1430) / 104)
    )
    # 将腋窝与上臂内侧分开，肱骨外侧的收束略低于前后束。
    arm = ramp((u - 139) / 27) * ramp((y - 1090) / 110)
    outer = ramp((u - 167) / 67)
    dx += arm * (
        outer
        * (-10 * g((y - 1405) / 51) - 14 * g((y - 1351) / 66) - 8 * g((y - 1244) / 68))
        + 4 * g((y - 1380) / 52) * g((u - 162) / 22)
    )
    dy -= g((u - 154) / 38) * g((y - 1392) / 66) * 14
    dz += arm * (
        front
        * (-7 * g((y - 1403) / 28) + 8 * g((y - 1378) / 36) + 3 * g((y - 1288) / 50))
        - back
        * (7 * g((y - 1395) / 45) - 6 * g((y - 1338) / 30) + 4 * g((y - 1303) / 57))
    )
    # 侧面三角肌呈宽卵形，斜行的下缘止于肱骨外侧，腋襞止于上臂内侧。
    dz += arm * (
        front
        * (10 * g((y - 1432) / 56) - 9 * g((y - 1386) / 34) - 8 * g((y - 1325) / 49))
        + back * (5 * g((y - 1398) / 45) - 6 * g((y - 1444) / 47))
    )
    dz -= front * 6 * g((y - 1379) / 43) * g((u - 156) / 19)
    dz -= back * 5 * g((u - 113) / 45) * g((y - 1422) / 36)
    dz += front * pec * (4 * g((y - 1410) / 85) - 6 * g((y - 1358) / 39))
    dx += arm * (
        4 * g((y - 1300) / 47) * outer - 2 * g((y - 1319) / 37) * g((u - 170) / 17)
    )
    # 把三角肌前束的下端拉成长弧，减轻肩头与肱二头肌交界处的横向折面。
    dx += arm * outer * (4 * g((y - 1398) / 34) - 3 * g((y - 1347) / 27))
    edge = 1375 - 0.44 * (u - 172)
    dz += (
        arm
        * front
        * (
            7 * g((y - edge) / 33)
            - 3 * g((y - edge + 32) / 20)
            + 3 * g((y - 1293) / 57)
        )
    )
    dz -= arm * back * (4 * g((y - 1380) / 41) - 4 * g((y - 1344) / 19))
    # 侧面沿后颈向胸椎展开，减弱后脑下方的横沟与肩胛上角的硬突。
    dz -= back * (
        5 * g((y - 1623) / 29) * g(u / 52) + 4 * g((y - 1523) / 62) * g(u / 36)
    )
    dz += back * (
        5 * g((y - 1464) / 32) * g((u - 91) / 56)
        + 5 * g((y - 1400) / 45) * g((u - 86) / 32)
    )
    # 前腋襞由胸大肌下束延伸，上窝左右按锁骨与颈肌的走向收窄。
    dz += front * (
        7 * g((u - 135 - 0.19 * (y - 1408)) / 20) * g((y - 1391) / 45)
        - 5 * g((u - 151 + 0.33 * (y - 1410)) / 13) * g((y - 1425) / 48)
    )
    dz += pec * (
        4 * g((y - 1361) / 42) * g((u - 105) / 45)
        - 3 * g((y - 1324) / 22) * g((u - 68) / 63)
    )
    dy -= 3 * g((u - 188) / 41) * g((y - 1497) / 57)
    dy += 4 * g((u - 112) / 32) * g((y - 1520) / 55)
    p += np.column_stack((dx * a, dy, dz))
    # 胸椎后凸为宽弧，肩胛铺在这道弧上。脊沟、肩胛冈和下角沿不同的斜线起伏。
    depth = -p[:, 2]
    thoracic = 70 + 28 * g((y - 1412) / 124) - 22 * ramp((y - 1465) / 95)
    arc = thoracic - 19 * (u / 140) ** 2
    paraspinal = 2.2 * g((u - 24) / 17) - 4.4 * g(u / 13)
    medial = 60 - 0.18 * (y - 1390)
    plate = 3.5 * g((u - 98) / 41) * g((y - 1417) / 67) - 2.7 * g(
        (u - medial) / 10
    ) * g((y - 1413) / 53)
    ridge = 3.6 * g((y - 1440 - 0.29 * u) / 14) * g((u - 109) / 50)
    low = 2.2 * g((u - 92) / 24) * g((y - 1358) / 28)
    envelope = arc + paraspinal + plate + ridge + low
    coverage = (
        ramp((y - 1190) / 144)
        * ramp((1554 - y) / 73)
        * ramp((166 - u) / 40)
        * ramp((depth - 10) / 48)
    )
    # 保留原表面低幅起伏。后束独立向前收，和背阔肌的外缘相接。
    p[:, 2] += 0.94 * (depth - envelope) * coverage
    p[:, 2] += back * (
        14 * g((u - 180) / 34) * g((y - 1418) / 75)
        + 5 * g((u - 143) / 25) * g((y - 1391) / 69)
    )
    p[:, 2] -= front * (
        10 * g((y - 1375) / 83) * g((u - 87) / 83)
        + 8 * g((u - 179) / 38) * g((y - 1420) / 70)
    )
    # 加密后的表面柔化，保留锁骨和肩胛冈的窄脊。
    edges = np.array([e.vertices[:] for e in ob.data.edges])
    i, j = np.vstack([edges, edges[:, ::-1]]).T
    degree = np.bincount(i, minlength=len(p)).clip(min=1)
    amt = (
        ramp((y - 1200) / 100)
        * ramp((1580 - y) / 52)
        * (0.30 + 0.33 * ramp((u - 119) / 57))
    )
    for _ in range(8):
        mean = np.stack(
            [np.bincount(i, weights=k[j], minlength=len(p)) / degree for k in p.T],
            axis=1,
        )
        p += (mean - p) * amt[:, None] * (1 if _ < 4 else ramp((u - 110) / 43)[:, None])
    verts.foreach_set(
        "co", (p[:, [0, 2, 1]] * [0.001, -0.001, 0.001]).astype(np.float32).ravel()
    )
    ob.data.update()
