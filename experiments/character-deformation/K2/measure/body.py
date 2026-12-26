"""K 实验自动测量。只取原始蒙皮体表，截面沿相交边连通，不用凸包代替。"""

import os

os.environ["OPENBLAS_NUM_THREADS"] = "1"
from pathlib import Path
import json, sys, numpy as np

P = Path(__file__).resolve().parent
MODELS = ("K0", "K2")
R = P.parent


def unit(v):
    return v / np.linalg.norm(v)


def norm(v):
    return np.linalg.norm(v, axis=-1)


def length(a, b):
    return float(norm(a - b))


def save(p, obj):
    def serial(x):
        if isinstance(x, np.ndarray):
            return np.round(x, 4).tolist()
        if isinstance(x, np.generic):
            return x.item()
        raise TypeError(x)

    p.write_text(
        json.dumps(obj, ensure_ascii=False, indent=2, default=serial, allow_nan=False), encoding="utf8"
    )


def loops(v, f, c, axis, indices=False):
    # 以端点编号构造穿越边的键。沿每个三角面的两条穿越边追踪独立闭环。
    d = (v - c) @ axis
    d[abs(d) < 1e-8] = 1e-8
    h = d > 0
    use = (h[f[:, 0]] != h[f[:, 1]]) | (h[f[:, 0]] != h[f[:, 2]])
    ff = f[use].astype(np.int64)
    other = ff[:, [1, 2, 0]]
    ii, jj = np.nonzero(h[ff] != h[other])
    a = ff[ii, jj]
    b = other[ii, jj]
    a, b = np.minimum(a, b), np.maximum(a, b)
    keys = a * len(v) + b
    coord = v[a] + (d[a] / (d[a] - d[b]))[:, None] * (v[b] - v[a])
    pts = dict(zip(keys.tolist(), coord))
    adj = {}
    for l, r in keys.reshape(-1, 2).tolist():
        adj.setdefault(l, []).append(r)
        adj.setdefault(r, []).append(l)
    while adj:
        start = next(iter(adj))
        t = start
        ring = []
        closed = False
        while t in adj:
            ring.append(t if indices else pts[t])
            nxt = adj.pop(t)
            if start in nxt and len(ring) > 2:
                closed = True
                break
            t = next((k for k in nxt if k in adj), None)
        if closed and len(ring) > 3:
            yield np.asarray(ring)


def ring(v, f, c, axis):
    r = list(loops(v, f, c, unit(axis)))
    if not r:
        raise ValueError(("无闭环", c, axis))

    # 优先选择包围关节轴心的环。未包住轴心时以最近的截环中心为准。
    def distance(a):
        return norm((a.max(0) + a.min(0)) * 0.5 - c)

    a = min(r, key=distance)
    return a, float(norm(a - np.roll(a, 1, 0)).sum())


def aliases(gnm):
    d = {"neck": "neck" if gnm else "neck_01", "pelvis": "hips" if gnm else "pelvis", "head": "head"}
    for side in ("left", "right"):
        s = side[0]
        for a, b in dict(
            shoulder="clavicle",
            arm="upperarm",
            elbow="lowerarm",
            hand="hand",
            leg="thigh",
            knee="calf",
            foot="foot",
            toe_base="ball",
            hand_index_1="index_01",
            hand_pinky_1="pinky_01",
            hand_middle_1="middle_01",
            hand_middle_3="middle_03",
            eye="FACIAL_" + s.upper() + "_Eye",
        ).items():
            key = side + "_" + a
            d[key] = key if gnm else b if a == "eye" else b + "_" + s
    return d


def geometry(path, extra=None):
    with np.load(path) as z:
        q = {k: z[k] for k in ("v", "f", "names", "joints", "native") if k in z}
    if extra:
        with np.load(extra) as a:
            q.update({k: a[k] for k in ("v", "joints")})
    v = np.asarray(q["v"], float) * 1000
    f = np.asarray(q["f"], np.int32)
    j = dict(zip(q["names"].astype(str), np.asarray(q["joints"], float) * 1000))
    gnm = "left_arm" in j
    if "native" in q:
        ids, idx = np.unique(q["native"], return_index=True)
        assert np.array_equal(ids, np.arange(len(ids)))
        v = v[idx]
        f = q["native"][f].astype(np.int32)
    if gnm:
        with np.load(R / "data/groups.npz") as g:
            skin = g["skin"]
        m = np.zeros(len(v), bool)
        m[skin] = True
        f = f[m[f].all(1)]
    d = aliases(gnm)
    joints = {a: j[b] for a, b in d.items()}
    return v, f, joints, d


