"""本地验收共用浏览器与机位。"""

from pathlib import Path
import json, sys, base64, time
from playwright.sync_api import sync_playwright

ids = "ginbuna magoi motsugo yaritanago dojou".split()
out = Path("artifacts/04-A")
port = 5295 if "prod" in sys.argv else 5293
card = "mx" if "mx" in sys.argv else "xe"


def save(name, obj):
    f = out / (name + ".json")
    f.parent.mkdir(exist_ok=True, parents=True)
    f.write_text(json.dumps(obj, ensure_ascii=False, indent=2), encoding="utf8")


def start():
    global pw, b, p, js, renderer, errors, warnings
    pw = sync_playwright().start()
    b = pw.chromium.launch(
        args=[
            "--enable-gpu",
            "--use-angle=d3d11",
            "--force-high-performance-gpu" if card == "mx" else "--force-low-power-gpu",
            "--disable-background-timer-throttling",
        ]
    )
    p = b.new_page(viewport=dict(width=1440, height=900))
    errors = []
    warnings = []
    js = p.evaluate
    p.on(
        "console",
        lambda m: (
            (print(m.text[:1000], flush=True), errors.append(m.text[:2000]))
            if m.type == "error"
            else warnings.append(m.text[:500])
            if m.type == "warning"
            else None
        ),
    )
    p.on(
        "pageerror", lambda e: (errors.append(str(e)), print(str(e)[:300], flush=True))
    )
    if "icons" in sys.argv:
        p.route("**/plates/*", lambda r: r.fulfill(status=204, body=""))
    p.goto(f"http://127.0.0.1:{port}/fish-lab.html", timeout=90000)
    p.wait_for_load_state("networkidle")
    p.wait_for_function("window.lab?.state.ready||window.lab?.state.failed")
    js("""()=>{window.pick=async(id,index)=>{
        let el=document.getElementById(id)
        if(el.tagName==='SELECT'){el.selectedIndex=index;el.dispatchEvent(new Event('change'))}
        else el.children[index].click()
        while(!lab.state.ready&&!lab.state.failed)await new Promise(ok=>setTimeout(ok,8))
        if(lab.state.failed)throw Error(lab.state.failed)
        lab.draw()
    }}""")
    renderer = js(
        "()=>{const g=lab.r.getContext();return g.getParameter(g.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)}"
    )
    print(renderer, flush=True)


def pick(k, i):
    js("a=>pick(...a)", [k, i])


def pic(name):
    p.screenshot(path=out / (name + ".png"))


def done():
    b.close()
    pw.stop()
    assert not errors, errors[:1]


start()
