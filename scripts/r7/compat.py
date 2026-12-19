"""用生产资源验证延迟、失败和重新装载，再串行检查保留的实验室。"""

from session import *

result = out / "qa" / "compat.json"
log = json.loads(result.read_text("utf8")) if result.exists() else {}
with sync_playwright() as pw:
    b = browser(pw, "xe")
    for test in sys.argv[1:] or [
        "delay",
        "fail",
        "studio",
        "preview",
        "loadLab",
        "compare",
    ]:
        p = page(b)
        p.route_web_socket("**/*", lambda ws: None)
        if test in ["delay", "fail"]:

            def route(req):
                if test == "fail":
                    return req.fulfill(status=503, body="测试注入")
                p.evaluate("cabin.watch.toggle('phone');cabin.watch.cancel(true)")
                req.continue_()

            p.route("**/balanced-*.glb", route)
            p.goto("http://127.0.0.1:5284/?profile&q=low", timeout=120000)
            p.wait_for_function(
                "window.cabin?.watch.life&&cabin.metrics().full", timeout=120000
            )
            role, phase = p.evaluate(
                '[cabin.watch.avatar?.id??"r3",cabin.watch.state().phase]'
            )
            assert phase == "Idle" and role == ("r3" if test == "fail" else "balanced")
            p.keyboard.press("t")
            p.wait_for_function(
                "cabin.watch.state().phase==='InspectWatch'", timeout=30000
            )
            if test == "delay":
                p.evaluate(
                    "Object.defineProperty(document,'hidden',{value:true,configurable:true});document.dispatchEvent(new Event('visibilitychange'));delete document.hidden"
                )
            else:
                p.keyboard.press("Escape")
            p.wait_for_function("cabin.watch.state().phase==='Idle'")
            log[test] = [role, phase, p.errors]
            if test == "fail":
                assert all("503" in e for e in p.errors)
        elif test == "compare":
            link = url + "artifacts/05-A-R7-AB/compare.html"
            for shot in (11, 12, 22):
                p.goto(link + f"?shot={shot}&pair=r3&frame=6")
                p.wait_for_function(
                    "Array.from(document.images).every(x=>x.complete&&x.naturalWidth)"
                )
                assert p.locator("figure img").evaluate_all(
                    "imgs=>imgs.map(i=>i.getAttribute('src'))"
                ) == [f"film/{r}/{shot}/eye/6.jpg" for r in ["r3", "balanced"]]
            p.goto(link + "?shot=11&pair=r3&frame=20")
            p.wait_for_function(
                "Array.from(document.images).every(x=>x.complete&&x.naturalWidth)"
            )
            p.locator("main").screenshot(path=out / "phone-pair.png")
            p.goto(link)
            for i in range(1, 23):
                p.select_option("#shots", str(i))
                p.click("#both")
                p.click("#next")
                p.wait_for_function(
                    "Array.from(document.images).every(x=>x.complete&&x.naturalWidth)"
                )
            p.select_option("#shots", "10")
            p.click("#outer")
            p.click("#play")
            p.wait_for_timeout(390)
            p.click("#play")
            log[test] = p.locator("#num").inner_text()
            p.screenshot(path=out / "review.jpg")
        else:
            name = {
                "studio": "body-lab.html",
                "preview": "character-preview.html",
                "loadLab": "character-load.html?model=balanced&shot=down",
            }[test]
            p.goto(url + name, timeout=120000)
            p.wait_for_function("!!window." + test, timeout=120000)
            p.wait_for_timeout(550)
            p.screenshot(path=out / (test + ".jpg"))
            log[test] = p.evaluate("Object.keys(window." + test + ")")
            if test == "preview":
                log["release"] = p.evaluate(
                    "()=>{const before=preview.cacheStats();preview.dispose();return [before,preview.cacheStats()]}"
                )
                assert not log["release"][1]
        if test != "fail":
            assert not p.errors, p.errors
        p.close()
        save(out / "qa" / "compat.json", log)
        print(test, log[test], flush=True)
    b.close()
