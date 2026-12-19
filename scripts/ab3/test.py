"""同一骨架同帧采集阅读双视图与接触特写。"""

import sys

sys.path.insert(0, "scripts/ab1")
from lab import *

dest = Path("artifacts/05-A-R7-AB-3")
with sync_playwright() as pw:
    b = browser(pw, "xe")
    study = sys.argv[1]
    assert study != "original", "保留原始姿态"
    for role in ["balanced", "tall"] if "both" in sys.argv else ["balanced"]:
        for mode in ["next", "prev"]:
            p = visit(b, mode, role, "&view=reading")
            p.set_viewport_size({"width": 1200, "height": 600})
            p.evaluate("daily.hide(true)")
            d = dest / study / role / mode
            print(d, flush=True)
            if study == "final":
                if mode == "next":
                    for cm in [0, 5, 8, 10, 12, 15, 16, 18, 20, 22]:
                        p.evaluate("cm=>daily.A.setSeat(cm)", cm)
                        shoot(p, d / "distance" / str(cm), 1.35, ["reading", "right"])
                    p.evaluate("daily.A.setSeat()")
                for i in range(81):
                    shoot(p, d / "play" / str(i), i / 20, ["reading"])
            for i, t in enumerate(
                [0.36, 0.72, 1.18, 1.35, 1.61, 1.84, 2.04, 2.25, 3.42]
            ):
                shoot(
                    p,
                    d / str(i),
                    t,
                    ["reading", "right", "paper", "arm", "wrist", "support", "watch"]
                    if study == "final"
                    else ["reading", "right", "paper", "support"],
                )
            assert not p.errors, p.errors
            p.close()
    b.close()
