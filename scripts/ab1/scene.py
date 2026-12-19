"""使用正式状态机和定步实拍，基线与修订共用脚本。"""

import sys, subprocess

sys.path.insert(0, "scripts/r7")
from session import *

out = Path("artifacts/05-A-R7-AB-1")


def capture(b, role):
    base = role == "base"
    if base:
        subprocess.run(["git", "diff", "--quiet", "3dc7c50", "--", "src"], check=True)
        assert not (out / "base/scene.json").exists(), "已有历史实拍，禁止覆盖"
    p = start(b, "balanced" if base else role)
    p.evaluate("r.setPixelRatio(1);r.setSize(704,396,false)")
    meta = {}

    def take(name, count, init="", cmd="", interval=6):
        print(role, name, flush=True)
        p.evaluate("()=>{" + init + "}")
        rows = []
        for i in range(count):
            row = p.evaluate(
                "i=>{"
                + cmd
                + ";step(1/60,"
                + str(interval)
                + ");return {...status7(),spread:L.p.paper.spread}}",
                i,
            )
            rows.append(row)
            for view in ["eye", "side"]:
                photo(p, out / role / name / view / f"{i}.jpg", view)
        print(rows[-1]["phase"], rows[-1]["spread"], flush=True)
        meta[name] = rows
        save(out / role / "scene.json", meta)

    seat = "c.view(0);step(.05,6);"
    stand = "F.stage(2.59,2.84);cam.rotation.set(-.18,0,0,'YXZ');step(.05,6);"
    for posture, init in [("stand", stand), ("seat", seat)]:
        take(posture + "Watch", 22, init + "W.toggle()", "if(i===13)W.toggle()")
        take(posture + "Phone", 13, init + "W.toggle('phone')")
        xy = p.evaluate(
            """()=>{const v=W.inspect().device.screen.localToWorld(new T.Vector3(16,-24,0)).project(cam);return [(1+v.x)*640,(1-v.y)*360]}"""
        )
        p.mouse.click(*xy)
        take(posture + "Tap", 16, interval=3)
        assert p.evaluate("W.inspect().device.ui.app.state.page") == "shop"
        take(posture + "Lower", 9, "W.toggle('phone')")
        p.evaluate("W.inspect().device.ui.app.run('home')")
    for task in ["next", "prev"]:
        take(task, 36, seat + f"L.begin('{task}')")
        assert p.evaluate("W.state().phase") == "Read"
        p.evaluate("W.cancel(true);step()")
    if not base:
        take(
            "bank",
            13,
            seat
            + "F.stage(2.47,-1.95,true);cam.rotation.set(-.24,0,0,'YXZ');step();W.toggle()",
        )
        take(
            "outside",
            12,
            "W.cancel(true);F.stage(2.8,6.9);cam.rotation.set(-.19,0,0,'YXZ');step();W.toggle()",
        )
        take("dusk", 13, seat + "c.env.preview(18);c.env.update(.06);W.toggle('phone')")
        take(
            "night",
            32,
            "W.cancel(true);c.view(0,true);c.env.update(.06);step();W.toggle()",
            "if(i===11)W.toggle('phone')",
        )
        take(
            "cancel",
            20,
            seat + "W.toggle('phone')",
            "if(i===5)W.cancel();if(i===11)W.toggle();if(i===14)W.cancel()",
        )
        take(
            "cup",
            20,
            seat + "L.begin('cup')",
            "if(i===10)L.sip();if(i===17)W.cancel()",
            12,
        )
        take("pot", 30, seat + "L.p.drink.state.sip(52);L.begin('pot')", interval=15)
    assert not p.errors, p.errors
    p.close()


with sync_playwright() as pw:
    b = browser(pw, "xe")
    for role in sys.argv[1:] or ["balanced", "tall"]:
        capture(b, role)
    b.close()
