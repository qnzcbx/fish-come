from session import *


def report(p, key, count=140):
    d = p.evaluate("v=>track(...v)", [key, count])
    rows = d["samples"]
    print(
        key,
        len(rows),
        "worst",
        round(d["worst"]),
        d["maxKey"],
        "ik",
        max(i["error"] for i in rows),
        "gaps",
        [min(i["gap"][j] for i in rows if i["gap"]) for j in [0, 1]],
        "matrix",
        round(d["matrix"], 6),
        [i["proximity"] for i in rows if "proximity" in i],
        flush=True,
    )
    assert len(rows) > 12 and max(i["error"] for i in rows) < 2, (
        key,
        "腕点未达到接触范围",
    )
    assert d["matrix"] < 0.0001 and d["worst"] < 60, (key, "物件跳变或骨骼突转")
    assert min(min(i["gap"]) for i in rows if i["gap"]) > -3, (key, "穿桌")
    return d


with sync_playwright() as pw:
    b = browser(pw, "xe")
    for model in sys.argv[1:] or ["balanced", "tall"]:
        p = start(b, model)
        p.evaluate(Path("scripts/r7/probe.js").read_text("utf8"))
        data = {}
        dest = out / "contact" / model
        data["desk"] = p.evaluate("feet()")
        print(model, data["desk"], flush=True)
        p.evaluate('W.toggle("phone");until("InspectPhone");step()')
        data["phone"] = p.evaluate("objectGap('phone')")
        print(data["phone"])
        for x, y in [(251, 482), (170, 678), (85, 483), (60, 80)]:
            xy = p.evaluate(
                """([x,y])=>{const v=W.inspect().device.screen.localToWorld(new T.Vector3((x/340-.5)*67,(.5-y/720)*142,0)).project(cam);return [(1+v.x)*640,(1-v.y)*360]}""",
                [x, y],
            )
            p.mouse.click(*xy)
            assert p.evaluate("W.state().phase") == "TouchPhone", xy
            # 按下时不触发业务，等指腹接近屏幕后只触发一次。
            ui = "W.inspect().device.ui.app.state"
            before = p.evaluate(ui + ".version")
            p.evaluate("step(.05,5)")
            assert p.evaluate(ui + ".version") == before
            info = p.evaluate(
                "()=>{step(.05);return [status7(),W.inspect().device.ui.app.state.page]}"
            )
            assert info[0]["touch"] < 1
            assert info[1] == {251: "shop", 170: "home", 85: "inbox", 60: "home"}[x]
            assert p.evaluate(ui + ".version") == before + 1
            print("tap", info[0].get("touch"), info[1], flush=True)
            data[str(x)] = info
            if x == 251:
                photo(p, dest / "tap.jpg")
                photo(p, dest / "close.jpg", "close")
            p.evaluate("until('InspectPhone');step()")
            assert p.evaluate(ui + ".version") == before + 1
            if x == 251:
                p.mouse.wheel(0, 90)
                p.wait_for_function(ui + ".offset>0", timeout=7000)
                data["scroll"] = p.evaluate(ui + ".offset")
                p.mouse.wheel(0, -120)
                p.wait_for_function(ui + ".offset===0", timeout=7000)
                p.evaluate("step()")
        p.evaluate("W.cancel(true);step()")
        for key in ["cup", "pot", "next", "prev"]:
            p.evaluate("k=>{W.cancel(true);step();L.begin(k)}", key)
            data[key] = report(p, key)
            if key == "cup":
                p.evaluate("L.sip()")
                data["sip"] = report(p, "sip")
                p.evaluate("W.cancel()")
                data["return"] = report(p, "return")
        p.evaluate("W.cancel(true);F.stage(2.47,-1.95,true);step()")
        data["bank"] = p.evaluate("feet()")
        print("bank", data["bank"])
        for key in ["cup", "pot", "next", "prev"]:
            p.evaluate(
                'k=>{W.cancel(true);if(k==="pot")L.p.drink.state.sip(52);F.stage(k==="cup"||k==="pot"?2.58:2.34,1.27);cam.rotation.set(-.58,0,0,"YXZ");step(.05,20);L.begin(k)}',
                key,
            )
            data["standing-" + key] = report(p, key)
        save(dest / "check.json", data)
        for pose in ["desk", "bank"]:
            info = data[pose]
            assert (
                max(map(abs, info["sole"])) < 2
                and abs(info["seat"]) < 2
                and info["knee"] > 0
            )
        assert "60" in data and data["60"][1] == "home" and not p.errors
        print(p.errors)
        p.close()
    b.close()
