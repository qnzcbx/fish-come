"""验证离线打开和 Vite 两种访问方式。"""

from pond_check import *

folder = Path("artifacts/04-BC")
with sync_playwright() as pw:
    b = pw.chromium.launch(args=["--disable-gpu"])
    for url, width in [
        ("http://127.0.0.1:5293/artifacts/04-BC/index.html", 1440),
        ((folder / "index.html").resolve().as_uri(), 390),
    ]:
        p = b.new_page(viewport=dict(width=width, height=900))
        errors = []
        p.on("pageerror", lambda e: errors.append(str(e)))
        p.on("response", lambda r: errors.append(r.url) if r.status >= 400 else None)
        p.goto(url)
        p.wait_for_function('document.getElementById("new").naturalWidth>0')
        p.wait_for_timeout(600)
        p.screenshot(path=folder / ("preview" + str(width) + ".jpg"), quality=90)
        assert p.evaluate(
            'document.documentElement.scrollWidth<=innerWidth&&document.querySelectorAll("#rows tr").length===4'
        )
        for btn in p.locator("#tabs button").all():
            btn.click()
            p.evaluate(
                "Promise.all(['old','new'].map(k=>document.getElementById(k).decode()))"
            )
        p.evaluate(
            "Promise.all([...document.querySelectorAll('figure img')].map(n=>{n.loading='eager';return n.decode()}))"
        )
        for btn in p.locator("#clips button").all():
            btn.click()
            p.evaluate("document.querySelector('#film').decode()")
        p.click("#play")
        p.wait_for_timeout(520)
        p.click("#play")
        assert p.evaluate("document.querySelector('#scrub').value>0")
        assert not errors, errors
        print("通过", width, flush=True)
        p.close()
    b.close()
