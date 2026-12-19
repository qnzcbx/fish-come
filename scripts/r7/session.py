"""只用单个 WebGL 页面，调试镜头通过额外绘制取样，绝不写回玩家相机。"""

import os, sys, json, base64, time
from pathlib import Path

sys.path.insert(0, "scripts")
from cabin_bench import browser, page, sync_playwright

out = Path(os.environ.get("R7_OUTPUT","artifacts/05-A-R7-AB"))
url = "http://127.0.0.1:5184/"


def save(p, d):
    p.parent.mkdir(exist_ok=True, parents=True)
    p.write_text(json.dumps(d, ensure_ascii=False, indent=1), "utf8")


def start(b, role="balanced", q="low", site=url, film=True):
    p = page(b)
    p.route_web_socket("**/*", lambda ws: None)
    p.on(
        "console",
        lambda m: (
            print(m.type, m.text[:240], flush=True)
            if m.type in ["error", "warning"] and "X4122" not in m.text
            else None
        ),
    )
    p.goto(site + "?character=" + role + "&q=" + q + "&hour=10&profile", timeout=120000)
    p.wait_for_function(
        "window.cabin?.watch.life&&cabin.rod()&&cabin.metrics().full", timeout=90000
    )
    p.evaluate(
        """()=>{Object.assign(window,cabin.inspect(),{c:cabin,W:cabin.watch,L:cabin.watch.life,A:cabin.watch.avatar,F:cabin.walk,R:cabin.rod(),ctl:cabin.control});window.a=A?.actor}"""
    )
    assert p.evaluate('A?.id??"r3"') == role, p.errors
    if film:
        p.evaluate(Path("scripts/r7/stage.js").read_text("utf8"))
    return p


def photo(p, path, view="eye"):
    data = p.evaluate("v=>snap(v)", view)
    path.parent.mkdir(exist_ok=True, parents=True)
    path.write_bytes(base64.b64decode(data.split(",")[1]))
