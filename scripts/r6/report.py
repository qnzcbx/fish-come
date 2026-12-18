"""由逐帧记录生成汇总，不跨硬件、质量或机位求均值。"""

from pathlib import Path
from visual import out, save
import numpy as np, json, csv
from collections import defaultdict


def read(path):
    return json.loads(path.read_text("utf8"))


def summarize(folder):
    result = []
    for f in sorted(folder.glob("??-*.json")):
        d = read(f)
        groups = defaultdict(list)
        views = {}
        samples = [
            (t, [int(n) for n in line.split(", ")])
            for t, line in d["telemetry"]
            if line
        ]
        for s in d["sets"]:
            view = [s["setup"][k] for k in ("eye", "look", "near", "fov")]
            assert views.setdefault(s["key"], view) == view
            groups[(s["key"], s["mode"])].append(s)
        assert not d["errors"]
        for (key, mode), group in groups.items():
            rows = np.array([r for s in group for r in s["rows"]], float)

            def q(i, p=50):
                if not np.isfinite(rows[:, i]).any():
                    return None
                return round(float(np.nanpercentile(rows[:, i], p)), 3)

            m = group[0]["metrics"]
            device = [
                v for t, v in samples if any(s["begin"] <= t <= s["end"] for s in group)
            ]
            item = dict(
                source=f.name,
                buffer=f"{m['width']}×{m['height']}",
                key=key,
                mode=mode,
                rounds=len(group),
                frames=len(rows),
                fps=round(1000 / rows[:, 1].mean(), 2),
                p50=q(1),
                p95=q(1, 95),
                p99=q(1, 99),
                over50=int(sum(rows[:, 1] > 50)),
                cpu=q(2),
                actor=q(3),
                submit=q(4),
                calls=q(5),
                triangles=q(6),
                geometries=q(7),
                textures=q(8),
                programs=q(9),
                heapMiB=round(q(10) / 1048576, 1),
                gpu=q(11),
                firstMs=round(group[0]["visible"], 1),
                vramMiB=max([v[0] for v in device], default=None),
                mhz=np.median([v[3] for v in device]) if device else None,
            )
            result.append(item)
        print(
            f.name,
            len(d["sets"]),
            len(d["warnings"]),
            d["version"],
            "峰值",
            max([v[0] for t, v in samples], default=None),
        )
    if not result:
        return
    save(folder / "summary.json", result)
    with (folder / "summary.csv").open("w", encoding="utf-8-sig", newline="") as file:
        writer = csv.DictWriter(file, fieldnames=result[0].keys())
        writer.writeheader()
        writer.writerows(result)
    for row in result:
        if row["key"] == "wait" or (
            row["source"].endswith("1280-high.json") and row["key"] == "down"
        ):
            print(
                *(
                    row[k]
                    for k in (
                        "source",
                        "key",
                        "mode",
                        "frames",
                        "fps",
                        "p50",
                        "p95",
                        "cpu",
                        "gpu",
                        "calls",
                        "triangles",
                        "mhz",
                    )
                )
            )


summarize(out / "performance")
refs = [p.name for p in sorted(Path("tasks/assets/character").glob("*.png"))]
template = Path(__file__).with_name("compare.html").read_text("utf8")
(out / "compare.html").write_text(
    template.replace("REFS", json.dumps(refs)).replace(
        "ROWS", json.dumps(read(out / "performance" / "summary.json"))
    ),
    "utf8",
)
summarize(out / "frustum")
for id in ("full", "balanced"):
    d = read(out / "performance" / (id + ".json"))
    print(
        id,
        [
            d[k]
            for k in (
                "fetch",
                "decode",
                "prepare",
                "init",
                "props",
                "compile",
                "firstSubmit",
                "firstVisible",
            )
        ],
    )
    for s in d["tests"][:2]:
        print(s["p"], np.median(s["cpu"]), np.mean(s["ik"]))
