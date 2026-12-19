"""验收对照页、旧入口及生活动作调试控件。"""

from lab import *

dest = out.parent


def compare(b):
    p = page(b)
    p.route_web_socket("**/*", lambda ws: None)
    p.set_viewport_size(dict(width=1400, height=750))
    p.goto(url + str(dest) + "/compare.html?shot=12")
    p.wait_for_function("document.images[0].naturalWidth>0")
    paths = p.evaluate("""()=>{
 const paths=new Set();
 for(const opt of act.options){
 act.value=opt.value;init();
 for(const style of mode.options){
 mode.value=style.value;
 for(const x of role.options){
 role.value=x.value;
 for(const w of v.options){
 v.value=w.value;
 for(let j=0;j<n;j++){
 show(j);for(const img of imgs)paths.add(decodeURIComponent(img.getAttribute("src")));
 }
 }
 }
 }
 }
 return [...paths]
}""")
    for path in paths:
        assert (dest / path).is_file(), path
    p.reload()
    p.wait_for_function("Array.from(document.images).every(i=>i.naturalWidth)")
    p.wait_for_timeout(350)
    p.screenshot(path=str(dest / "review.png"))
    p.click("#next")
    assert p.input_value("#bar") == "17"
    p.click("#prev")
    p.click("#play")
    p.wait_for_function("document.querySelector('#bar').value!='16'")
    p.click("#play")
    p.locator("img").first.click()
    p.wait_for_selector("img.large")
    p.keyboard.press("Escape")
    p.select_option("#case", "6")
    p.select_option("#mode", "ref")
    p.wait_for_function("document.images[1].naturalWidth>0")
    print("已核对图片", len(paths), p.errors, flush=True)
    assert not p.errors
    p.close()


def ui(b):
    p = page(b)
    p.route_web_socket("**/*", lambda ws: None)
    p.set_viewport_size(dict(width=1440, height=900))
    p.goto(url + "body-lab.html?pose=16")
    p.wait_for_function("!!window.studio", timeout=45000)
    for key in ["seatWatch&mode=clay&model=tall", "standTap", "next"]:
        p.goto(url + "body-lab.html?life=" + key)
        p.wait_for_function("!!window.daily", timeout=45000)
        p.wait_for_timeout(350)
        p.screenshot(path=str(dest / (key.split("&")[0] + ".png")))
        p.click("#again")
        p.click("#next")
        p.click("#prev")
        p.click("#play")
        p.wait_for_function("Number(document.querySelector('#seek').value)>0")
        p.click("#play")
        p.select_option("#stage", index=3)
        if key == "standTap":
            for cm in ["22", "32", "28"]:
                p.select_option("#cm", cm)
        for c in ["#bones", "#targets", "#pads", "#path", "#split"]:
            p.locator(c).check()
        p.evaluate("daily.go(daily.start)")
        p.screenshot(path=str(dest / (key.split("&")[0] + "-rig.png")))
        print(key, p.inner_text("#stats"), p.errors, flush=True)
        assert not p.errors
    p.close()


with sync_playwright() as pw:
    b = (
        pw.chromium.launch(args=["--disable-gpu"])
        if "compare" in sys.argv
        else browser(pw, "xe")
    )
    if "ui" not in sys.argv:
        compare(b)
    if "compare" not in sys.argv:
        ui(b)
    b.close()
