"""操作真实按钮，验收开发与生产隔离、独立摄影棚和图录。"""

from visual import *
import re

results = {}
with sync_playwright() as pw:
    b = browser(pw, "xe")

    def open_page(path):
        p = page(b)
        p.route_web_socket("**/*", lambda ws: None)
        requests = []
        warnings = []
        p.on("request", lambda r: requests.append(r.url))
        p.on(
            "console",
            lambda m: warnings.append(m.text[:220]) if m.type == "warning" else None,
        )
        p.goto(path, timeout=120000)
        results[path] = dict(errors=p.errors, warnings=warnings, requests=requests)
        return p

    for address in [url, "http://127.0.0.1:5284/"]:
        p = open_page(address)
        p.wait_for_function(
            "samples.visible&&samples.hand&&samples.frames.length>14", timeout=120000
        )
        if address == url:
            p.wait_for_function("cabin.metrics().full")
            for key, phase in [
                ("t", "InspectWatch"),
                ("Escape", "Idle"),
                ("b", "InspectPhone"),
                ("Escape", "Idle"),
            ]:
                p.keyboard.press(key)
                p.wait_for_function("cabin.watch.state().phase==='" + phase + "'")
        assert not any(
            re.search(
                r"/(art/figure|character-core|characters/angler|lab/figure|lab/r6|assets/character)/",
                u,
            )
            for u in results[address]["requests"]
        )
        p.close()
    assert not any(
        x.name.startswith(
            (
                "angler",
                "balanced",
                "tall",
                "character-load",
                "character-preview",
                "body-lab",
                "makehuman",
                "quaternius",
            )
        )
        for x in Path("dist").rglob("*")
    )
    p = open_page(url + "character-preview.html")
    p.wait_for_function("!!window.preview")
    left = p.locator("section").first
    left.locator("select").first.select_option("abduct")
    left.locator("select").last.select_option("training")
    for t in ["看镜头", "右手抓握", "隐藏", "显示", "销毁", "重建"]:
        left.get_by_text(t, exact=True).click()
    p.wait_for_function("preview.actors[0]?.outfit==='training'")
    assert p.evaluate(
        "preview.actors[1].clip==='extend'&&preview.actors[0].clip==='abduct'"
    )
    p.screenshot(path=out / "body-variants" / "recreated.jpg")
    for section in p.locator("section").all():
        section.locator("select").last.select_option("training")
        section.locator("select").first.select_option("idle")
    p.wait_for_function("preview.actors.every(a=>a.clip==='idle' && a.time>.45)")
    p.screenshot(path=out / "body-variants" / "training.jpg")
    assert not any(
        re.search(r"/(world|environment|pond|rod|walk|life|hands|phone)/", u)
        for u in results[url + "character-preview.html"]["requests"]
    )
    p.close()
    p = open_page(url + "body-lab.html")
    p.wait_for_function("!!window.studio")
    for mode in [4, 0, 5, 6, 7, 3, 2, 1, 0]:
        p.evaluate("mode=>studio.show({mode,view:8,pose:1})", mode)
    for model in ["makehuman", "quaternius", "tall", "base", "angler"]:
        p.evaluate("model=>studio.show({model,view:8,pose:9})", model)
    await_img = (
        "Array.from(document.images).filter(e=>e.src).every(e=>e.naturalWidth>0)"
    )
    p.get_by_text("美术参考", exact=True).click()
    for i in range(1, 16):
        p.locator("#ref").select_option(index=i)
        p.wait_for_function(await_img)
    p.close()
    p = open_page(url + "artifacts/05-A-R6/compare.html")
    for idx in range(5):
        p.select_option("#group", index=idx)
        for j in range(p.locator("#item option").count()):
            p.select_option("#item", index=j)
            p.wait_for_function(await_img)
        p.click("#next")
        p.click("#prev")
    p.select_option("#group", index=3)
    p.select_option("#left", "full")
    p.wait_for_function(await_img)
    p.screenshot(path=out / "review.jpg")
    p.close()
    save(out / "architecture" / "accept.json", results)
    print(
        [
            (k, len(v["requests"]), v["errors"], len(v["warnings"]))
            for k, v in results.items()
        ]
    )
    assert all(not item["errors"] for item in results.values())
    b.close()
