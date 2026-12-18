"""自原始采样重建表格。保留进程首开与长尾，跨阶段不做耗时求和。"""

import itertools
import json
import math
from pathlib import Path
from statistics import median

from PIL import Image

root = Path("artifacts/04-A-R1")
lines = []


def load(key):
    return json.loads((root / key).read_text(encoding="utf8"))


def line(s=""):
    lines.append(s)


def table(title, heads, rows):
    line("## " + title + "\n")
    for row in [heads, ["---"] * len(heads), *rows]:
        line("| " + " | ".join(map(str, row)) + " |")
    line()


def vals(numbers):
    a = sorted(numbers)
    return " / ".join(
        str(round(v)) for v in [median(a), a[math.ceil(0.95 * len(a)) - 1], a[-1]]
    )


def mark(d, name):
    return dict(d["marks"]).get("cabin." + name)


def headline(d):
    return max(d["gpu"], d["hand"])


def delta(a):
    return [j - i for i, j in itertools.pairwise(a)]


def mib(n):
    return round(n / 2**20, 2)


line("# 小屋启动实测附表\n")
line(
    "时间均为毫秒。斜线组依次是中位数、P95、最大值。P95 使用最近秩，小样本等于最大值。冷指新上下文，热指同页刷新。完整可见以首次观察到就绪后再跨两个动画帧估计。交互取首次检测到可见腕表入口与首个 GPU 完成中较晚者。长任务只取首个 GPU 完成前已开始的任务。\n"
)
summary = []
cold = []
for key in ["xe-high", "xe-low", "mx-high", "mx-low"]:
    for port, build in [(5296, "旧"), (5295, "新")]:
        series = [
            (f.parent.name + "/" + f.stem, load(f))
            for f in sorted(
                (root / f"pair/{port}").resolve().glob("*/" + key + "*.json")
            )
        ]
        assert len(series) == 10 and all(not d["errors"] for _, d in series)
        cases = [d for _, d in series]

        def longs(d):
            return [ms for t, ms in d["long"] if t < d["gpu"]] or [0]

        summary.append(
            [
                key,
                build,
                *[
                    vals(fn(d) for d in cases)
                    for fn in [
                        lambda d: d["frames"][0],
                        lambda d: d["gpu"],
                        lambda d: d["visible"],
                        headline,
                        lambda d: max(longs(d)),
                        lambda d: sum(longs(d)),
                        lambda d: len(longs(d)),
                    ]
                ],
            ]
        )
        for warm in [False, True]:
            pairs = [(name, d) for name, d in series if ("warm" in name) == warm]
            samples = [round(d["visible"]) for name, d in pairs]
            cold.append(
                [
                    key,
                    build,
                    "热" if warm else "冷",
                    vals(samples),
                    ", ".join(map(str, samples)),
                    max(pairs, key=lambda a: a[1]["visible"])[0],
                ]
            )
table(
    "交替生产样本，每行 10 次",
    [
        "配置",
        "版本",
        "提交",
        "GPU",
        "可见",
        "可操作",
        "最长任务",
        "长任务总时长",
        "次数",
    ],
    summary,
)
table(
    "分缓存，完整可见，每行 5 次",
    ["配置", "版本", "缓存", "统计", "第 0 至 4 轮原值", "最慢文件"],
    cold,
)
rows = []
steady = []
for build in ["base", "shipped"]:
    for f in sorted((root / build).resolve().glob("*/*json")):
        d = load(f)

        def fmt(v):
            return round(v) if v else "—"

        rows.append(
            [
                build,
                f.parent.name,
                f.stem,
                *map(
                    fmt,
                    [
                        d["frames"][0],
                        d["gpu"],
                        d["visible"],
                        headline(d),
                        mark(d, "stable"),
                        mark(d, "tools") or d["hand"],
                        mark(d, "all"),
                    ],
                ),
            ]
        )
        if d["frames"][-1] - d["frames"][0] < 9500:
            continue
        t = d["gpu"]
        frames = [i for i in d["frames"] if t <= i < t + 10000]
        tail = [i for i in frames if i > t + 3000]
        heap = [m for s, m in d["heap"] if t < s < t + 10000]
        steady.append(
            [
                build,
                f.stem,
                len(frames),
                vals(delta(frames)),
                round((len(tail) - 1) * 1000 / (tail[-1] - tail[0]), 1),
                max([ms for s, ms in d["long"] if t < s < t + 10000] or [0]),
                mib(heap[0]),
                mib(max(heap)),
                mib(heap[-1]),
            ]
        )
