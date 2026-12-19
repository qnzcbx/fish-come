"""检查四格、拖动时间轴及全部对照资源。"""

import sys, shutil

sys.path.insert(0, "scripts/r7")
from session import *

dest = Path("artifacts/05-A-R7-AB-2")
shutil.copyfile(Path(__file__).with_name("compare.html"), dest / "compare.html")
with sync_playwright() as pw:
    b = pw.chromium.launch(args=["--disable-gpu"])
    p = page(b)
    p.route_web_socket("**/*", lambda ws: None)
    p.goto(url + str(dest) + "/compare.html?view=chain")
    p.wait_for_function("Array.from(document.images).every(i=>i.naturalWidth)")
    p.wait_for_timeout(300)
    p.screenshot(path=str(dest / "review.png"))
    p.click("#play")
    p.wait_for_function("i!==10")
    p.click("#play")
    paths = p.evaluate("""()=>{
 const paths=new Set();
 for(const el of view.options)for(const x of role.options)for(const name of stance.options){
 view.value=el.value;role.value=x.value;stance.value=name.value;
 for(let f=0;f<28;f++){show(f);for(const img of imgs)paths.add(img.getAttribute('src'))}
 }
 return [...paths]}""")
    for path in paths:
        assert (dest / path).is_file(), path
    print(len(paths), p.errors, flush=True)
    assert not p.errors
    p.close()
    b.close()
    b = browser(pw, "xe")
    p = page(b)
    p.route_web_socket("**/*", lambda ws: None)
    p.goto(url + "body-lab.html?life=standWatch&view=quad")
    p.wait_for_function("!!window.daily", timeout=45000)
    p.wait_for_timeout(500)
    p.screenshot(path=str(dest / "lab.png"))
    p.click("#again")
    p.click("#play")
    p.wait_for_function("Number(document.querySelector('#seek').value)>.4")
    p.click("#play")
    p.check("#targets")
    p.check("#bones")
    p.evaluate("daily.go(1)")
    p.screenshot(path=str(dest / "bones.png"))
    print(p.inner_text("#stats"), p.errors, flush=True)
    assert not p.errors
    p.close()
    b.close()
