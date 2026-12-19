"""正常帧循环中的默认入口、真实按键及昼夜校片。"""

from session import *

with sync_playwright() as pw:
    b = browser(pw, "xe")
    p = page(b)
    p.set_viewport_size(dict(width=1600, height=900))
    p.route_web_socket("**/*", lambda ws: None)
    p.goto(url + "?hour=10", timeout=120000)
    p.wait_for_function(
        "window.cabin?.watch.avatar&&cabin.metrics().full", timeout=90000
    )
    assert p.evaluate("cabin.watch.avatar.id") == "balanced"

    def shot(key):
        p.wait_for_timeout(350)
        p.screenshot(path=out / "live" / (key + ".png"), timeout=60000)

    def phase(state):
        p.wait_for_function(
            "cabin.watch.state().phase==='" + state + "'", timeout=20000
        )

    shot("window")
    p.mouse.move(720, 482)
    p.mouse.down()
    p.mouse.move(720, 650, steps=8)
    p.mouse.up()
    shot("desk")
    p.keyboard.press("r")
    p.keyboard.press("t")
    phase("InspectWatch")
    shot("day")
    p.keyboard.press("n")
    p.wait_for_function("cabin.metrics().night")
    shot("night")
    p.keyboard.press("Escape")
    phase("Idle")
    p.keyboard.press("n")
    p.locator("button.phone").click()
    phase("InspectPhone")
    shot("phone")
    p.keyboard.press("Escape")
    phase("Idle")
    p.locator("button.watch").click()
    phase("InspectWatch")
    p.keyboard.press("Escape")
    phase("Idle")
    assert not p.errors, p.errors
    print("默认人物、拖动、键盘与界面按钮通过")
    p.close()
    b.close()
