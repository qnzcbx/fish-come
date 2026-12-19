"""用实际界面及 JSON 导入导出核验固定、调节、隔离、复位。"""

import sys

sys.path.insert(0, "scripts/ab1")
from lab import *

dest = Path("artifacts/05-A-R7-AB-4/editor")
dest.mkdir(parents=True, exist_ok=True)
with sync_playwright() as pw:
    b = browser(pw, "xe")
    for role in ["balanced", "tall"]:
        p = visit(b, "next", role, "&view=high&t=1.64")
        p.set_viewport_size({"width": 1280, "height": 780})
        p.evaluate(
            """()=>{daily.hide(false);daily.go(1.64);document.querySelector("#joint").closest("details").open=true}"""
        )

        def snap():
            return p.evaluate("daily.editor.capture()")

        first = snap()
        p.locator("#freeze").click()
        assert not p.is_checked("#solveIK")
        p.evaluate("daily.go(2.7)")
        assert snap() == first
        for key in ["aux", "rolls", "morph", "blades", "keyReachL", "keyBendR"]:
            p.evaluate("k=>document.getElementById(k).click()", key)
            assert first["bones"]["ForeR"] == snap()["bones"]["ForeR"]
            p.evaluate("k=>document.getElementById(k).click()", key)
        for n in [
            "UpperL",
            "ForeL",
            "HandL",
            "ClavL",
            "Spine",
            "Thorax",
            "UpperR",
            "ClavR",
            "HandR",
            "ForeR",
        ]:
            p.select_option("#joint", n)
            p.evaluate(
                """()=>{axis0.value=12;axis0.dispatchEvent(new Event('input'))}"""
            )
            assert snap()["bones"][n] != first["bones"][n]
            p.click("#one")
            assert snap()["bones"] == first["bones"]
        p.evaluate(
            """()=>{axis1.value=18;axis1.dispatchEvent(new Event('input'));axes.click();targets.click();bones.click()}"""
        )
        p.evaluate('document.getElementById("joint").scrollIntoView({block:"center"})')
        p.screenshot(path=dest / (role + ".png"))
        now = snap()
        with p.expect_download() as ready:
            p.click("#exportPose")
        file = dest / (role + ".json")
        ready.value.save_as(file)
        p.click("#resetPose")
        assert p.is_checked("#solveIK")
        p.evaluate("daily.go(1.18)")
        p.set_input_files("#filePose", file)
        p.wait_for_function("daily.editor.locked")
        assert snap() == now
        p.click("#comparePose")
        ref = snap()["bones"]
        delta = max(
            (abs(x - y), name)
            for name, row in first["bones"].items()
            for x, y in zip(row, ref[name])
        )
        print(role, "回到原解的最大局部分量差", delta, flush=True)
        assert delta[0] < 1e-7, delta
        p.click("#comparePose")
        assert snap() == now
        p.click("#live")
        p.uncheck("#rolls")
        p.evaluate("daily.go(1.38)")
        assert snap()["time"] == 1.38
        print(role, p.errors, flush=True)
        assert not p.errors
        p.close()
    b.close()
