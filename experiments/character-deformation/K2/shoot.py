"""实拍清单，每个机位仅创建一次，人物版本无独立相机变换。"""

from studio import *
from look import package, color
from poses import poses, turn
import trimesh


def props(scene, n, p, base):
    def piece(k, obj, co, r, shift):
        v = np.float32(obj.vertices @ r.T + shift)
        scene[k] = dict(v=v, f=obj.faces, rgb=color(v, co))

    def box(k, ext, c, pos, r=np.eye(3)):
        piece(k, trimesh.creation.box(ext), c, r, pos)

    js = dict(zip(base["names"], p["joints"]))
    if n in ["read", "sit", "seewatch"]:
        low = scene["Shorts"]["v"]
        h = low[low[:, 2] < 0.12, 1].min()
        box("Seat", (0.455, 0.04, 0.455), [0.372, 0.314, 0.27], [0, h - 0.019, 0.09])
        for i in (-1, 1):
            for j in (-1, 1):
                box(
                    f"Leg{i}{j}",
                    (0.032, h - 0.04, 0.032),
                    [0.28, 0.255, 0.23],
                    [i * 0.193, h / 2 - 0.02, 0.09 + j * 0.192],
                )
    if n == "read":
        for k in [-1, 1]:
            r = R.from_euler("xz", [-33, k * 8], degrees=True).as_matrix()
            pos = np.array([k * 0.066, 0.855, 0.483])
            box(f"Cover{k}", (0.135, 0.013, 0.185), [0.20, 0.281, 0.304], pos, r)
            box(f"Paper{k}", (0.131, 0.012, 0.178), [0.916, 0.877, 0.788], pos + r[:, 1] * 0.011, r)
    if n in ["watch", "seewatch"]:
        a = js.get("left_hand", js.get("hand_l"))
        b = js.get("left_elbow", js.get("lowerarm_l"))
        d = unit(b - a)
        o = a + d * 0.043
        piece(
            "Band",
            trimesh.creation.cylinder(0.039, 0.022, sections=48),
            [0.16, 0.145, 0.145],
            turn([0, 0, 1], d),
            o,
        )
        face = unit(np.cross(d, [0, 0, 1]))
        for i, c in enumerate(([0.59, 0.585, 0.57], [0.09, 0.121, 0.139])):
            piece(
                "Dial" + str(i),
                trimesh.creation.cylinder(0.023 - 0.003 * i, 0.006, sections=48),
                c,
                turn([0, 0, 1], face),
                o + face * (0.038 + 0.004 * i),
            )


head = [
    "正面",
    "左前 15°",
    "左前 30°",
    "左前 45°",
    "左前 60°",
    "左前 75°",
    "左侧",
    "左后 45°",
    "背面",
    "右后 45°",
    "右侧",
    "右前 75°",
    "右前 60°",
    "右前 45°",
    "右前 30°",
    "右前 15°",
    "正俯",
    "正仰",
    "斜俯",
    "斜仰",
]
angles = [0, 15, 30, 45, 60, 75, 90, 135, 180, -135, -90, -75, -60, -45, -30, -15, 0, 0, 45, 45]
pitch = [0] * 16 + [15, -15, 15, -15]
cams = {}
labels = {}


def shot(
    code,
    label,
    center,
    height,
    yaw=0,
    tilt=0,
    pose="rest",
    mode="hair",
    size=(720, 840),
    lens=0,
    ss=1.42,
):
    labels[code] = label
    cams[code] = dict(
        pose=pose,
        mode=mode,
        frame=dict(center=center, height=height, yaw=yaw, pitch=tilt, lens=lens, size=size, ss=ss),
    )


for mode, title in zip(["clay", "skin", "hair"], ["灰模", "肤色", "带发"]):
    for i in range(20):
        shot(
            mode + f"{i + 1:02}",
            title + " · " + head[i],
            (0, 1.711, 0.025),
            0.389,
            angles[i],
            pitch[i],
            mode=mode,
        )
    for lens in (50, 85):
        for i in [0, 2, 14]:
            shot(
                mode + str(lens) + "p" + str(i),
                f"{title} · {lens} mm · " + head[i],
                (0, 1.706, 0.025),
                0.442,
                angles[i],
                mode=mode,
                lens=lens,
            )
for i, (desc, x, y, z, h, a, b) in enumerate(
    [
        ("眉弓与眼裂", 0, 1.749, 0.113, 0.109, 0, 0),
        ("眼睑至鼻根", 0.01, 1.734, 0.102, 0.131, 90, 0),
        ("眉鼻三分之四", 0.012, 1.739, 0.113, 0.124, 45, 0),
        ("眶下与前颧", 0.023, 1.719, 0.107, 0.124, 35, 5),
        ("鼻背与鼻尖", 0.0, 1.719, 0.113, 0.116, 80, 0),
        ("鼻翼与鼻基底", 0, 1.7, 0.121, 0.099, 16, -26),
        ("唇缘", 0, 1.668, 0.116, 0.09, 0, 0),
        ("唇部侧面", 0, 1.67, 0.116, 0.111, 90, 0),
        ("下颌角", 0.025, 1.655, 0.052, 0.184, 68, 0),
        ("颏下轮廓", 0, 1.64, 0.07, 0.198, 25, -31),
        ("耳后至颈部", 0.048, 1.67, 0.015, 0.212, 110, 0),
    ]
):
    for m in ["clay", "skin"]:
        shot(
            m + "D" + str(i + 1).zfill(2),
            ("灰模" if m == "clay" else "肤色") + " · " + desc,
            (x, y, z),
            h,
            a,
            b,
            mode=m,
            size=(870, 640),
            ss=1.6,
        )
