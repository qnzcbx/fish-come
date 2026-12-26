"""在断网的 Chromium 里切换真实三维视图、原头与装配和静态链接。"""

import argparse
import hashlib
import io
import json
from pathlib import Path

import numpy as np
from PIL import Image
from playwright.sync_api import sync_playwright

WEB = Path(__file__).resolve().parent
ROOT = WEB.parent
OUT = WEB / "checks"
OUT.mkdir(exist_ok=True)


def inspect(page, save_screens):
    errors, warnings, requests = [], [], []
    snapshots, links, downloads = {}, set(), []
    page.on("pageerror", lambda e: errors.append(str(e)))
    navigation_downloads = set()

    def failed(r):
        # Chromium 将交给下载管理器的导航记为 ERR_ABORTED，文件在下方逐字节核对。
        if r.url in navigation_downloads and r.is_navigation_request() and r.failure == "net::ERR_ABORTED":
            return
        errors.append((r.url, r.failure))

    page.on("requestfailed", failed)
    page.on("request", lambda r: requests.append(r.url) if r.url.startswith("http") else None)

    def log(m):
        if m.type == "error":
            errors.append(m.text)
        if m.type == "warning":
            warnings.append(m.text)

    page.on("console", log)

    def ready(name):
        page.wait_for_function("key=>document.querySelector('canvas').dataset.current===key", arg=name)
        page.wait_for_function("document.getElementById('message').hidden")
        frame()

    def frame():
        page.wait_for_function("Array.from(document.images).every(i=>i.complete&&i.naturalWidth)")
        page.evaluate("()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))")
        assert not errors, errors

    def capture(name):
        frame()
        page.wait_for_timeout(250)
        pic = page.screenshot(type="jpeg", quality=95)
        if save_screens:
            (OUT / (name + ".jpg")).write_bytes(pic)
        rgb = np.asarray(Image.open(io.BytesIO(pic)).convert("RGB"))
        if name in {"01-body", "02-side", "03-back", "04-face", "05-no-hair", "06-clay", "07-pair", "12-mobile"}:
            for cell in page.locator("[data-model]").all():
                r = cell.bounding_box()
                x, y, w, h = (r[k] for k in ("x", "y", "width", "height"))
                crop = rgb[int(y + 0.24 * h) : int(y + 0.8 * h), int(x + 0.27 * w) : int(x + 0.73 * w)]
                assert np.std(crop) > 4, (name, cell.get_attribute("data-model"))
                if name in {"01-body", "02-side", "03-back", "12-mobile"}:
                    # 检查额顶和足底没有贴边。只取中央投影，避开角落的控件。
                    center = rgb[int(y + 3) : int(y + h - 3), int(x + 0.31 * w) : int(x + 0.69 * w)]
                    assert np.percentile(center[:3], 5) > 125 and np.percentile(center[-3:], 5) > 95, (name, x)
                if name in {"04-face", "05-no-hair", "06-clay"}:
                    warmth = crop[:, :, 0].astype(float) - crop[:, :, 2]
                    if name == "06-clay":
                        assert abs(np.mean(warmth)) < 15
                    else:
                        assert np.percentile(warmth, 85) > 15
        snapshots[name] = hashlib.sha256(pic).hexdigest()
        links.update(page.locator("a").evaluate_all("rows=>rows.map(a=>a.getAttribute('href'))"))
        return rgb

    def click(selector):
        page.locator(selector).click()

    def verify_downloads(selector="[data-model] a"):
        for anchor in page.locator(selector).all():
            path = ROOT / anchor.get_attribute("href")
            links.add(anchor.get_attribute("href"))
            navigation_downloads.add(path.as_uri())
            with page.expect_download(timeout=8000) as selected:
                anchor.click()
            download = selected.value
            assert download.suggested_filename == path.name
            assert download.path().read_bytes() == path.read_bytes()
            downloads.append(path.name)

    page.goto((ROOT / "review.html").as_uri())
    page.wait_for_load_state("networkidle")
    keys = [b + "-" + h for b in ("K0", "K2") for h in "AC"]
    group = ",".join(keys)
    frame()
    assert page.locator("[data-tab=photo]").get_attribute("aria-pressed")=="true"
    assert page.locator("[data-photo-shot=body]").get_attribute("aria-pressed")=="true"
    assert page.locator("[data-photo] img").count()==4
    capture("00-first-open")
    page.set_viewport_size({"width":390,"height":844})
    capture("00-first-mobile")
    assert page.evaluate("document.body.scrollWidth <= innerWidth")
    assert len(set(page.locator("[data-photo]").evaluate_all("rows=>rows.map(e=>e.offsetTop)"))) == 2
    page.set_viewport_size({"width":1440,"height":900})
    frame()
    click("[data-tab=grid]")
    ready(group)
    for selector in ["[data-skin=true]", "#hair", "[data-focus=body]", "[data-angle='0']"]:
        assert page.locator(selector).get_attribute("aria-pressed") == "true"
    assert len(set(page.locator(".frame").evaluate_all("els=>els.map(e=>e.offsetTop)"))) == 1
    capture("01-body")
    verify_downloads()
    assert len(downloads) == 4
    click("[data-angle='3']")
    capture("02-side")
    click("[data-angle='5']")
    capture("03-back")
    click("#reset")
    click("[data-focus=face]")
    frame()
    assert len(set(page.locator(".frame").evaluate_all("els=>els.map(e=>e.offsetTop)"))) == 2
    portrait = capture("04-face")
    click("#hair")
    skin = capture("05-no-hair")
    click("[data-skin=false]")
    clay = capture("06-clay")
    assert np.mean(abs(portrait.astype(float) - skin)) > 2
    assert np.mean(abs(clay.astype(float) - skin)) > 2
    click("[data-skin=true]")
    click("#hair")
    click("[data-angle='1']")
    click("[data-body=K0]")
    ready(",".join(keys[:2]))
    click("[data-body=K2]")
    ready(",".join(keys[2:]))
    click("[data-body=all]")
    ready(group)
    for head in "AC":
        click("[data-head=" + head + "]")
        ready("K0-" + head + ",K2-" + head)
    capture("07-pair")
    click("[data-model=K0-C] .key")
    ready("K0-C")
    click("[data-focus=bust]")
    click("#openTools")
    assert page.locator("#tools").is_visible()
    click("[data-lens='85']")
    click("#closeTools")
    capture("08-bust")
    click("[data-model=K0-C] .key")
    ready("K0-C,K2-C")
    click("[data-tab=source]")
    ready("K0-C-original,K0-C")
    for key in keys:
        b, h = key.split("-")
        click("[data-body=" + b + "]")
        click("[data-head=" + h + "]")
        ready(key + "-original," + key)
        if b == "K0":
            verify_downloads("[data-model$='-original'] a")
    assert len(downloads) == 6
    capture("09-source")
    click("#wire")
    capture("10-wire")
    click("#wire")
    page.keyboard.press("Space")
    ready("K2-C-original")
    page.keyboard.press("Space")
    ready("K2-C")
    click("[data-mode=pair]")
    ready("K2-C-original,K2-C")
    click("[data-angle='2']")
    region = page.locator("#stage").bounding_box()
    x = region["x"] + region["width"] * 0.69
    y = region["y"] + region["height"] * 0.47
    page.mouse.move(x, y)
    page.mouse.down()
    page.mouse.move(x + 100, y - 42, steps=6)
    page.mouse.up()
    frame()
    assert page.inner_text("#angle") != "45° / 0°"
    page.mouse.wheel(0, -180)
    page.wait_for_function("document.getElementById('scale').value!=='100%'")
    position = [page.inner_text(s) for s in ("#angle", "#scale")]
    capture("11-rotate")
    click("#reset")
    click("[data-tab=grid]")
    ready("K0-C,K2-C")
    click("[data-head=all]")
    ready(group)
    click("#reset")
    click("#openTools")
    click("[data-lens='0']")
    click("#band")
    click("[data-focus=neck]")
    capture("11-neck")
    page.keyboard.press("t")
    for name in ["hands", "feet"]:
        click("[data-focus=" + name + "]")
        capture("11-" + name)
        click("[data-side='-1']")
        frame()
        click("[data-side='1']")
    click("[data-focus=body]")
    page.set_viewport_size({"width": 390, "height": 844})
    capture("12-mobile")
    assert len(set(page.locator(".frame").evaluate_all("els=>els.map(e=>e.offsetTop)"))) == 2
    click("#openTools")
    assert page.locator("#tools").is_visible()
    click("#closeTools")
    assert not page.locator("#tools").is_visible()
    for w, h in [(320, 760), (390, 844), (768, 1024), (1024, 768), (1280, 720)]:
        page.set_viewport_size({"width": w, "height": h})
        frame()
        assert page.evaluate("document.body.scrollWidth<=innerWidth")
        for selector in [
            "[data-focus=body]",
            "[data-focus=bust]",
            "[data-focus=face]",
            "[data-angle='0']",
            "[data-angle='3']",
            "[data-angle='5']",
            "#reset",
            "#hair",
        ]:
            pos = page.locator(selector).bounding_box()
            assert pos and pos["x"] >= 0 and pos["x"] + pos["width"] <= w + 1, (selector, w, h, pos)
    capture("13-laptop")
    page.set_viewport_size({"width": 1440, "height": 900})
    click("[data-tab=photo]")
    assert page.locator("canvas").is_hidden()
    assert page.locator("[data-photo-shot=face]").get_attribute("aria-pressed") == "true"
    photo_sizes = {}
    for view in ("face", "body"):
        click("[data-photo-shot=" + view + "]")
        capture("14-cycles-" + view)
        images = page.locator("[data-photo] img").evaluate_all(
            "items=>items.map(i=>[i.getAttribute('src'),i.naturalWidth,i.naturalHeight])"
        )
        assert [i[0] for i in images] == ["renders/" + k + "-" + view + ".jpg" for k in keys]
        assert len({(w, h) for _, w, h in images}) == 1
        for rel, w, h in images:
            with Image.open(ROOT / rel) as original:
                assert original.size == (w, h)
            photo_sizes[rel] = [w, h]
        assert page.locator("[data-photo] a").evaluate_all("a=>a.map(el=>el.getAttribute('href'))") == [
            i[0] for i in images
        ]
    click("[data-photo-shot=face]")
    click("[data-body=K0]")
    capture("15-cycles-pair")
    assert page.locator("[data-photo]").count() == 2
    click("[data-photo=K0-C] .key")
    assert page.locator("[data-photo]").count() == 1
    click("#actual")
    frame()
    assert page.locator("[data-photo] img").evaluate(
        "el=>Math.abs(el.getBoundingClientRect().width-el.naturalWidth)<1"
    )
    capture("16-cycles-original")
    click("#reset")
    click("[data-photo=K0-C] .key")
    assert page.locator("[data-photo]").count() == 2
    click("[data-body=all]")
    click("[data-head=A]")
    assert page.locator("[data-photo]").count() == 2
    click("[data-head=all]")
    page.set_viewport_size({"width": 390, "height": 844})
    capture("17-cycles-mobile")
    assert page.evaluate("document.body.scrollWidth<=innerWidth")
    click("[data-tab=grid]")
    ready(group)
    assert page.locator("[data-focus=body]").get_attribute("aria-pressed") == "true"
    assert page.locator("canvas").is_visible()
    assert len(links) == 18 and len(photo_sizes) == 8
    assert page.evaluate("document.querySelector('canvas').getContext('webgl2').getError()===0")
    assert not errors and not requests, (errors, requests)
    return {
        "renderer": page.locator("canvas").get_attribute("data-driver"),
        "errors": errors,
        "warnings": warnings,
        "external_requests": requests,
        "checked_links": sorted(links),
        "missing_links": [u for u in sorted(links) if not (ROOT / u).is_file()],
        "downloads_verified": downloads,
        "cycles_images": photo_sizes,
        "rotation_and_zoom": position,
        "frame_sha256": snapshots,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--screens", action="store_true", help="保留检查帧")
    args = parser.parse_args()
    with sync_playwright() as pw:
        browser = pw.chromium.launch(headless=True, channel="chromium")
        page = browser.new_page(viewport={"width": 1440, "height": 900}, offline=True)
        try:
            result = inspect(page, args.screens)
            result["browser"] = browser.version
        finally:
            browser.close()
    (OUT / "browser.json").write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf8")
    print({k: v for k, v in result.items() if k != "frame_sha256"})
