"""同机位实拍，历史基线请在 ab93934 的工作树上运行。"""

import sys

sys.path.insert(0, "scripts/ab1")
from lab import *

out = Path("artifacts/05-A-R7-AB-4")


def take(b, stage):
    if stage == "before" and (out / stage).exists():
        raise RuntimeError("基线已保留，请另选空白目录")
    for role in ("balanced", "tall"):
        for mode in ("next", "prev"):
            for mat in (
                ["clay", "cloth"]
                if stage == "before"
                else (["clay"] if stage == "detail" else ["cloth"])
            ):
                p = visit(b, mode, role, "&mode=" + mat)
                p.set_viewport_size({"width": 1240, "height": 620})
                p.evaluate("daily.hide(true)")
                root = out / stage / role / mode
                if stage == "layout":
                    p.set_viewport_size({"width": 900, "height": 450})
                    p.evaluate("daily.hide(true)")
                    for cm in [12, 14, 16]:
                        for shift in [0, 4, 8, 10, 12]:
                            p.evaluate(
                                "([a,b])=>{daily.A.setSeat(a);daily.setup.binding.book.position.z=.50+b/100}",
                                [cm, shift],
                            )
                            shoot(
                                p,
                                root / (str(shift) + "-" + str(cm)),
                                1.18,
                                ["material"],
                            )
                    assert not p.errors
                    p.close()
                    continue
                for t in (
                    [1.18, 1.64]
                    if stage == "detail"
                    else [1.18, 1.64, 1.84, 2.05, 3.42, 0.72, 1.49, 2.45]
                ):
                    views = ["reading"]
                    if t in [1.18, 1.64]:
                        views += [
                            "right",
                            "high",
                            "upperLeft",
                            "arm",
                            "support",
                            "paper",
                        ]
                    if stage not in ["before", "detail"]:
                        views += ["material", "optics"]
                    shoot(p, root / mat / str(t), t, views)
                print(root, mat, p.errors, flush=True)
                assert not p.errors
                p.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        b = browser(pw, "xe")
        take(b, sys.argv[1])
        b.close()
