"""绑定空间的可撤销区域增量。全部单位先换成毫米，最后转米。"""

from bake import expressions, pose_frame, verify_archive
from poses import load, model, np, save, unit
from scipy.sparse import csr_matrix


def build(gnm):
    # 共享求解结果只含身份和独立头目标。原生 A 姿与关节在内存中求值。
    transfer = load("data/transfer.npz")
    i = transfer["identity"]
    raw = gnm(identity=i)
    joints = gnm.joint_positions_bind_pose(i)
    base, _ = pose_frame(gnm, i, joints, np.zeros_like(raw), "base", expressions(gnm, raw)["rest"])
    js = dict(zip(gnm.joint_names, base["joints"] * 1000))
    g = load("data/groups.npz")
    v = raw * 1000
    target = transfer["target"] * 1000
    t = target - v
    f = gnm.triangles
    x, y, z = v.T
    u = abs(x)
    s = np.sign(x)


    def smooth(x, a, b):
        w = np.clip((x - a) / (b - a), 0, 1)
        return w * w * (3 - 2 * w)


    def gaussian(a, b, c, dx, dy, dz):
        return np.exp(-(((u - a) / dx) ** 2) - ((y - b) / dy) ** 2 - ((z - c) / dz) ** 2)


    def col(a=0, b=0, c=0):
        return np.column_stack((a + x * 0, b + x * 0, c + x * 0))


    # 头部边界向内扩散，确保缝上增量为零。
    e = np.vstack([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]])
    I, J = e.T
    m = csr_matrix((np.ones(len(e)), (I, J)), shape=(len(v), len(v)))
    m = m + m.T
    m = m.multiply(1 / np.maximum(m.sum(1).A, 1)).tocsr()
    mask = np.isin(np.arange(len(v)), g["head"]).astype(float)
    for _ in range(6):
        mask *= np.clip(m @ mask, 0, 1)
    w = smooth(y, 1550, 1648) * smooth(y, 1847, 1802) * mask
    w = np.maximum(w, mask * smooth(z, 20, 100) * smooth(y, 1570, 1620) * smooth(y, 1847, 1802))
    w = np.minimum(w, 1)
    # 正侧面颏下轮廓、耳位和眶骨分别回归到联合中性头。分区和为一，避免重复位移。
    eye = gaussian(33, 1745, 124, 39, 28, 42)
    jaw = smooth(y, 1712, 1665)
    ear = gaussian(82, 1717, 30, 27, 46, 38)
    deltas = {
        "C01 Jaw and throat": t * (w * jaw * 0.97)[:, None],
        "C02 Eyes and bridge": t * (w * (1 - jaw) * eye)[:, None],
        "C03 Ear and temple": t * (w * (1 - jaw) * (1 - eye) * ear * 0.9)[:, None],
        "C04 Midface and skull": t * (w * (1 - jaw) * (1 - eye) * (1 - ear) * 0.94)[:, None],
    }
    # 以眼球中心为枢轴，外眦向上，扩大眼裂长度，去掉中面局部凸起。
    eye = gaussian(32, 1745, 123, 29, 21, 32)
    deltas["C05 Canthus"] = col(s * (u - 32) * eye * 0.15, eye * ((u - 32) * 0.115 - 0.25), eye * 0.25)
    deltas["C06 Nasal dorsum"] = col(
        -s * gaussian(16, 1705, 144, 11, 13, 13) * 1.38,
        0,
        1.55 * gaussian(0, 1727, 145, 10, 18, 20) - 1.62 * gaussian(33, 1710, 124, 23, 26, 26),
    )
    # 口角微提，降低唇中央的压平感。
    deltas["C07 Lips"] = col(
        -s * gaussian(24, 1674, 138, 15, 14, 18) * 0.95,
        0.67 * gaussian(25, 1674, 136, 12, 10, 17),
        gaussian(0, 1674, 150, 22, 12, 10) * 1.46,
    )
    deltas["C08 Jaw contour"] = col(
        -s * gaussian(51, 1656, 68, 32, 32, 55) * 2.45,
        0.7 * gaussian(40, 1651, 90, 25, 23, 40),
        -gaussian(0, 1632, 140, 25, 21, 16) * 1.75,
    )
    deltas["C08 Chin length"] = col(
        0, -4.5 * smooth(y, 1710, 1640) * smooth(z, 0.0, 95) * smooth(y, 1540, 1630), 0
    )
    deltas["C09 Neck"] = col(
        -s * gaussian(50, 1592, 25, 22, 45, 60) * 2.05, 0, -gaussian(0, 1601, 74, 48, 40, 30) * 3.0
    )
    deltas["C10 Shoulder chest"] = col(
        2.7 * s * gaussian(230, 1466, 0, 45, 55, 83),
        0,
        gaussian(92, 1378, 117, 75, 48, 40) * 3.8 - 1.85 * gaussian(70, 1480, 74, 68, 14, 40),
    )
    deltas["C11 Waist pelvis"] = col(
        2.4 * s * gaussian(142, 1009, 0, 57, 101, 109),
        0,
        -5.8 * gaussian(79, 983, -108, 91, 87, 50) + 1.2 * gaussian(0, 1165, 114, 90, 90, 46),
    )
    # 围绕大腿轴略收横截面，向掌宽方向补回虎口和掌缘。
    a = np.zeros_like(v)
    for side, sign in [("left", 1), ("right", -1)]:
        A, B = js[side + "_leg"], js[side + "_knee"]
        axis = unit(B - A)
        radial = v - A - np.outer((v - A) @ axis, axis)
        a -= (
            radial * (0.033 * smooth(x * sign, -1, 52) * smooth(y, 531, 730) * smooth(y, 957, 848))[:, None]
        )
        ids = g[side + "_hand"]
        center = js[side + "_hand_middle_1"]
        axis = unit(js[side + "_hand_index_1"] - js[side + "_hand_pinky_1"])
        a[ids] += np.outer(
            ((v[ids] - center) @ axis)
            * 0.061
            * smooth(np.linalg.norm(v[ids] - js[side + "_hand"], axis=1), 5, 65),
            axis,
        )
    deltas["C12 Thigh and hand"] = a
    out = {
        k: dict(
            peak_mm=np.linalg.norm(d, axis=1).max(),
            count_gt_0p1=int((np.linalg.norm(d, axis=1) > 0.1).sum()),
        )
        for k, d in deltas.items()
    }
    for key in ["hockey_mask", "chin_region", "nose_region", "ears", "upper_lip", "left_orbital_region"]:
        ids = g[key]
        out[key] = [
            np.sqrt(np.mean(np.sum((target[ids] - p[ids]) ** 2, axis=1)))
            for p in (v, v + sum(deltas.values()))
        ]
    return {k: np.float32(d * 0.001) for k, d in deltas.items()}, out


if __name__ == "__main__":
    import argparse

    parser = argparse.ArgumentParser(description="求 K2 可撤销的绑定空间增量")
    parser.add_argument("--check", action="store_true", help="只读复算并与现有各组增量比较")
    args = parser.parse_args()
    delta, report = build(model())
    if args.check:
        verify_archive("data/sculpt.npz", delta)
        print(f"K2 · {len(delta)} 组增量通过只读复核")
    else:
        np.savez("data/sculpt.npz", **delta)
        save("checks/sculpt.json", report)
        print(report)
