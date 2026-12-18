"""从 WebGL 调用记录汇总已请求的存储，所有数值均为逻辑估算。"""

import json
from collections import Counter

from cabin_bench import out


def mib(n):
    return round(n / 1048576, 2)


lines = [
    "# WebGL 存储明细",
    "",
    "分配按 API 格式、尺寸、mip 层数和样本数计，单位 MiB。索引与顶点是 bufferData 申请的字节。实例属性也属于顶点缓冲。画布交换链和浏览器内部开销另计。",
    "",
]
for quality in ["high", "low"]:
    doc = json.loads((out / f"gpu-5295-{quality}.json").read_text(encoding="utf8"))
    for view, d in [("窗前", doc), ("屋后", doc["yard"])]:
        sums = Counter()
        textures = []
        for a in d["allocations"]:
            sums[a["kind"]] += a["bytes"]
            if "w" in a and a["w"] > 1:
                textures.append(a)
        print(
            quality,
            view,
            {k: mib(v) for k, v in sums.items()},
            mib(sum(sums.values())),
            d["samples"],
        )
        lines.extend(
            [
                f"## {quality} · {view}",
                "",
                " | ".join([k + " " + str(mib(v)) for k, v in sums.items()])
                + f" | 合计 {mib(sum(sums.values()))}",
                "",
                "|目标或名称|宽 × 高|内部格式|层数|样本或面|MiB|",
                "|---|---|---|---|---|---|",
            ]
        )
        for a in sorted(textures, key=lambda a: -a["bytes"]):
            lines.append(
                f"|{a.get('name') or a['kind']}|{a['w']} × {a['h']}|{hex(a['fmt'])}|{int(a['l'])}|{a['n']}|{mib(a['bytes'])}|"
            )
        lines.append("")
        if view == "窗前":
            cpu = {k: mib(v) for k, v in d["cpu"].items()}
            print(
                "CPU",
                cpu,
                d["geometries"],
                d["materials"],
                "GPU格式",
                {hex(a["fmt"]) for a in textures},
            )
            lines.extend(
                [
                    f"几何对象 {d['geometries']}，材质对象 {d['materials']}，按 TypedArray 去重的 CPU 缓冲 {cpu}。含未绘制的手部子树。",
                    "",
                    "|场景引用含未上传贴图|宽 × 高|已查到的 GL 分配 MiB|",
                    "|---|---|---|",
                ]
            )
            for t in sorted(d["textures"], key=lambda a: -a["allocated"]):
                lines.append(
                    f"|{t['name']}|{t.get('w')} × {t.get('h')}|{mib(t['allocated'])}|"
                )
            lines.append("")
(out / "memory.md").write_text("\n".join(lines), encoding="utf8")
