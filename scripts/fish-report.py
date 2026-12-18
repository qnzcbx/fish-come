"""汇总测量结果。所有耗时为毫秒，保留原始样本供复算。"""

from pathlib import Path
import json, math, statistics

root = Path("artifacts/04-A")


def read(name):
    return json.loads((root / (name + ".json")).read_text(encoding="utf8"))


def median(a):
    return "—" if not a else f"{statistics.median(a):.3f}"


def p95(a):
    return f"{sorted(a)[math.ceil(0.95 * len(a)) - 1]:.2f}"


def table(names, rows):
    return "\n".join(
        "|" + "|".join(map(str, row)) + "|"
        for row in [names.split(), ["---"] * len(names.split()), *rows]
    )


kit = read("source/kit")
parts = [
    "# 04.A · 实测记录",
    "## 原程序",
    "Iris Xe，1000 × 560。运行作者高模驱动和材质，预热 32 次，连续提交 60 次。以下为毫秒中位数，装配为单次等待，含本地路由读取、贴图解码和装配。没有按浏览器刷新节奏间隔提交，不能与下表直接换算帧率。",
]
rows = []
for k, v in kit.items():
    rows.append(
        [
            k,
            round(v["ms"], 2),
            v["render"]["triangles"],
            v["render"]["calls"],
            median([a[0] for a in v["sample"]]),
            median([a[1] for a in v["sample"]]),
            median(v["gpu"]),
        ]
    )
parts.append(table("原件 装配 面数 绘制 动画CPU 总CPU GPU", rows))
parts += [
    "## 精修与批量绘制",
    "生产预览，1440 × 900，实际画布 1094 × 652，DPR 1，WebGL2，开启抗锯齿。每项预热 12 帧，采样 48 帧。CPU 分为动画和含上传、提交、查询的总计。GPU 由 EXT_disjoint_timer_query_webgl2 测绘制，失效显示 —。帧间隔来自 requestAnimationFrame，受屏幕刷新率限制。除 P95 外时间列为中位数或一次装配及解析的观测值，单位 ms。",
    "单鱼末尾数字为 LOD。same 同种，mixed 混合，都用自动精度。separate 为同场景逐尾提交，still 冻结运动积分，保留实例上传和顶点着色，forced 为全部锁定精度。MiB 估算按唯一网格、索引、RGBA8 贴图及 4/3 mip、实例矩阵与浮点姿态纹理计，不含帧缓冲、程序和驱动开销。装配包括请求、解码及批次构造，解析仅计几何解码。",
]
for card in ["xe", "mx"]:
    data = read("perf-" + card)
    rows = []
    for s in data["samples"]:
        row = [
            s["name"],
            s["n"],
            "/".join(map(str, sorted(set(s["level"])))),
            s["triangles"],
            s["calls"],
            s["geometries"],
            s["textures"],
            s["programs"],
            round(s["bytes"] / 1048576, 2),
            round(s["loadTime"], 2),
            "—" if s["parse"] is None else round(s["parse"], 2),
        ]
        row += [median(s[key]) for key in ["motion", "submit", "gpu", "dt"]] + [
            p95(s["dt"])
        ]
        rows.append(row)
    parts += [
        "### " + data["renderer"],
        table(
            "场景 尾 LOD 面数 绘制 网格 纹理 程序 MiB 装配 解析 动画CPU 总CPU GPU 帧间隔 P95",
            rows,
        ),
    ]
soak = read("soak")
h = soak["history"]
sw = read("switch")
end = soak["after"]
parts += [
    "## 生命周期",
    f"高模切换 {len(sw)} 次，最后单鱼网格 {sw[-1]['geometries']}，纹理 {sw[-1]['textures']}。生产混游 200 尾持续 {h[-1]['seconds']:.2f} 秒，提交 {h[-1]['frame'] - h[0]['frame']} 帧，采样 {len(h)} 次。释放后 {end['items']} 个缓存项、{end['refs']} 个引用、{end['geometries']} 个网格、{end['textures']} 张纹理、{end['programs']} 个程序。",
]
rows = []
for phase in ["before", "after"]:
    data = read(phase + "/startup")
    for case in ["dev-cold", "dev-warm", "prod-cold", "prod-warm"]:
        rows.append([phase, case, *data[case]["summary"]])
parts += [
    "## 小屋启动",
    "前三项以导航开始为零点，单位 ms。可见列取 GPU 完成标记之后第二次刷新回调，作为可见时刻的代理值。资源按 PerformanceResourceTiming 计，不含导航 HTML，传输及解码量单位 B。FPS 为第 30 至 90 次 fenceSync 的提交速率。",
    table("阶段 情景 load GPU完成 可见估计 资源数 传输 解码JS FPS", rows),
]
if (root / "control/startup.json").exists():
    control = read("control/startup")
    parts += [
        "## 同期生产对照",
        "同一浏览器进程按旧、新、新、旧的顺序建独立上下文，再各刷新一次。第一组旧版同时承担进程首次运行开销。",
        table(
            "情景 load GPU完成 可见估计 资源数 传输 解码JS FPS",
            [[k, *v["summary"]] for k, v in control.items() if k != "js"],
        ),
    ]
(root / "perf.md").write_text("\n\n".join(parts) + "\n", encoding="utf8")
