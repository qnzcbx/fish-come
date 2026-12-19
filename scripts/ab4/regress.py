"""同场景同帧检查两套体型、基础动作和道具，记录浏览器序列。"""

import sys

sys.path.insert(0, "scripts/ab1")
from lab import *

out = Path("artifacts/05-A-R7-AB-4")
with sync_playwright() as pw:
    b = browser(pw, "xe")
    for role in ["balanced", "tall"]:
        for mode in [
            "idle",
            "relax",
            "reach",
            "abduct",
            "standWatch",
            "seatWatch",
            "seatPhone",
            "standPhone",
            "next",
            "prev",
        ]:
            p = visit(b, mode, role)
            d = out / "poses" / role / mode
            if mode in ["next", "prev"]:
                for k in range(41):
                    shoot(p, d / str(k), min(k / 10, 3.97), ["material", "reading"])
            else:
                t = p.evaluate("daily.start")
                shoot(p, d, t, ["material", "quarter", "right", "eye", "arm"])
                p.evaluate("""()=>{document.getElementById('mode').value='clay'}""")
                shoot(p, d / "clay", t, ["quarter", "right", "arm"])
                if mode == "idle":
                    p.evaluate(
                        """()=>{daily.editor.freeze();document.querySelector("#joint").value="ForeL";axis0.value=-58;axis0.dispatchEvent(new Event("input"))}"""
                    )
                    shoot(p, d / "fk", t, ["quarter", "right", "arm"])
                if mode == "abduct":
                    for i, t in enumerate([2, 3, 3.517, 4, 5, 6]):
                        shoot(p, d / str(i), t, ["front"])
            print(role, mode, p.errors, flush=True)
            assert not p.errors
            p.close()
    b.close()
