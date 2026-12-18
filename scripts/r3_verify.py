"""检查同轨迹实拍数据。任何逐帧阈值都只作为回看画面的定位依据。"""

import json
from pathlib import Path
from math import dist
from pond_check import save

out = Path("artifacts/05-A-R3")


def read(path):
    return json.loads((out / path).read_text(encoding="utf8"))


def bounds(values):
    return [min(values), max(values)]


summary = {}
frames = []
for file in sorted((out / "final").glob("*/data.json")):
    key = file.parent.name
    data = read(file.relative_to(out))
    rows = data["rows"]
    if key.endswith("0"):
        old = read(f"before/{key}/data.json")
        assert all(old[k] == data[k] for k in ("fov", "near", "aspect", "hz"))
        assert len(rows) == len(old["rows"])
        for i, (x, y) in enumerate(zip(old["rows"], rows)):
            assert x["phase"] == y["phase"] and dist(x["eye"], y["eye"]) < 1e-5, (
                key,
                i,
            )
            assert max(abs(x[k] - y[k]) for k in ("pitch", "yaw")) < 1e-5, (key, i)
        if key in ("carry0", "left0", "right0"):
            assert dist(rows[0]["viewEye"], rows[0]["eye"]) < 1e-5
    for i, r in enumerate(rows):
        a = r["audit"]
        assert (
            a["near"] > data["near"] * 1000 and a["gap"] < 0.001 and a["normal"] < 1e-5
        ), (key, i)
        assert r["drift"] < 0.0001, (key, i)
        for s in a["sides"]:
            assert (
                max(s["jointError"], abs(s["upper"] - 298), abs(s["fore"] - 250))
                < 0.001
            ), (key, i)
            assert s["volume"] > 0 and s["diameter"] > 95, (key, i)
    frames.extend(rows)
assert len(frames) == 795
assert read("studio/structure.json")["edges"] == [[2] * 32] * 2
summary["frames"] = len(frames)
for k in ("near", "gap", "normal"):
    summary[k] = bounds([r["audit"][k] for r in frames])
for k in ("volume", "area", "diameter", "jointError"):
    summary[k] = bounds([s[k] for r in frames for s in r["audit"]["sides"]])
summary["eyeOffsetMm"] = max(dist(r["eye"], r["viewEye"]) * 1000 for r in frames)
summary["driftMm"] = max(r["drift"] * 1000 for r in frames)
for pose, rows in read("volume.json").items():
    assert len(rows) == 841
    for k in [0, 1]:
        v = [r["sides"][k]["volume"] for r in rows]
        delta, i = max((abs(y / x - 1), i) for i, (x, y) in enumerate(zip(v, v[1:])))
        assert delta < 0.2
        summary[f"pose{pose}-side{k}"] = dict(
            volume=bounds(v),
            step=delta,
            index=i,
            elbowStepMm=dist(rows[i]["elbows"][k], rows[i + 1]["elbows"][k]),
        )
save(out / "audit.json", summary)
print(summary)
