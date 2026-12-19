"""检查锁骨、肘、腕、掌骨、扭转链与蒙皮。无 WebGL。"""

import sys

sys.path.insert(0, "scripts/r7")
from session import *

out = Path("artifacts/05-A-R7-AB-2") / sys.argv[1]
assert out.name != "before", "保留调整前数据"
with sync_playwright() as pw:
    b = pw.chromium.launch(args=["--disable-gpu", "--disable-webgl"])
    p = b.new_page()
    p.route(
        "**/cpu-test",
        lambda r: r.fulfill(body="<title>腕部投影</title>", content_type="text/html"),
    )
    p.goto(url + "cpu-test")
    for role in ["balanced"] if "fast" in sys.argv else ["balanced", "tall"]:
        for id in ["standWatch", "seatWatch"]:
            m = p.evaluate(
                "async arg=>(await import('/scripts/ab2/check.js')).measure(arg)",
                [role, id],
            )
            save(out / role / (id + ".json"), m)
            r = m["frames"]
            print(
                role, id, {k: v for k, v in r[60].items() if k != "fingers"}, flush=True
            )
            for key in [
                "swing",
                "turn",
                "axis",
                "jump",
                "gap",
                "shell",
                "slip",
                "table",
            ]:
                a = (min if key in ["gap", "shell", "table"] else max)(
                    (v[key], i) for i, v in enumerate(r) if key in v
                )
                print(key, a, end=" ")
            print(flush=True)
    b.close()
