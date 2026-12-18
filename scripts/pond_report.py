"""原始样本保存在本轮验收目录。汇总时不剔除慢帧或首次冷启动。"""

from pathlib import Path
import json, math
from statistics import median

B = Path("artifacts/04-B")
C = Path("artifacts/04-C")
R = Path("artifacts/04-BC")
R.mkdir(parents=True, exist_ok=True)


def get(p):
    return json.loads(p.read_text(encoding="utf8"))


def stamp(value):
    return round(value, 2) if isinstance(value, float) else value


def med(rows):
    return stamp(median(rows)) if rows else "—"


def quant(x, p):
    return stamp(sorted(x)[math.ceil(len(x) * p) - 1])


def table(labels, rows):
    return "\n".join(
        [
            "|" + "|".join(labels) + "|",
            "|" + "---|" * len(labels),
            *["|" + "|".join(str(stamp(v)) for v in r) + "|" for r in rows],
        ]
    )


def gaps(a):
    return [b - x for x, b in zip(a, a[1:])]


def row(v):
    f = gaps([a[0] for a in v])
    times = [a[9] for a in v if len(a) > 9 and a[9] is not None]
    s = [a[8] for a in v if a[8] and "counts" in a[8]]
    l = [med([a[k] for a in v]) for k in (1, 2, 3, 6)]
    group = (
        " / ".join(
            str(med([m[kw] for m in s]))
            for kw in ["logical", "active", "visible", "drawn"]
        )
        if s
        else "—"
    )
    count = (
        " / ".join(str(med([m["counts"][i] for m in s])) for i in range(3))
        if s
        else "—"
    )
    return [
        len(f),
        med(f),
        quant(f, 0.95),
        quant(f, 0.99),
        stamp(max(f)),
        l[0],
        med(times),
        len(times),
        *l[1:],
        med([a[7] / 1048576 for a in v]),
        med([a["cpu"] for a in s]),
        med([a["upload"] for a in s]),
        group,
        count,
    ]


cards = {
    "mx-high": "MX330 高",
    "mx-low": "MX330 轻",
    "xe-high": "Iris Xe 高",
    "xe-low": "Iris Xe 轻",
}
stages = {
    "base": "原版",
    "terrain": "池底",
    "B2": "透射",
    "water": "植被",
    "fish": "鱼体",
    "eco": "生态",
    "fullres": "原尺寸",
    "flat": "无折射",
}
views = {
    "window": "窗前",
    "back": "背窗",
    "bank": "岸边",
    "shoal": "俯视",
    "lilies": "睡莲",
    "dusk": "黄昏",
    "night": "夜间",
    "rain": "大雨",
    "crowd": "广角",
    "beds": "草丛",
}
launch = []
cold = []
matrix = []
compare = []
stability = []
stress = []
optics = []
memory = []
extra = []
report = {}
for card, title in cards.items():
    launchers = []
    for port in [5296, 5295]:
        pairs = [
            (f, get(f))
            for f in sorted((B / "pair" / str(port)).glob("*/" + card + "*.json"))
        ]
        if not pairs:
            continue
        assert all(not a["errors"] for _, a in pairs)
        vis = [a["visible"] for _, a in pairs]
        launchers.append(med(vis))
        launch.append(
            [
                title,
                "原版" if port == 5296 else "水域",
                len(vis),
                med(vis),
                quant(vis, 0.95),
                round(max(vis)),
                med([a["gpu"] for f, a in pairs]),
                med([max(a["gpu"], a["hand"]) for f, a in pairs]),
                *[
                    med([a["visible"] for f, a in pairs if ("warm" in f.stem) == hot])
                    for hot in [False, True]
                ],
            ]
        )
        for f, a in pairs:
            assets = [v for v in a["resources"] if v[1] <= a["visible"]]
            cold.append(
                [
                    title,
                    port,
                    f.parent.name,
                    "热" if "warm" in f.stem else "新",
                    len(assets) + 1,
                    round(
                        (a["nav"]["transferSize"] + sum(v[3] for v in assets)) / 1024
                    ),
                    a["visible"],
                    max(a["gpu"], a["hand"]),
                    max((d for _, d in a["long"]), default=0),
                ]
            )
    if len(launchers) == 2:
        report[card] = {
            "name": title,
            "old": launchers[0],
            "new": launchers[1],
            "percent": round(100 * (launchers[1] / launchers[0] - 1), 1),
        }
    for mode in [
        "initial",
        "perf",
        "repeat",
        "release",
        "optics",
        "stress/50",
        "stress/100",
        "stress/200",
    ]:
        stagesNow = {}
        for stage, label in stages.items():
            f = B / mode / stage / (card + ".json")
            if not f.exists():
                continue
            d = get(f)
            assert not d["errors"]
            data = d["all"]
            stagesNow[stage] = {}
            marks = dict(data["marks"])
            ready = marks.get("cabin.school")
            fish = [v for v in data["requests"] if "/fish/" in v[0]]
            start = min((a[1] for a in fish), default=None)
            assert not any("yaritanago" in r[0] for r in fish)
            if mode in ["perf", "repeat", "release", "initial"]:
                rt = d["scenes"]["bank"][-1][8]
                stability.append(
                    [
                        title,
                        mode,
                        label,
                        d["visible"],
                        marks.get("cabin.basin", "—"),
                        ready or "—",
                        ready - start if start and ready else "—",
                        len(fish),
                        round(sum(a[3] for a in fish) / 1024),
                        max(gaps(data["frames"])),
                        max((a[1] for a in data["long"]), default=0),
                        "×".join(map(str, rt["rt"])) if rt else "—",
                        d.get("buffers", 0) / 1048576,
                    ]
                )
            for key, v in d["scenes"].items():
                values = stagesNow[stage][key] = row(v)
                if mode.startswith("stress"):
                    stress.append([title, mode.split("/")[1], views[key], *values])
                elif mode == "optics":
                    optics.append([title, label, views[key], *values])
                else:
                    matrix.append([title, mode, label, views[key], *values])
        if "base" in stagesNow and "eco" in stagesNow:
            for key, a in stagesNow["base"].items():
                b = stagesNow["eco"][key]
                compare.append(
                    [
                        title,
                        mode,
                        views[key],
                        a[1],
                        b[1],
                        b[1] - a[1],
                        a[5],
                        b[5],
                        b[5] - a[5],
                        a[6],
                        b[6],
                        b[6] - a[6] if "—" not in (a[6], b[6]) else "—",
                        a[9],
                        b[9],
                    ]
                )
                if card in report and mode in ["release", "perf"]:
                    report[card][key] = [a, b]
