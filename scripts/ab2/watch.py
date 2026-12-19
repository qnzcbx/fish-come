"""按同一时间轴实拍实验室腕表机位。"""

import sys

sys.path.insert(0, "scripts/ab1")
from lab import *

dest = Path("artifacts/05-A-R7-AB-2")
name = sys.argv[1]
assert name != "before", "保留历史实拍"
with sync_playwright() as pw:
    b = browser(pw, "xe")
    for role in ["balanced"] if "fast" in sys.argv else ["balanced", "tall"]:
        d = dest / name / role
        p = visit(b, "standWatch", role, "&view=quad")
        p.set_viewport_size(dict(width=1420, height=736))
        p.evaluate("dispatchEvent(new Event('resize'))")
        for i in [10] if "fast" in sys.argv else range(28):
            shoot(p, d / str(i), i / 10, ["quad"])
        p.close()
        for case in ["standWatch", "seatWatch"]:
            p = visit(b, case, role)
            shoot(
                p,
                d / case,
                1.0,
                [
                    "eye",
                    "top",
                    "front",
                    "left",
                    "dorsal",
                    "inside",
                    "watch",
                    "arm",
                    "quarter",
                ],
            )
            p.evaluate(
                "document.querySelector('#targets').checked=document.querySelector('#bones').checked=true"
            )
            shoot(p, d / case / "rig", 1.0, ["left", "top"])
            print(name, role, case, p.errors, flush=True)
            assert not p.errors
            p.close()
    b.close()
