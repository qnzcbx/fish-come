"""检查每个回放帧和实拍路径，验证阅读滑尺、基线与角色切换。"""

import sys, shutil

sys.path.insert(0, "scripts/r7")
from session import *

dest = Path("artifacts/05-A-R7-AB-3")
shutil.copyfile(Path(__file__).with_name("compare.html"), dest / "compare.html")
with sync_playwright() as pw:
    b = pw.chromium.launch(args=["--disable-gpu"])
    p = page(b)
    p.route_web_socket("**/*", lambda ws: None)
    p.goto(url + str(dest) + "/compare.html")
    ready = "Array.from(document.images).every(i=>i.naturalWidth)"
    p.wait_for_function(ready)
    p.click("#play")
    p.wait_for_function("t!==1.6")
    p.click("#play")
    for view in ["feedback", "distance", "left", "ref", "paper", "game"]:
        p.select_option("#view", view)
        p.wait_for_function(ready)
        p.screenshot(path=str(dest / (view + "-page.png")))
    paths = p.evaluate("""()=>{
  const paths=new Set();
  for(const v of $("view").options)for(const m of $("model").options)for(const d of $("dir").options){
   $("view").value=v.value;$("model").value=m.value;$("dir").value=d.value;
   for(const f of display().list){t=f;display();for(const img of document.images)paths.add(img.getAttribute("src"))}
  }
  return [...paths]
 }""")
    for path in paths:
        assert (dest / path).is_file(), path
    print(len(paths), p.errors, flush=True)
    assert not p.errors
    b.close()
    if "static" not in sys.argv:
        b = browser(pw, "xe")
        p = page(b)
        p.route_web_socket("**/*", lambda ws: None)
        p.set_viewport_size({"width": 1590, "height": 820})
        p.goto(url + "body-lab.html?life=next&t=1.64")
        p.wait_for_function("!!window.daily", timeout=45000)
        p.wait_for_timeout(200)
        p.screenshot(path=str(dest / "lab.png"))
        assert p.input_value("#view") == "reading"
        for name, z in [("baseSeat", 1.53), ("gameSeat", 1.37)]:
            p.click("#" + name)
            assert abs(p.evaluate("daily.A.group.position.z") - z) < 1e-6
        p.click("#again")
        p.click("#play")
        p.wait_for_function("Number(document.querySelector('#seek').value)>.6")
        p.click("#play")
        p.check("#bones")
        p.check("#targets")
        p.evaluate("daily.go(1.64)")
        p.screenshot(path=str(dest / "skeleton.png"))
        print(p.inner_text("#stats"), p.errors, flush=True)
        assert not p.errors
        b.close()
