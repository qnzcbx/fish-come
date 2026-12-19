"""隔离辅助骨及单个形态，结果单位毫米。"""

import sys

sys.path.insert(0, "scripts/ab1")
from lab import *

out = Path("artifacts/05-A-R7-AB-4") / sys.argv[1]
if sys.argv[1] == "oldRig" and out.exists():
    raise RuntimeError("基线已保留，请另选空白目录")
with sync_playwright() as pw:
    b = browser(pw, "xe")
    for role in ["balanced", "tall"]:
        for mode, t, view in [
            ("next", 1.64, "upperLeft"),
            ("prev", 1.18, "arm"),
            ("seatWatch", 1, "arm"),
        ]:
            p = visit(b, mode, role, "&mode=clay")
            d = out / role / mode
            data = p.evaluate(
                "async arg=>(await import('/scripts/ab4/isolate.js')).isolate(arg)",
                [t, view, sys.argv[1] != "oldRig"],
            )
            images = data.pop("images")
            save(d / "report.json", data)
            for k, img in images.items():
                (d / (k + ".jpg")).write_bytes(base64.b64decode(img))
            print(role, mode, data["angles"], data["cases"]["fk"], p.errors, flush=True)
            assert not p.errors
            p.close()
    b.close()
