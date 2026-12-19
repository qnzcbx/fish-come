"""比较母版和运行时关节，汇总实测数据，静态页面不依赖网络。"""

import json, math
from pathlib import Path

d = Path("artifacts/05-A-R7-AB-4")


def read(path):
    return json.loads((d / path).read_text("utf8"))


def distance(p, q):
    return math.dist(p, q) * 1000


def audit(role):
    b = read("rig/" + ("angler" if role == "balanced" else "tall") + ".glb.json")[
        "bones"
    ]
    r = read("newRig/" + role + "/next/report.json")["transforms"]
    assert set(r) == set(b)
    diff = {}
    for name, a in b.items():
        if a["parent"]:
            assert r[name]["parent"] == a["parent"]
        x, y, z = a["head"]
        diff[name] = distance([x, z, -y], r[name]["rest"])
    return max(diff.values())


results = {}
for role in ["balanced", "tall"]:
    for mode in ["next", "prev"]:
        address = role + "/" + mode + ".json"
        initial = read("baseline/" + address)
        final = read("finalSpace/" + address)
        measured = read("measure/" + role + mode + "28.json")
        grid = {}
        for key, rows in final["sweep"].items():
            r = rows[0]
            grid[key] = [
                r["bookGap"],
                r["gaps"]["drawer"],
                r["R"]["spare"],
                r["R"]["bend"],
                r["R"]["wrist"],
                r["gaps"]["coverL"],
            ]
        frames = final["frames"]
        gaps = {
            n: min(row["gaps"].get(n, 999) for row in frames)
            for n in [
                "drawer",
                "rail",
                "slab",
                "thigh",
                "abdomen",
                "cushion",
                "heel",
                "arms",
                "right",
                "sleeve",
                "bandEdge",
                "coverL",
                "cup",
                "pen",
                "shoeL",
                "shoeR",
            ]
        }
        lengths = {
            s + k: [
                min(r[s][k] for r in frames) * 1000,
                max(r[s][k] for r in frames) * 1000,
            ]
            for s in "LR"
            for k in ["upper", "fore"]
        }
        contacts = [r for r in read("pinch/" + address) if r["hold"]]
        info = dict(
            rig=audit(role),
            grid=grid,
            gaps=gaps,
            lengths=lengths,
            clamp=[round(max(r["pads"][i][0] for r in contacts), 3) for i in range(2)],
            side=[
                (
                    min(r["pads"][i][1] for r in contacts),
                    max(r["pads"][i][1] for r in contacts),
                )
                for i in range(2)
            ],
            release=measured["releaseTime"],
            jump=measured["max"],
            reach=[min(r[s]["spare"] for r in frames) for s in "LR"],
            before=initial["sweep"]["0-16"],
            after=final["sweep"]["10-12"],
        )
        results[role + mode] = info
        print(
            role,
            mode,
            info["rig"],
            info["clamp"],
            info["side"],
            max(v[1] - v[0] for v in lengths.values()),
            info["reach"],
        )
        assert (
            min(
                gaps[n]
                for n in (
                    "drawer",
                    "bandEdge",
                    "arms",
                    "coverL",
                    "cup",
                    "pen",
                    "sleeve",
                )
            )
            > 0
        )
        assert max(v[1] - v[0] for v in lengths.values()) < 0.01 and info["rig"] < 0.01
        assert measured["maxIK"] < 1 and measured["max"] < 23 and max(info["clamp"]) < 2
(d / "results.js").write_text(
    "window.results=" + json.dumps(results, ensure_ascii=False, separators=(",", ":")),
    "utf8",
)
(d / "compare.html").write_text(
    Path("scripts/ab4/compare.html").read_text("utf8"), "utf8"
)