table(
    "独立进程，单次观察",
    [
        "版本",
        "场景",
        "设备",
        "提交",
        "GPU",
        "可见",
        "可操作",
        "稳定",
        "手部实就绪",
        "全部",
    ],
    rows,
)
line(
    "短轮在第 12 帧后停止，未覆盖标为 —。旧版全部家具在首帧同步构建，手部就绪已包含生活系统。稳定指第二个完成帧后进入常规渲染。\n"
)
table(
    "GPU 就绪后十秒，帧间隔与 JS 堆 MiB",
    [
        "版本",
        "设备",
        "提交帧数",
        "间隔",
        "末 7 秒 FPS",
        "最长任务",
        "初始",
        "峰值",
        "结束",
    ],
    steady,
)
details = []
for build in ["original", "shipped"]:
    for f in sorted((root / "profile" / build).resolve().glob("*/*json")):
        d = load(f)
        a = d["trace"]["frames"]
        spans = d["trace"]["spans"]
        jobs = lambda prefix, spans=spans: sum(
            e - b for k, b, e in spans if k.startswith(prefix)
        )
        details.append(
            [
                build,
                f.parent.name,
                f.stem,
                round(d["visible"]),
                *(round(max(row[i] for row in a), 1) for i in range(6, 10)),
                round(jobs("job.east.books.shelf"), 1),
                round(jobs("job.east.border") + jobs("job.east.fringe"), 1),
                round(jobs("job."), 1),
            ]
        )
table(
    "帧内 API 峰值与分帧工作",
    [
        "版本",
        "轮次",
        "配置",
        "可见",
        "Shader",
        "纹理",
        "缓冲",
        "阴影",
        "书架移后",
        "床移后",
        "全部移后",
    ],
    details,
)
line(
    "第 0 轮是进程首开，1 和 2 是新上下文。旧插桩未包住 getProgramInfoLog，不宜直接横比 Shader。首帧各列含预热以来累计，阴影含内部 GL 调用。\n"
)
for build in ["original", "shipped"]:
    d = load(f"profile/{build}/1/xe-high.json")
    tr = d["trace"]
    rows = [
        [
            "导航",
            0,
            round(d["nav"]["responseEnd"], 1),
            round(d["nav"]["responseEnd"], 1),
        ]
    ]
    rows.extend([[k, round(t, 1), "", ""] for k, t in d["marks"]])
    rows.extend(
        [[k, round(s, 1), round(e, 1), round(e - s, 1)] for k, s, e in tr["spans"]]
    )
    table(
        build + " 时间线，Xe 高画质第二次进入",
        ["阶段", "开始", "结束", "区间"],
        sorted(rows, key=lambda a: a[1]),
    )
    table(
        build + " 耗时最高的 20 个区间，存在包含和并行",
        ["阶段", "耗时"],
        [
            [r[0], r[3]]
            for r in sorted([r for r in rows if r[3]], key=lambda r: -r[3])[:20]
        ],
    )
    table(
        build + " 逐帧，仅此处保留 10 秒窗口",
        [
            "提交",
            "调用",
            "三角面",
            "几何",
            "纹理",
            "程序",
            "Shader",
            "纹理上传",
            "缓冲上传",
            "阴影",
        ],
        [
            [round(v, 2) for v in fr]
            for fr in tr["frames"]
            if fr[0] - tr["frames"][0][0] < 10000
        ],
    )
for build, q in [("base", "high"), ("shipped", "high"), ("shipped", "low")]:
    d = load(f"{build}/" + ("process" if q == "high" else "cold") + f"/xe-{q}.json")
    requests = []
    for path, s, e, size, decoded in sorted(d["resources"], key=lambda a: -a[3]):
        f = Path("public") / path[1:]
        dim = raw = mip = ""
        if f.suffix in [".jpg", ".webp", ".png"]:
            with Image.open(f) as im:
                w, h = im.size
            dim = f"{w} × {h}"
            raw = mib(w * h * 4)
            mip = mib(w * h * 4 * 4 / 3)
        requests.append([path, round(s), round(e), size, decoded, dim, raw, mip])
    table(
        build
        + " "
        + q
        + " 资源成本，传输合计 "
        + str(sum(row[3] for row in requests))
        + " B，不含 HTML",
        [
            "路径",
            "起点",
            "结束",
            "传输 B",
            "响应体 B",
            "像素",
            "RGBA MiB",
            "含 mip 估计 MiB",
        ],
        requests,
    )
repeat = []
for f in sorted((root / "steady").resolve().glob("*/*/*.json")):
    d = load(f)
    tail = [t for t in d["frames"] if 3000 < t - d["gpu"] < 10000]
    fps = (len(tail) - 1) * 1000 / (tail[-1] - tail[0])
    repeat.append(
        [
            f.stem,
            f.parent.name,
            "新" if f.parent.parent.name == "5295" else "旧",
            round(d["visible"]),
            round(mark(d, "all") or d["hand"]),
            round(fps, 1),
            vals(delta(tail)),
            len(d["errors"]),
        ]
    )
table(
    "同进程新旧旧新顺序，完整取样至首个 GPU 帧后十秒",
    ["设备", "顺序", "版本", "可见", "全部", "末七秒 FPS", "间隔", "错误"],
    sorted(repeat),
)
(root / "performance.md").write_text("\n".join(lines), encoding="utf8")
