"""核对正式首屏的请求、旧动作状态以及两份离线对照页面。"""

from verify import D, B, save, browser, sync_playwright
from cabin_bench import page
from pathlib import Path

with sync_playwright() as pw:
    b = browser(pw, "xe")
    result = {}
    for port in (5184, 5284):
        (D / "game").mkdir(exist_ok=True, parents=True)
        requests = []
        p = page(b)
        p.on("request", lambda req: requests.append(req.url))
        p.goto(
            f"http://127.0.0.1:{port}/?q=low&no-flash"
            + ("&profile" if port == 5184 else ""),
            timeout=90000,
        )
        p.wait_for_function(
            "samples.visible && samples.hand && samples.frames.length >= 12",
            timeout=120000,
        )
        n = len(requests)
        actions = []
        if port == 5184:
            p.wait_for_function("window.cabin?.metrics().full", timeout=120000)
            for k, phase in [
                ("t", "InspectWatch"),
                ("Escape", "Idle"),
                ("b", "InspectPhone"),
                ("Escape", "Idle"),
            ]:
                p.keyboard.press(k)
                p.wait_for_function("cabin.watch.state().phase==='" + phase + "'")
                actions.append(phase)
                if phase != "Idle":
                    p.screenshot(path=D / "game" / (phase + ".jpg"))
        extra = [
            u
            for u in requests
            if any(
                k in u
                for k in (
                    "/art/figure/",
                    "/lab/figure/",
                    "/assets/character/",
                    "body-lab",
                    "body-r3",
                )
            )
        ]
        result[str(port)] = dict(
            total=len(requests),
            ready=n,
            unexpected=extra,
            actions=actions,
            errors=p.errors,
        )
        print(port, result[str(port)], flush=True)
        assert not extra and not p.errors
        p.close()
    assert not any(
        x.name.startswith(("angler", "quaternius", "makehuman", "body-lab", "body-r3"))
        for x in Path("dist").rglob("*")
    )
    for d in (B, Path("artifacts/05-A-R5")):
        p = page(b)
        p.goto((d / "compare.html").resolve().as_uri())
        p.wait_for_function("Array.from(document.images).every(i=>i.naturalWidth>0)")
        p.click("#wipe")
        p.click("#flip")
        p.select_option("#film", value="12")
        p.click("#next")
        p.wait_for_function("document.getElementById('b').naturalWidth===680")
        assert p.input_value("#time") == "1"
        p.click("#prev")
        p.click("#go")
        p.wait_for_function("Number(document.querySelector('#time').value)>0")
        p.click("#go")
        result[d.name] = dict(images=p.locator("#left option").count(), errors=p.errors)
        assert not p.errors
        p.close()
    save(D / "isolation.json", result)
    b.close()