for q in ["high", "low"]:
    for stage in ["base", "eco"]:
        p = B / "memory" / (stage + "-" + q + ".json")
        if not p.exists():
            continue
        d = get(p)
        for name, m in d.items():
            if not isinstance(m, dict):
                continue
            a = m["allocations"]
            memory.append(
                [
                    q,
                    stages[stage],
                    views.get(name, name),
                    *[
                        sum(x["bytes"] for x in a if x["kind"] == k) / 1048576
                        for k in ["texture", "renderbuffer", "index", "vertex"]
                    ],
                    sum(x["bytes"] for x in a) / 1048576,
                ]
            )
        for key in ["before", "free", "again"]:
            if key not in d:
                continue
            st, actor = d[key][:2]
            extra.append(
                [
                    key,
                    actor["fish"]["individualId"],
                    st["items"],
                    st["refs"],
                    st["loads"],
                    st["disposed"],
                    st["counts"],
                    [round(u, 4) for u in actor["position"]],
                ]
            )
cols = "间隔数 P50 P95 P99 最长 CPU GPU GPU数 调用 三角面 程序 Heap 模拟 组批 逻辑/活跃/可见/绘制 近/中/远".split()
sustained = []
for f in sorted((B / "sustained").glob("*.json")):
    d = get(f)
    groups = []
    for on in [False, True]:
        frames = [
            t
            for enabled, v in d["intervals"]
            if on == enabled
            for t in gaps([a[0] for a in v])
        ]
        groups.append(med(frames))
    t = d["bank"]
    ft = gaps(t)
    sustained.append(
        [
            cards[f.stem],
            *groups,
            len(ft),
            (t[-1] - t[0]) / 1000,
            med(ft),
            quant(ft, 0.95),
            quant(ft, 0.99),
            max(ft),
            len(ft) * 1000 / (t[-1] - t[0]),
        ]
    )
    report[f.stem]["sustained"] = round(sustained[-1][-1], 1)
