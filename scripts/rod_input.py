"""通过浏览器输入检查拖动、触屏、失焦、画质与手部复用。"""

from rod_check import *

out = Path("artifacts/05-A-R1")

folder = out / "input"
folder.mkdir(exist_ok=True)
with sync_playwright() as pw:
    b = browser(pw, "mx")
    p = b.new_page(
        viewport={"width": 1024, "height": 640}, device_scale_factor=1.5, has_touch=True
    )
    p.add_init_script("(" + cabin_bench.init + ")()")
    errors = []
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.on(
        "console", lambda e: errors.append(e.text[:250]) if e.type == "error" else None
    )
    enter(p, "eco", port=5293)
    p.wait_for_function("c.rod?.()&&c.pond?.()?.fish")
    p.evaluate(
        """()=>{window.r=c.rod();window.w=c.walk;window.cam=a.cam;window.rack=()=>{w.stage(.92,2.42);cam.lookAt(.245,1.35,2.31)};c.env.preview(10,"clear");rack()}"""
    )
    log = []

    def check(label):
        row = p.evaluate(
            "({w:w.state(),r:r.state(),watch:c.watch.state(),audio:c.watch.life.sound.stats(),voices:c.watch.life.sound.mix?.voices,metrics:c.metrics(),physics:r.t.errors()})"
        )
        log.append([label, row])
        save(folder / "log.json", log)
        print(label, row["r"]["phase"], row["w"]["seat"], flush=True)

    def wait(expr):
        p.wait_for_function("()=>" + expr, timeout=75000)

    def phase(name):
        wait(f"r.state().phase==='{name}'")

    p.mouse.move(512, 320)
    p.mouse.down()
    p.mouse.move(586, 320, steps=6)
    p.mouse.up()
    p.wait_for_timeout(400)
    phase("Idle")
    check("拖动不拿竿")
    p.evaluate("w.stage(-.74,2.41);cam.lookAt(.245,1.35,2.31)")
    assert p.evaluate("w.state().target!=='rod'")
    p.evaluate("w.stage(2.87,2.41);cam.lookAt(.245,1.35,2.31)")
    assert p.evaluate("w.state().target!=='rod'")
    p.evaluate("rack()")
    p.touchscreen.tap(512, 320)
    phase("CarryRod")
    check("触屏拿竿")
    p.evaluate("rack()")
    p.mouse.click(512, 320)
    phase("Idle")
    check("点击归还")
    p.evaluate("w.stage(1.61,-1.81);cam.lookAt(2.47,-.05,-1.905)")
    p.touchscreen.tap(512, 320)
    wait("w.seat==='FishingBench'")
    check("触屏坐下")
    shot(p, folder, "empty")
    for key, stage in [("b", "InspectPhone"), ("t", "InspectWatch")]:
        p.keyboard.press(key)
        wait(f"c.watch.state().phase==='{stage}'")
        shot(p, folder, stage)
        check(stage)
        p.keyboard.press("Escape")
        wait("!c.watch.active()")
    p.keyboard.press("e")
    wait("w.seat==='Standing'")
    p.evaluate("rack()")
    p.keyboard.press("e")
    phase("CarryRod")
    p.evaluate("w.stage(1.61,-1.81);cam.lookAt(2.47,-.05,-1.905)")
    p.mouse.click(512, 320)
    wait("w.seat==='FishingBench'")
    p.touchscreen.tap(512, 320)
    phase("ExtendRod")
    for i in range(6):
        p.keyboard.press("e")
    p.keyboard.press("b")
    assert p.evaluate("!c.watch.active()")
    p.evaluate("dispatchEvent(new Event('blur'))")
    phase("HoldRod")
    p.mouse.move(512, 365)
    p.mouse.down(button="right")
    p.mouse.move(596, 310, steps=6)
    p.mouse.up(button="right")
    phase("HoldRod")
    check("右键调向")
    p.mouse.click(512, 320)
    phase("Waiting")
    p.wait_for_timeout(1500)
    shot(p, folder, "dpr")
    p.keyboard.press("q")
    phase("Waiting")
    session = p.context.new_cdp_session(p)
    session.send("Page.setWebLifecycleState", {"state": "frozen"})
    import time

    time.sleep(1.8)
    session.send("Page.setWebLifecycleState", {"state": "active"})
    settle(p, 4)
    phase("Waiting")
    check("后台恢复")
    p.keyboard.press("m")
    p.wait_for_timeout(350)
    check("锁定")
    p.evaluate("document.exitPointerLock()")
    settle(p)
    for h, kind in [(18.5, "heavy"), (22, "clear"), (10, "clear")]:
        p.keyboard.press("p")
        p.evaluate("a=>c.env.preview(...a)", [h, kind])
        settle(p, 5)
        phase("Waiting")
        check(kind + str(h))
    shot(p, folder, "low")
    p.keyboard.press("Escape")
    phase("HoldRod")
    p.keyboard.press("Escape")
    phase("CarryRod")
    p.keyboard.press("q")
    wait("w.seat==='Standing'")
    p.keyboard.press("2")
    phase("Idle")
    p.keyboard.press("r")
    wait("w.seat==='DeskSeat'")
    settle(p)
    check("机位切换")
    p.wait_for_timeout(850)
    assert p.evaluate(
        "!r.hands&&c.watch.life.sound.mix.voices===0&&w.seat==='DeskSeat'"
    )
    check("音源结束")
    save(folder / "errors.json", errors)
    assert not errors, errors
    b.close()
