import sys

sys.path.insert(0, "scripts/r7")
from session import *

with sync_playwright() as pw:
    b = pw.chromium.launch(args=["--disable-gpu", "--disable-webgl"])
    p = b.new_page()
    p.route(
        "**/cpu-test",
        lambda r: r.fulfill(body="<title>指节标定</title>", content_type="text/html"),
    )
    p.goto(url + "cpu-test")
    name = "rest" if "rest" in sys.argv else "fit"
    d = p.evaluate("async ()=>(await import('/scripts/ab1/" + name + ".js')).solve()")
    save(Path("artifacts/05-A-R7-AB-1/" + name + ".json"), d)
    print(d)
    b.close()
