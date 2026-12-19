"""根据独占页面的原始记录，生成可复核的性能表。"""

from session import out, json, Path


folder = out / "perf-final"
keys = dict(
    window="窗前坐姿",
    walk="室内行走",
    bank="岸边低头",
    watch="抬腕保持",
    phone="手机点按",
    tea="饮茶",
    page="翻页",
)
roles = ["r3", "balanced", "tall"]
data = {
    (role, q): json.loads((folder / f"{role}-{q}.json").read_text("utf8"))
    for role in roles
    for q in ["low", "high"]
}
for (role, q), entry in data.items():
    if role != "r3":
        updated = json.loads(
            (out / "phone-final" / f"{role}-{q}.json").read_text("utf8")
        )
        assert updated["gpu"] == entry["gpu"] and updated["buffer"] == entry["buffer"]
        entry["phone"] = updated["phone"]
rows = []


def table(header, values):
    rows.extend(
        ["|" + "|".join(header) + "|", "|" + "|".join(["---"] * len(header)) + "|"]
    )
    for row in values:
        rows.append("|" + "|".join(str(v) for v in row) + "|")
    rows.append("")


for q, title in [("low", "轻量"), ("high", "高画质")]:
    rows.extend(["### " + title, ""])

    def cell(role, key):
        d = data[role, q][key]
        return f"{d['fps']:.1f} / {d['p95']:.1f} / {d['calls']} / {d['triangles']:,}"

    table(
        ["动作", "R3", "180 cm", "185 cm"],
        [[label] + [cell(m, k) for m in roles] for k, label in keys.items()],
    )
rows.extend(["### 首次访问与驱动读数", ""])


def startup(role, q):
    d = data[role, q]
    marks = dict(d["ready"])
    freq = [
        d[k][side] for k in keys for side in ["before", "after"] if len(d[k][side]) >= 4
    ]
    actual = [x[2] for x in freq]
    phases = [r[7] for r in d["phone"]["rows"]]
    print(
        role,
        q,
        "触屏帧",
        phases.count("TouchPhone"),
        "移动帧",
        sum(r[-1] > 0.01 for r in d["walk"]["rows"]),
        "收尾",
        d["rest"]["rows"][-1][4:7],
    )
    assert "Iris" in d["gpu"] and d["screen"] == [1280, 720]
    return [
        role,
        "轻量" if q == "low" else "高",
        round(d["first"]),
        round(marks["cabin.tools"]),
        round(marks["cabin.all"]),
        f"{min(actual):g}–{max(actual):g}" if actual else "无",
        sum(x[3] != 0 for x in freq),
    ]


table(
    [
        "体型",
        "档位",
        "首帧可见标记 ms",
        "人物就绪 ms",
        "完整场景标记 ms",
        "实测频率 MHz",
        "非零原因标志次数",
    ],
    [startup(r, q) for q in ["low", "high"] for r in roles],
)
rows.append(
    "每个组合均使用新的浏览器上下文。首帧可见标记来自 canvas 就绪后的两次动画帧回调。人物和场景两列分别取 cabin.tools、cabin.all，均从本次导航开始计时，包含小屋初始化、资源等待与着色器预热。每组在七段动作前后各读一次 Intel Level Zero，共 14 次。两种新体型的手机项和相应驱动读数来自调整举机轨迹后的独立复测，首次访问列沿用整组测试。非零原因标志只描述采样瞬间。驱动未枚举温度传感器，无法判定是积灰、散热、供电或其他因素。"
)
report = Path("docs/05-A-R7-AB.md")
text = report.read_text("utf8")
start = "<!-- 数据开始 -->"
end = "<!-- 数据结束 -->"
assert start in text and end in text
report.write_text(
    text.split(start)[0]
    + start
    + "\n\n"
    + "\n".join(rows)
    + "\n\n"
    + end
    + text.split(end)[1],
    "utf8",
)
