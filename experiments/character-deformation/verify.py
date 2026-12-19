"""单浏览器验证。运行前在仓库根启动 Vite，参数为开发服务地址。"""

import json, sys
from pathlib import Path
from playwright.sync_api import sync_playwright

base = Path(__file__).resolve().parent
url = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:5184").rstrip(
    "/"
) + "/experiments/character-deformation/"
shots = base / "views"
shots.mkdir(exist_ok=True)


def write(name, data):
    (base / (name + ".json")).write_text(
        json.dumps(data, ensure_ascii=False, indent=2), "utf8"
    )


def shot(name, w=1350, h=600, **o):
    p.set_viewport_size(dict(width=w, height=h))
    p.evaluate("o=>studySet(o)", o)
    p.wait_for_function(
        """o=>{
 const data=study.r.domElement.dataset.frame
 if (!data||document.querySelector("strong"))return false
 const f=JSON.parse(data)
 return Object.keys(o).every(k=>JSON.stringify(f[k])===JSON.stringify(o[k]))&&study.r.domElement.width===innerWidth
 }""",
        arg=o,
        timeout=40000,
    )
    p.screenshot(path=shots / (name + ".jpg"), quality=94)
    print(name, flush=True)


def capture():
    p.add_style_tag(
        content="aside,footer{display:none}.stage,.panels{inset:0}main{flex-direction:row}.panels span{font-size:15px}"
    )
    shot("25", 1440, 720, layout="25", scheme="C", mode="next", t=1.64)
    shot("26", 1440, 814, layout="26", scheme="C", mode="next", t=1.64)
    shot("page", scheme="ABC", mode="next", focus="Fore", t=1.64)
    for deg in [90, 140]:
        L = dict(elbow=deg, knee=0, roll=0, wrist=0, open=9, forward=0, turn=0)
        shot(
            "elbow" + str(deg), scheme="ABC", mode="joint", focus="Fore", L=L, R=L, t=0
        )
    shot("knee", scheme="ABC", mode="relax", focus="Shin", t=0)
    shot("support", scheme="AC", mode="next", focus="legs", t=1.64)
    shot("shoulder", scheme="ABC", mode="abduct", view="rear", focus="Upper", t=0)
    shot("reach", scheme="AC", mode="reach", view="left", focus="torso", t=0)
    shot(
        "watch",
        scheme="AC",
        mode="seatWatch",
        view="angle",
        focus="torso",
        style="cloth",
        t=1.18,
    )
    shot(
        "phone",
        scheme="AC",
        mode="standPhone",
        view="right",
        focus="torso",
        style="cloth",
        t=1.15,
    )
    shot(
        "rod",
        scheme="C",
        mode="rod",
        focus="seat",
        view="angle",
        style="cloth",
        t=0,
        w=880,
        h=760,
    )
    shot("weights", scheme="ABC", mode="joint", focus="Fore", style="heat", t=0)
    shot("wire", scheme="AC", mode="joint", focus="Fore", style="wire", t=0)
    shot(
        "rig",
        scheme="C",
        mode="lap",
        focus="seat",
        view="angle",
        style="bones",
        t=0,
        w=750,
        h=700,
    )
    shot(
        "wrist",
        scheme="AC",
        mode="joint",
        L=dict(elbow=92, knee=0, roll=70, wrist=22, open=15, forward=15, turn=18),
        focus="Hand",
        view="angle",
        t=0,
    )
    shot("short", scheme="AC", mode="prev", height=180, t=1.64, view="right")
    p.set_viewport_size(dict(width=960, height=540))
    for mode in [
        "cycle",
        "reach",
        "abduct",
        "idle",
        "lap",
        "relax",
        "standWatch",
        "seatWatch",
        "standPhone",
        "seatPhone",
        "next",
        "prev",
        "rodWatch",
    ]:
        row = p.evaluate(
            """async mode=>(await import('./measure.ts')).sweep(study,mode)""", mode
        )
        records[mode] = row
        print(mode, row["frames"], flush=True)
    write("motion", records)


with sync_playwright() as pw:
    b = pw.chromium.launch(
        args=["--enable-gpu", "--use-angle=d3d11", "--force-low-power-gpu"]
    )
    p = b.new_page(viewport={"width": 1234, "height": 593}, device_scale_factor=1)
    p.route_web_socket("**/*", lambda w: None)
    errors = []
    records = {}
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.on(
        "console", lambda m: errors.append(m.text[:500]) if m.type == "error" else None
    )
    p.goto(url)
    p.wait_for_function(
        'window.study?.run && !document.querySelector("strong")', timeout=50000
    )
    if "capture" not in sys.argv:
        write(
            "metrics",
            p.evaluate("async()=> (await import('./measure.ts')).measure(study)"),
        )
    if "metrics" not in sys.argv:
        capture()
    b.close()
    assert not errors, errors