notes = [
    "# 04.BC　生产实测",
    "数据由 `python -B scripts/pond_report.py` 从 [原始文件](../artifacts/04-B/) 汇总。日期和随机数按 04.A-R1 固定，Chromium WebGL2、ANGLE D3D11、1280 × 720、DPR 1。检查实际设备字符串。高档绘图缓冲 1280 × 720，轻量沿用 960 × 540。窗前、背窗、岸边、俯视、睡莲为 10 时晴，黄昏 18.5 时、夜间 22 时用岸边，雨天 10 时用睡莲机位。时间单位均为 ms，内存 MiB。各表保留异常值。",
    "## 启动",
    "5296 为 95cf704 本地独立生产包，5295 为本轮生产包。沿用 cabin_bench 的普通入口探针，按轮交换先后，每种配置新上下文 3 次、同页刷新 3 次。首帧栅栏完成后双 RAF 记为可见，GPU 与手表按钮就绪取较晚者记可操作。驱动缓存未清空。配对测试在分块裁剪前执行，裁剪位于稳定后加载的模块。另列各分阶段页面的首进程长尾。",
    table(
        "配置 版本 次数 可见中位 P95 最大 GPU首帧 可操作 新上下文 刷新".split(), launch
    ),
    "## 窗前交替与岸边连续观察",
    "最终包在同一页面以开、关、关、开顺序重复两组，只在窗前临时绕开水域 update，每次 20 次提交。该检查隔离模拟成本，水面着色器仍是新版。之后恢复全部功能，进入晴天岸边连续运行至少 40 秒。平均 FPS 为全部提交间隔数除以经过的秒数。另见 sustained 原始记录。",
    table(
        "设备 窗前关P50 窗前开P50 岸边间隔数 秒数 P50 P95 P99 最大 平均FPS".split(),
        sustained,
    ),
    "MX330 窗前同页试验中 nvidia-smi 采到 139 MHz、75 °C、100% 使用率。release 的 MX330 高档岸边短测 P50 16.6 ms、P95 18.8 ms，但此前 perf 的同机位是 98.1 ms。原版也出现过 81.7 ms。Iris Xe 高档 repeat 新版页面可见 13.00 秒，最长主线程任务 5.41 秒，含机位切换的最长间隔 2.01 秒。Xe 轻量在 perf 与 repeat 两轮岸边的新版中位间隔分别为 92.4、16.7 ms。这些差异不足以从一次跨页面相减确定硬件稳定时的净开销。",
    "## 同机位变化",
    "initial 为修改前保存的基线，perf 为分阶段串行测试，repeat 为同期再次运行，release 为裁剪优化后的生产包与原版，测量后补了俯视远处两侧的反射过渡。阶段“池底”仅建立数据和网格，不开启透射。“透射”绘制基础池底，加入透射及折射。“植被”包含完整水体。“鱼体”保留摆尾和实例上传，暂停自主行进。“生态”运行自主种群。正差值表示额外开销。同机还有阶段开发及若干无渲染的逻辑抽检。两张卡的功耗、温度和浏览器调度会影响顺序对照，同组数据不一定具有相同频率。负差值不能直接解读为加速。",
    table(
        "配置 轮次 视点 原P50 新P50 差 原CPU 新CPU 差 原GPU 新GPU 差 原面数 新面数".split(),
        compare,
    ),
    "## 水体方案与压力",
    "无折射、全尺寸、默认透射目标分别在高档浅滩和水草测量。压力机位用较宽视场从水面上方观察同一片区域，未把所有鱼压到同一点。",
    table(["配置", "方案", "视点", *cols], optics),
    table(["配置", "尾数", "视点", *cols], stress),
    "## 资源分配及近景回收",
    "沿用 04.A-R1 的独立 WebGL 分配拦截器，逐个统计仍存活的 bufferData、纹理各 mip 和多采样缓冲。含主场景及所有已分配目标，不含交换链、程序二进制、浏览器解码临时内存及驱动对齐。close 和 renew 是水下跟随特写，非普通岸边。场景走过的地方会改变上传量。",
    table("档位 版本 场景 纹理 渲染缓冲 索引 顶点与实例 合计".split(), memory),
    table("阶段 ID 资源 引用 取得 释放 近/中/远 坐标".split(), extra),
    "## 就绪与异常帧",
    "池底和鱼群时间从导航起算，鱼群在相机移到岸边后才请求。鱼资源耗时从第一笔鱼类请求至远景可用，包含解码。最长间隔包含镜头切换、异步资源上传、雨天首次分配。最长任务含首屏。数组为水下子树引用的几何缓冲大小，含共享和未上传，不能与显存相加。1×1 表示未使用的初始目标。",
    table(
        "配置 轮次 阶段 首屏 池底 鱼群 鱼耗时 鱼请求 鱼KiB 最长间隔 最长任务 透射目标 数组".split(),
        stability,
    ),
    "## 分场景逐项数据",
    "帧间隔由相邻 WebGL 提交时间相减，P50 取中位数，P95 与 P99 取最近秩。每段目标 14 到 36 帧，超过 8.5 秒时按已采到的帧汇总，短段 P99 即最大值，不代表长期分位。CPU 统计从渲染计数重置至提交栅栏的主线程用时，包含生态、渲染调用和可能的驱动等待，不含此前的输入和环境更新。GPU 用 EXT_disjoint_timer_query_webgl2 包围同一区间，未就绪或 disjoint 不补零。模拟包括个体决策、运动与约束，组批含可见性、矩阵和纹理缓冲写入，真实 GPU 上传包含在总 GPU 中。其余列逐帧取中位数。可见仅代表视锥内候选，最终遮挡与透射仍会减少肉眼可辨的鱼。",
    table(["配置", "轮次", "阶段", "视点", *cols], matrix),
    "## 普通入口逐次原值",
    "按首屏可见前开始的请求统计，含文档，网络传输按 ResourceTiming 记录，命中缓存可能为零。完整请求列表见 pair 下的 JSON。",
    table("配置 端口 轮 缓存 请求 KiB 可见 可操作 最长任务".split(), cold),
]
out = "\n\n".join(notes) + "\n"
Path("docs/04-BC-performance.md").write_text(out, encoding="utf8")
(R / "results.md").write_text(
    out.replace("../artifacts/04-B/", "../04-B/"), encoding="utf8"
)
(R / "summary.json").write_text(
    json.dumps(report, ensure_ascii=False, indent=1), encoding="utf8"
)
print(*launch, *extra, sep="\n")
print(*[x for x in compare if x[2] in ["岸边", "俯视"] and x[1] == "release"], sep="\n")
