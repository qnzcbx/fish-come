from session import *

with sync_playwright() as pw:
    b = browser(pw, "xe")
    for model in sys.argv[1:] or ["balanced"]:
        p = start(b, model)
        folder = out / "study" / model
        data = {}

        def capture(k, cmd, views=["eye", "side"]):
            data[k] = p.evaluate("()=>{" + cmd + ";return status7()}")
            d = data[k]
            print(
                k,
                d["phase"],
                d.get("IK"),
                d.get("reach"),
                d.get("touch"),
                d["cam"],
                d["matrix"],
                flush=True,
            )
            for v in views:
                photo(p, folder / (k + "-" + v + ".jpg"), v)

        capture("window", "")
        capture("knees", "cam.rotation.x=-1.46;step()")
        capture("watch", 'c.view(0);step();W.toggle();until("InspectWatch")')
        capture(
            "phone", 'W.toggle("phone");until("InspectPhone")', ["eye", "side", "close"]
        )
        p.evaluate(
            """()=>{const v=W.inspect().device.screen.localToWorld(new T.Vector3(16.5,-24,0)).project(cam);window.xy=[(v.x+1)*640,(1-v.y)*360]}"""
        )
        p.mouse.click(*p.evaluate("xy"))
        if p.evaluate('W.state().phase==="TouchPhone"'):
            capture("touch", "step(.05,6)", ["eye", "close"])
        capture(
            "cup",
            'W.cancel(true);step();L.begin("cup");until("Lift")',
            ["eye", "side", "close"],
        )
        capture("hold", 'until("Hold")')
        capture("sip", "L.sip();step(.05,20)")
        capture(
            "pot",
            'W.cancel(true);step();L.begin("pot");until("Lift")',
            ["eye", "side", "close"],
        )
        capture("pour", 'until("Pour")')
        capture(
            "next",
            'W.cancel(true);step();L.begin("next");until("Turn")',
            ["eye", "side", "close"],
        )
        capture("read", 'until("Read")')
        capture(
            "prev",
            'W.cancel(true);step();L.begin("prev");until("Turn")',
            ["eye", "side", "close"],
        )
        capture(
            "down",
            'W.cancel(true);F.stage(2.8,2.5);cam.rotation.set(-1.53,0,0,"YXZ");step(.05,10)',
        )
        capture("bank", "F.stage(2.47,-1.95,true);step()")
        capture("left", "cam.rotation.y=1.35;step()")
        save(folder / "data.json", data)
        print(p.errors)
        p.close()
    b.close()
