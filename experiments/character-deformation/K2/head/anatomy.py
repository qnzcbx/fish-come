"""K0 与 K2 异拓扑几何对照。标记同机位灰模，再与各自的可见三角面相交，保留面号与重心坐标。"""

from facecheck import *

# 统一正面正交照 828 x 828，3 px/mm。眼角与唇角在皮肤侧，忽略睫毛。
front = {
    "K0": {
        "36": (263, 413),
        "39": (365, 422),
        "42": (463, 422),
        "45": (565, 413),
        "31": (368, 539),
        "35": (459, 539),
        "48": (342, 623),
        "54": (486, 623),
        "33": (414, 559),
        "51": (414, 604),
        "57": (414, 652),
    },
    "K2": {
        "36": (264, 367),
        "39": (359, 378),
        "42": (469, 378),
        "45": (562, 367),
        "31": (368, 500),
        "35": (460, 500),
        "48": (343, 578),
        "54": (485, 578),
        "33": (414, 512),
        "51": (414, 557),
        "57": (414, 604),
    },
}
side = {
    "K0": {"8": (231, 763), "chin": (195, 719)},
    "K2": {"8": (134, 708), "chin": (88, 660)},
}


def cast(model, xy, axis):
    v = model["v"].astype(float) * 1000
    f = model["f"]
    screen = project(v, axis)
    q = screen[f]
    a, b, c = q[:, 0], q[:, 1], q[:, 2]

    def cross(u, w):
        return u[..., 0] * w[..., 1] - u[..., 1] * w[..., 0]

    det = cross(b - a, c - a)
    det[abs(det) < 1e-10] = np.nan
    x = cross(xy - a, c - a) / det
    y = cross(b - a, xy - a) / det
    w = np.stack((1 - x - y, x, y), 1)
    ok = np.flatnonzero((w >= -1e-6).all(1))
    if not len(ok):
        raise ValueError((xy, axis))
    xyz = (v[f[ok]] * w[ok, :, None]).sum(1)
    j = xyz[:, 2 if axis == 0 else 0].argmax()
    i = ok[j]
    return dict(v=xyz[j].tolist(), indices=f[i].tolist(), barycentric=w[i].tolist())


def project(v, axis):
    return np.c_[414 + (v[:, 0] if axis == 0 else 35 - v[:, 2]) * 3, 414 + (1730 - v[:, 1]) * 3]


def get(name):
    m = load(name)
    v = m["v"] * 1000.0
    pts = {}
    for index, xy in front[name].items():
        pts[index] = cast(m, np.asarray(xy), 0)
    # 颏下标志需贴中线；侧面沿轮廓射线会取到外侧，改由中线 2 mm 内邻点给出。
    for index, xy in side[name].items():
        uv = project(v, 1)
        i = np.argmin(np.linalg.norm(uv - xy, axis=1) + np.abs(v[:, 0]) * 3)
        pts[index] = dict(v=v[i].tolist(), indices=[int(i)], barycentric=[1.0])
    for index, i in [
        ("top", v[:, 1].argmax()),
        ("30", np.where(v[:, 1] > 1650, v[:, 2], -np.inf).argmax()),
    ]:
        pts[index] = dict(v=v[i].tolist(), indices=[int(i)], barycentric=[1.0])
    return pts


def ratios(q):
    d = lambda a, b: q[b] - q[a]
    # 统一归一至 41h 正面头顶到颏底 478 px。侧面前突量另用侧面高度。
    return dict(
        outer_eye_span=d("36", "45")[0],
        inner_eye_gap=d("39", "42")[0],
        eye_width=(d("36", "39")[0] + d("42", "45")[0]) * 0.5,
        eye_tilt_up=(d("36", "39")[1] + d("45", "42")[1]) * 0.5,
        alar_width=d("31", "35")[0],
        mouth_width=d("48", "54")[0],
        eyes_to_tip=q["30"][1] - np.mean([q[k][1] for k in ["36", "39", "42", "45"]]),
        tip_to_mouth=np.mean([q[k][1] for k in ["48", "54"]]) - q["30"][1],
        mouth_to_chin=q["8"][1] - np.mean([q[k][1] for k in ["48", "54"]]),
    )


def measure():
    ref = json.loads((HERE / "marks.json").read_text())
    outdict = {}
    for name in ["41h", "41a", "K0", "K2"]:
        if name.startswith("41"):
            uv = {k: np.asarray(a, dtype=float) for k, a in ref[name + "_0"].items()}
            profile = {k: np.asarray(a, dtype=float) for k, a in ref[name + "_2"].items()}
            # 41a 头顶被遮，仅按原像素保留。
            fact = 1.0
            profact = 1.0
            raw = {}
        else:
            raw = get(name)
            points = np.array([x["v"] for x in raw.values()])
            uv = dict(zip(raw, project(points, 0)))
            profile = dict(zip(raw, project(points, 1)))
            fact = 478.0 / (uv["8"][1] - uv["top"][1])
            profact = 473.0 / (profile["8"][1] - profile["top"][1])
        outdict[name] = dict(
            points_mm=raw,
            front={k: p.tolist() for k, p in uv.items()},
            side={k: p.tolist() for k, p in profile.items()},
            px_normalized={k: float(v * fact) for k, v in ratios(uv).items()},
            profile_chin_recession_px=float(profact * (profile["chin"][0] - profile["30"][0])),
        )
        print(
            name,
            {k: round(float(v * fact), 2) for k, v in ratios(uv).items()},
            round(outdict[name]["profile_chin_recession_px"], 2),
        )
    dump("anatomy/points.json", outdict)
    comparison(outdict)


def comparison(outdict):
    names = ("41h", "K0", "K2")
    img = Image.new("RGB", (828 * len(names), 2 * 828 + 138), "#131a1b")
    d = ImageDraw.Draw(img)
    for j, name in enumerate(names):
        d.text(
            (828 * j + 24, 15),
            name + "   " + ["设计图", "原母版", "精修"][j],
            font=font(33, True),
            fill="#b6e3ce",
        )
        for i, mode in enumerate(["front", "side"]):
            original = Image.open(CROPS / f"41h_{2 * i}.png" if j == 0 else out / f"{name}_{i}.jpg")
            d2 = ImageDraw.Draw(original)
            for k, (x, y) in outdict[name][mode].items():
                if k not in (
                    ["36", "39", "42", "45", "31", "35", "48", "54", "33", "30", "8", "top"]
                    if i == 0
                    else ["top", "30", "chin", "8", "54", "45"]
                ):
                    continue
                d2.ellipse((x - 5, y - 5, x + 5, y + 5), fill="#1bab89", outline="#113e35", width=1)
            img.paste(original, (j * 828, 68 + i * 828))
    d.text(
        (24, 1737),
        "参考按原图显示，两组模型使用同一正交相机。测量表另按颅顶至颏底距离等比归一。",
        font=font(29),
        fill="#b6e3ce",
    )
    img.save(out / "compare.jpg", quality=96)


if __name__ == "__main__":
    measure()