for n, title in zip(
    ["rest"] + poses[11:],
    ["静息", "半眨", "闭眼", "微笑", "嘴角上扬", "张口", "向左看", "向右看", "低头"],
):
    for k, a in enumerate((0, 40)):
        shot(
            "exp-" + n + str(k),
            "表情 · " + title + (" · 前侧" if k else ""),
            (0, 1.712, 0.036),
            0.315,
            a,
            pose=n,
            mode="skin",
            size=(720, 800),
            ss=1.55,
        )
    if n in ["blink", "smile"]:
        shot(
            "detail-" + n,
            "专项 · " + title,
            (0, 1.749 if n == "blink" else 1.677, 0.115),
            0.118,
            pose=n,
            mode="skin",
            size=(880, 640),
        )
for j, n in enumerate(poses[:11]):
    act = [
        "A 姿",
        "自然站立",
        "自然垂臂",
        "双臂前伸",
        "单臂平举",
        "屈肘",
        "转腕",
        "看表",
        "坐姿",
        "坐读",
        "坐姿看表",
    ][j]
    wide = n in ["base", "raise"]
    sit = n in ["read", "sit", "seewatch"]
    for k, i in enumerate([0, 2, 3, 4, 6, 7, 8, 9, 10, 12, 13, 14, 18, 7]):
        shot(
            n + f"{k + 1:02}",
            act + " · " + (head[i] if k < 13 else "斜后俯视"),
            (
                0.13 if n == "raise" else 0,
                0.736 if sit else 0.94,
                0.237 if sit else (0.22 if n == "reach" else 0.018),
            ),
            1.61 if sit else 2.06,
            angles[i],
            (23 if k >= 12 else 0),
            pose=n,
            size=(820 if wide else 636, 1040),
            ss=1.22,
        )
for i, (desc, c, h, a, n) in enumerate(
    [
        ("颈部与锁骨", (0, 1.52, 0), 0.366, 21, "rest"),
        ("三角肌", (0.192, 1.434, 0), 0.35, 36, "stand"),
        ("胸廓与腋下", (0.044, 1.393, 0), 0.47, 22, "raise"),
        ("肩胛", (0, 1.436, 0), 0.48, 165, "reach"),
        ("腰腹与骨盆", (0, 1.15, 0), 0.49, 23, "rest"),
        ("肩至肘", (0.245, 1.347, 0), 0.43, 18, "rest"),
        ("肘至腕", (0.25, 1.052, 0.02), 0.417, 42, "rest"),
        ("手掌与手指", (0.27, 0.835, 0.044), 0.286, 45, "rest"),
        ("大腿与膝", (0.099, 0.606, 0.018), 0.618, 40, "rest"),
        ("小腿与踝", (0.11, 0.254, 0.013), 0.602, 42, "rest"),
        ("肘窝", (0.225, 1.2, 0.08), 0.353, 67, "bend"),
        ("腕部扭转", (0.233, 1.187, 0.23), 0.413, 80, "twist"),
        ("前伸肩背", (0, 1.432, 0.06), 0.536, 125, "reach"),
        ("看表腕部", (0.15, 1.443, 0.186), 0.546, 44, "watch"),
    ]
):
    shot("limb" + str(i + 1).zfill(2), "身体 · " + desc, c, h, a, pose=n, size=(842, 764))
for i, a in enumerate([0, 45, -45, 90, -90]):
    shot(
        f"hero{i + 1:02}",
        f"胸像 · {a}°",
        (0, 1.63, 0.018),
        0.616,
        a,
        pose="rest",
        size=(1040, 1270),
        lens=85,
        ss=1.8,
    )
for i, (title, pose, c, h, a, b) in enumerate(
    [
        ("自然半身", "rest", (0, 1.39, 0), 1.152, -17, 2),
        ("站姿全身", "stand", (0, 0.96, 0), 2.18, 17, 2),
        ("自然微笑", "smile", (0, 1.66, 0.018), 0.546, 10, 2),
        ("坐姿阅读", "read", (0, 0.988, 0.19), 1.17, -43, 12),
        ("坐姿看表", "seewatch", (0, 0.97, 0.15), 1.168, 42, 8),
    ]
):
    shot(f"hero{i + 6:02}", title, c, h, a, b, pose=pose, size=(1040, 1360), lens=85, ss=1.75)
if __name__ == "__main__":
    save("renders/shots.json", labels)
    save("data/cameras.json", cams)
if __name__ == "__main__":
    t = time.perf_counter()
    st = Studio()
    times = {}
    for tag in sys.argv[1:] or ["K2", "K0"]:
        for key, scene, p, base in package(
            tag,
            ["rest", "smile", "read", "seewatch"]
            + [n for n in poses if n not in ("rest", "smile", "read", "seewatch")],
        ):
            n = key[3:] or "base"
            props(scene, n, p, base)
            for mode in ("hair", "skin", "clay"):
                work = [
                    (id, cam["frame"])
                    for id, cam in cams.items()
                    if cam["pose"] == n
                    and cam["mode"] == mode
                    and not Path(f"renders/{tag}-{id}.jpg").exists()
                ]
                if not work:
                    continue
                st.bind(scene, mode)
                for id, frame in reversed(work):
                    im = st.frame(**frame)
                    im.save(f"renders/{tag}-{id}.jpg", quality=95, subsampling=0)
            times[key] = [round(time.perf_counter() - t, 2), round(mem(), 1)]
            save(
                "checks/shoot.json",
                dict(
                    device=st.ctx.info["GL_RENDERER"],
                    frames_per_version=len(cams),
                    cumulative_seconds_and_peak_MiB=times,
                ),
            )
            print(key, times[key], flush=True)
