"""按最终蒙皮顶点测量支撑、桌底及关节空间，单位毫米和度。"""

import sys

sys.path.insert(0, "scripts/r7")
from session import *

out = Path("artifacts/05-A-R7-AB-4") / sys.argv[1]
if sys.argv[1] == "baseline" and out.exists():
    raise RuntimeError("基线已保留，请另选空白目录")
with sync_playwright() as pw:
    b = pw.chromium.launch(args=["--disable-gpu", "--disable-webgl"])
    p = b.new_page()
    p.route(
        "**/cpu-test",
        lambda r: r.fulfill(body="<title>阅读净空</title>", content_type="text/html"),
    )
    p.goto(url + "cpu-test")
    for role in ["balanced", "tall"] if "both" in sys.argv else ["balanced"]:
        for mode in ["next", "prev"]:
            data = p.evaluate(
                "async arg=>(await import('/scripts/ab4/space.js')).inspect(arg)",
                [role, mode, "full" in sys.argv],
            )
            save(out / role / (mode + ".json"), data)
            print(role, mode, flush=True)
            for k, rows in data["sweep"].items():
                r = rows[0]
                print(
                    k,
                    *[
                        r["gaps"].get(v)
                        for v in [
                            "edge",
                            "thigh",
                            "drawer",
                            "open",
                            "cushion",
                            "abdomen",
                        ]
                    ],
                    *[r["R"][v] for v in ["bend", "wrist", "spare"]],
                )
            print(data["sweep"]["10-12"][0])
            for key in [
                "arms",
                "sleeve",
                "right",
                "shoeL",
                "shoeR",
                "heel",
                "drawer",
                "cushion",
            ]:
                print(
                    key,
                    min(
                        (r["gaps"].get(key, 999), round(r["t"], 3))
                        for r in data["frames"]
                    ),
                    end=" ",
                )
            print(flush=True)
    b.close()