def body(path, code, extra=None):
    if code not in MODELS:
        raise ValueError(f"只复测 K0 和 K2，收到 {code}")
    v, f, j, d = geometry(path, extra)
    skin = v[np.unique(f)]
    x, y, z = skin.T
    floor = y.min()
    h = y.max() - floor
    scale = h / 1850
    top = skin[y.argmax()]
    metrics = {}
    units = {}
    labels = {}
    marks = {"crown": top}
    sections = {}

    def add(k, label, val, u="mm"):
        metrics[k] = round(float(val), 3)
        units[k] = u
        labels[k] = label

    def remember(k, a, c, axis):
        sections[k] = dict(center=c, normal=unit(axis), contour=a)

    def horiz(k, Y):
        c = np.array([0.0, Y, 0.0])
        axis = np.array([0.0, 1.0, 0.0])
        a, L = ring(v, f, c, axis)
        remember(k, a, c, axis)
        return a, L

    add("height", "赤足身高", h)
    # 使用鼻尖和眼球作深度基准，避开后颈、舌与牙齿。
    eyes = (j["left_eye"] + j["right_eye"]) / 2
    head = skin[(y > floor + 1640 * scale) & (y <= top[1])]
    chin = skin[
        (abs(x) < 15 * scale)
        & (y > top[1] - 270 * scale)
        & (y < eyes[1] - 44 * scale)
        & (z > eyes[2] - 8.5 * scale)
    ]
    chin = chin[chin[:, 1].argmin()]
    marks["chin"] = chin
    hh = top[1] - chin[1]
    add("head_height", "头高", hh)
    add("head_width", "头宽（含耳）", np.ptp(head[:, 0]))
    add("head_depth", "头深（含鼻）", np.ptp(head[:, 2]))
    add("head_ratio", "头身比", h / hh, "头")
    add("neck_length", "颈段骨长", length(j["neck"], j["head"]))
    neck_y = min(floor + 1605 * scale, chin[1] - 7 * scale)
    add("neck_circ", "颈围", horiz("neck", neck_y)[1])
    add("shoulder_joint_width", "两肩关节间距", j["left_arm"][0] - j["right_arm"][0])
    add("clavicle_width", "左右锁骨内端距", j["left_shoulder"][0] - j["right_shoulder"][0])
    add("hip_joint_width", "两髋关节间距", j["left_leg"][0] - j["right_leg"][0])
    add(
        "trunk_length",
        "肩髋垂距",
        np.mean([j[side + "_arm"][1] - j[side + "_leg"][1] for side in ("left", "right")]),
    )
    add(
        "thorax_height",
        "胸廓高度（锁骨至自然腰）",
        np.mean([j[t + "_shoulder"][1] for t in ("left", "right")]) - floor - 1188 * scale,
    )
    # 追踪与 J1 相同的水平面；若腋窝融合，保留并标注，另测更低的统一胸下缘。
    for k, cn, y0 in [
        ("chest", "胸", 1374),
        ("low_chest", "胸下缘", 1340),
        ("waist", "腰", 1188),
        ("pelvis", "骨盆", 1030),
    ]:
        a, L = horiz(k, floor + y0 * scale)
        add(k + "_circ", cn + "围", L)
        add(k + "_width", cn + "宽", np.ptp(a[:, 0]))
        add(k + "_depth", cn + "厚", np.ptp(a[:, 2]))
    region = skin[(y > floor + 945 * scale) & (y < floor + 1080 * scale) & (abs(x) < 185 * scale)]
    butt = region[region[:, 2].argmin()]
    marks["butt"] = butt
    a, L = horiz("hips", butt[1])
    add("hip_circ", "臀围", L)
    add("hip_width", "臀宽", np.ptp(a[:, 0]))
    for side, sign, cn in [("left", 1, "左"), ("right", -1, "右")]:

        def J(k):
            return j[side + "_" + k]

        def put(k, label, val, u="mm"):
            add(side + "_" + k, cn + label, val, u)

        arm = J("arm")
        elbow = J("elbow")
        hand = J("hand")
        leg = J("leg")
        knee = J("knee")
        foot = J("foot")
        along = (skin - arm) @ unit(elbow - arm)
        zone = skin[(norm(skin - arm) < 135 * scale) & (along >= -60 * scale) & (along <= 90 * scale)]
        marks[side + "_deltoid"] = zone[(sign * zone[:, 0]).argmax()]

        # 肩峰为上臂关节向上投射的浅表肩顶，取约 9 mm 的横向采样带。
        def summit(a):
            w = skin[
                (abs(sign * x - a) < 4.5 * scale)
                & (y > arm[1])
                & (y < floor + 1600 * scale)
                & (abs(z - arm[2]) < 90 * scale)
            ]
            return w[w[:, 1].argmax()]

        outer = summit(abs(arm[0]) + 4 * scale)
        inner = summit(86 * scale)
        marks[side + "_acromion"] = outer
        marks[side + "_neck_base"] = inner
        put(
            "shoulder_slope",
            "肩斜角",
            np.degrees(np.arctan2(inner[1] - outer[1], abs(outer[0] - inner[0]))),
            "°",
        )
        put("clavicle_y", "锁骨内端高度", J("shoulder")[1] - floor)
        put("clavicle_length", "锁骨关节跨度", length(J("shoulder"), arm))
        put("upper_arm_length", "肩至肘", length(arm, elbow))
        put("forearm_length", "肘至腕", length(elbow, hand))
        put("thigh_length", "大腿长", length(leg, knee))
        put("calf_length", "小腿长", length(knee, foot))
        candidates = skin[(sign * x > sign * hand[0] - 100 * scale) & (norm(skin - hand) < 230 * scale)]
        hand_dir = unit(J("hand_middle_1") - hand)
        middle = J("hand_middle_3")
        region = candidates[norm(candidates - middle) < 42 * scale]
        tip = region[norm(region - hand).argmax()]
        marks[side + "_middle_tip"] = tip
        put("hand_length", "手长（腕至中指端）", length(hand, tip))
        palm_dir = J("hand_index_1") - J("hand_pinky_1")
        palm_dir = unit(palm_dir)
        hand_dir = unit(hand_dir - (palm_dir @ hand_dir) * palm_dir)
        c = 0.5 * (J("hand_index_1") + J("hand_pinky_1"))
        a, _ = ring(v, f, c, hand_dir)
        put("palm_width", "掌宽", np.ptp(a @ palm_dir))
        remember(side + "_palm", a, c, hand_dir)
        feet = skin[(sign * x > 0) & (y < floor + 120 * scale)]
        axis = J("toe_base") - foot
        axis[1] = 0.0
        axis = unit(axis)
        marks[side + "_longest_toe"] = feet[(feet @ axis).argmax()]
        marks[side + "_heel"] = feet[(feet @ axis).argmin()]
        put("foot_length", "足长", np.ptp(feet @ axis))
        for k, lab, p, q, lo, hi, how in [
            ("upper_arm", "上臂", arm, elbow, 40, 40, max),
            ("forearm", "前臂", elbow, hand, 15, 45, max),
            ("wrist", "腕", elbow, hand, 68, 96, min),
            ("thigh", "大腿", leg, knee, 25, 25, max),
            ("calf", "小腿", knee, foot, 18, 55, max),
            ("ankle", "踝", knee, foot, 65, 95, min),
        ]:
            axis = unit(q - p)
            records = []
            # 只限制参与相交测试的三角面范围，不裁切截环本身。
            proj = (v - p) @ axis / length(p, q)
            sf = f[(proj[f].min(1) < hi * 0.01 + 1e-7) & (proj[f].max(1) > lo * 0.01 - 1e-7)]
            for loc in range(lo, hi + 1):
                c = p + (q - p) * loc * 0.01
                a, L = ring(v, sf, c, axis)
                records.append((L, loc, c, a))
            L, loc, c, a = how(records, key=lambda r: r[0])
            put(k + "_circ", lab + "围", L)
            remember(side + "_" + k, a, c, axis)
            sections[side + "_" + k].update(fraction=loc / 100)
    add("acromion_width", "肩峰宽（浅表估计）", marks["left_acromion"][0] - marks["right_acromion"][0])
    add("deltoid_width", "三角肌外宽", marks["left_deltoid"][0] - marks["right_deltoid"][0])
    result = dict(
        version=code,
        pose="rest" if extra else "A",
        coordinates="X 人物左，Y 向上，Z 正前，毫米",
        metrics=metrics,
        labels=labels,
        units=units,
        joints=j,
        alias=d,
        landmarks=marks,
    )
    suffix = "-rest" if extra else ""
    save(P / (code + suffix + ".json"), result)
    save(P / (code + suffix + "-sections.json"), sections)
    return result


if __name__ == "__main__":
    for code in sys.argv[1:] or MODELS:
        path = R / "k0/base.npz" if code == "K0" else R / ("data/" + code + ".npz")
        extra = R / "k0/rest.npz" if code == "K0" else R / ("data/" + code + "-rest.npz")
        out = body(path, code)
        print(code, out["metrics"])
        if extra.exists():
            print(code, "rest", body(path, code, extra)["metrics"])
