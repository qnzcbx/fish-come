"""仅采样骨骼，不创建 WebGL 上下文。"""

import sys

sys.path.insert(0, "scripts/r7")
from session import *

dest = Path(os.environ.get("R7_OUTPUT", "artifacts/05-A-R7-AB-1")) / "measure"
with sync_playwright() as pw:
    b = pw.chromium.launch(args=["--disable-gpu", "--disable-webgl"])
    p = b.new_page()
    p.route(
        "**/cpu-test",
        lambda r: r.fulfill(body="<title>骨骼测试</title>", content_type="text/html"),
    )
    p.goto(url + "cpu-test")
    for role in ["balanced"] if "one" in sys.argv else ["balanced", "tall"]:
        for name in ["seatWatch", "standWatch", "seatTap", "standTap", "next", "prev"]:
            if len(sys.argv) > 1 and name not in sys.argv and "all" not in sys.argv:
                continue
            for d in (
                [0.28, 0.22, 0.32] if "Tap" in name and "dist" in sys.argv else [0.28]
            ):
                m = p.evaluate(
                    "async arg=>(await import('/scripts/ab1/measure.js')).scan(arg)",
                    [role, name, d],
                )
                save(dest / (role + name + str(round(100 * d)) + ".json"), m)
                rows = m["rows"]
                gaps = [
                    min([r["gap"][i] for r in rows if "gap" in r] or [0])
                    for i in [0, 1]
                ]
                print(
                    role,
                    name,
                    d,
                    "最大角",
                    round(m["max"], 2),
                    m["axis"],
                    round(m["worst"], 2),
                    "腕差",
                    m["maxIK"],
                    "指差",
                    max([round(r[2], 3) for r in m["grid"]] or [0]),
                    "净空",
                    gaps,
                    "跳变",
                    len(m["spikes"]),
                    flush=True,
                )
                assert (
                    not m["spikes"]
                    and m["maxIK"] < 1
                    and all(v[2] < 1 for v in m["grid"])
                )
                if name in ["prev", "next"]:
                    assert min(gaps) > 0
                    assert all(
                        max(r["contact"][:2]) < 2
                        for r in rows
                        if "contact" in r and 1.35 <= r["t"] <= m["releaseTime"] + 0.01
                    )
                    for i in [0, 1]:
                        a = min(
                            [r for r in rows if "table" in r],
                            key=lambda r: r["table"][i][0],
                        )
                        assert a["table"][i][0] > 0
                        print("桌面", a["t"], a["table"][i], a["ForeR"])
                    for r in rows:
                        if "contact" in r and 1.17 < r["t"] <= m["releaseTime"] + 0.01:
                            print(
                                round(r["t"], 2),
                                r["ik"],
                                r["degrees"],
                                r["contact"][:2],
                                r["side"],
                            )
    b.close()
