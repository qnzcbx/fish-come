"""生成双击可查看的本地相册，所有图片均来自运行中的画布或浏览器。"""

import json
from pathlib import Path
from statistics import median

R = Path("artifacts/04-BC")
B = Path("artifacts/04-B")
C = Path("artifacts/04-C")


def get(p):
    return json.loads(p.read_text(encoding="utf8"))


def clip(k, n):
    return ["../04-C/final/" + k + str(i) + ".jpg" for i in range(n)]


def walk(k, n):
    return ["../04-C/walk/" + k + str(i) + ".png" for i in range(n)]


t = get(C / "walk/route.json")
s = get(C / "soak.json")
q = t["quiet"]
release = get(B / "memory/eco-high.json")
sample = get(C / "final/moments.json")


def fear(i):
    return max(f[5] for f in sample["escape" + str(i)]["fish"])


def duration(k):
    return round(sample[k]["time"], 1)


def percentile(k):
    v = get(B / "optics" / k / "mx-high.json")["scenes"]["shoal"]
    return round(median(b[0] - a[0] for a, b in zip(v, v[1:])), 1)


d = {
    "clips": [
        [
            "步行至池岸",
            ["../04-C/walk/window.png"]
            + ["../04-C/walk/walk" + str(i) + ".jpg" for i in range(len(t["film"]))]
            + ["../04-C/walk/fishing.png"],
            "从窗前起身，开门下台阶，沿西侧小径进入池岸。",
        ],
        [
            "岸边静候",
            walk("quiet", 10),
            f"行走累计触发 {q[-1][0]['alarmed']} 次个体警觉。停下后受惊最高值从 {q[0][1]:.0%} 降至 {q[-1][1]:.0%}。",
        ],
        ["从平视到俯视", clip("tilt", 12), "同一岸边位置，连续改变俯角。"],
        ["睡莲", clip("pad", 9), "叶隙之间可见浸水石块、水草和掠过的鱼影。"],
        [
            "惊扰与恢复",
            clip("escape", 16),
            f"水下观察。局部刺激影响 {sample['affected']} 尾鱼，受惊最高值从 {max(fear(i) for i in range(16)):.0%} 回落至 {fear(15):.0%}。",
        ],
        ["鲤鱼经过", clip("carp", 10), "水下固定镜头，观察深水中的鲤鱼。"],
        [
            "晴转大雨",
            clip("rain", 12) + ["../04-C/final/heavy.jpg"],
            "沿用天气过渡，缩短至 4.2 秒，观察倒影和水色。",
        ],
    ],
    "rows": [],
    "life": f"连续 {s[-1]['seconds']:.1f} 秒，50 次窗前和岸边机位往返、100 次局部刺激、100 次鱼类显示变化，10 次画质切换。末次保留 {s[-1]['ids']} 个 ID，{s[-1]['textures']} 张纹理和 {s[-1]['programs']} 个程序。跟随近景鲤鱼、回到桌前、重新跟随时，鱼类缓存条目依次为 "
    + " → ".join(str(release[k][0]["items"]) for k in ["before", "free", "again"])
    + "。卸载后检查 WebGL 句柄及引用。",
    "optics": f"MX330 高画质下，这三种方案的浅滩帧间隔中位数依次为 {percentile('flat')}、{percentile('fullres')}、{percentile('water')} 毫秒。默认方案保留波纹扭曲，同时将颜色和深度目标从 7.03 MiB 缩减至 4.06 MiB。",
}
for a in get(R / "summary.json").values():
    before, after = a["bank"]
    d["rows"].append(
        [
            a["name"],
            str(round(a["old"])) + " → " + str(round(a["new"])),
            str(a["percent"]) + "%",
            str(before[1]) + " → " + str(after[1]),
            after[2],
            after[6],
            round(1000 / after[1], 1),
            a.get("sustained", "—"),
        ]
    )
for _, items, _ in d["clips"]:
    for k in items:
        assert (R / k).is_file(), k
template = Path("scripts/pond_gallery.html").read_text(encoding="utf8")
(R / "index.html").write_text(
    template.replace("__REPORT__", json.dumps(d, ensure_ascii=False)), encoding="utf8"
)
