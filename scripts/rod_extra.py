"""补充窗前俯视、岸凳落脚、实验室轨迹与生产页面操作验证。"""

from rod_visual import *

with sync_playwright() as pw:
    b = browser(pw, "xe")
    p = page(b)
    enter(p, "eco", port=5295)
    p.wait_for_function("c.pond()?.fish.ready||c.pond()?.ready", timeout=90000)
    for name, v in [
        ("window-down", [2.02, 1.65, 0.42, 2.73, -0.03, -1.93, 58]),
        ("feet", [2.13, -0.237, -1.31, 2.78, -0.325, -1.89, 47]),
        ("approach", [1.09, 1.12, -1.27, 2.73, 0.04, -2.16, 61]),
        ("detail", [0.95, 1.26, 2.55, 0.22, 1.27, 2.31, 74]),
    ]:
        move(p, v)
        shot(p, out / "gallery", name)
    assert not p.errors
    p.close()
    p = page(b)
    setup(p, 5295)
    p.select_option("#clip", index=14)
    p.locator("#points").click()
    p.wait_for_timeout(1750)
    shot(p, out / "gallery", "experiment")
    p.evaluate("lab.play(false);lab.seek(14,1.6)")
    p.click("#step")
    settle(p)
    p.select_option("#clip", index=9)
    p.select_option("#view", index=6)
    p.click("#fold")
    settle(p)
    shot(p, out / "gallery", "lab-float")
    p.evaluate("lab.seek(9,0);lab.select(16);lab.isolate(false);lab.focus(-.24,0,1.18)")
    settle(p)
    shot(p, out / "gallery", "body")
    p.evaluate(
        "document.getElementById('points').click();lab.select(0);lab.seek(0,.93)"
    )
    settle(p)
    shot(p, out / "gallery", "reach")
    for name, n, sec in [
        ("lift-off", 0, 1.72),
        ("in", 8, 1.91),
        ("out", 11, 0.84),
        ("folding", 12, 3.1),
        ("put", 13, 1.58),
    ]:
        p.evaluate("([n,s])=>lab.seek(n,s)", [n, sec])
        settle(p)
        shot(p, out / "gallery", name)
    p.evaluate(
        "document.getElementById('fold').hidden=true;lab.seek(9,0);lab.select(7)"
    )
    for j in range(6):
        p.evaluate("j=>lab.focus(j*1.03,-.22,.62)", j)
        settle(p)
        shot(p, out / "gallery", "sinker" + str(j))
    p.evaluate("lab.select(6)")
    for j in range(8):
        print(
            p.evaluate(
                "j=>{lab.seek(8,1.25+j*.12);lab.focus(.2,-.45,1.05);return [j,t.float.y,t.floatAxis.y]}",
                j,
            )
        )
        settle(p)
        shot(p, out / "gallery", "drop" + str(j))
    assert not p.errors
    p.close()
    b.close()
