"""以固定摄影机拍摄 09–13 姿态，保留不同轮次并排比较。"""

import sys, base64
from io import BytesIO
from pathlib import Path
from PIL import Image
from verify import browser, sync_playwright, url, save

d = Path("artifacts/05-A-study") / (sys.argv[1] if len(sys.argv) > 1 else "final")
assert d.name != "before", "保留原始对照"
d.mkdir(exist_ok=True, parents=True)
(d.parent / "compare.html").write_bytes(
    Path(__file__).with_name("study.html").read_bytes()
)
with sync_playwright() as pw:
    b = browser(pw, "mx")
    p = b.new_page(viewport=dict(width=440, height=700))
    errors = []
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.goto(url + "body-lab.html?clean", wait_until="networkidle")
    p.wait_for_function("!!window.studio")
    p.evaluate("studio.show({hidden:true})")

    def shot(i, o):
        data = p.evaluate(
            """async ([n,o])=>{
   const {show,cam,renderer,draw}=studio
   await show(o)
   if(n!==0){
    const [y,z,h]=({10:[1.383,.02,.912],11:[.533,.038,1.195],9:[1.262,o.view===2?.14:.05,1.21],12:[1.22,o.view===2?.303:.1,1.36]})[n]
    const t=cam.position.clone().set(0,y,z)
    const d=cam.position.clone().fromArray(({0:[0,0,1],1:[0,0,-1],2:[-1,0,0],4:[0,1,.38],8:[-.72,.24,1]})[o.view])
    cam.fov=14
    if(o.view===4){t.set(0,1.25,n===12?.26:.053);cam.fov=27}
    cam.position.copy(t).addScaledVector(d.normalize(),h/2/Math.tan(cam.fov*Math.PI/360))
    cam.updateProjectionMatrix();cam.lookAt(t);draw()
   }
   return renderer.domElement.toDataURL('image/jpeg',.97)
  }""",
            [i, o],
        )
        return Image.open(BytesIO(base64.b64decode(data.split(",")[1])))

    logs = {}
    for n, pose in [(10, 0), (11, 0), (9, 16), (12, 1)]:
        canvas = Image.new("RGB", (1324, 700), "white")
        for j, v in enumerate([0, 2, 1 if n in [10, 11] else 4]):
            im = shot(
                n,
                dict(
                    model="base" if n in [10, 11] else "angler", pose=pose, view=v, t=0
                ),
            )
            canvas.paste(im, (442 * j, 0))
        canvas.save(d / f"{n}.jpg", quality=96)
        logs[n] = p.evaluate(
            """()=>Object.fromEntries(['Eye','UpperL','ForeL','HandL','D23L','HandR','FootR','ShinR'].map(k=>[k,studio.r.pos(k).toArray().map(v=>Math.round(v*1000))]))"""
        )
    p.set_viewport_size(dict(width=920, height=560))
    p.wait_for_function("studio.renderer.domElement.width===920")
    for n, i in [(9, 16), (12, 1)]:
        shot(0, dict(pose=i, view=18, t=0)).save(d / f"eye{n}.jpg", quality=94)
    p.set_viewport_size(dict(width=1536, height=1024))
    p.wait_for_function("studio.renderer.domElement.width===1536")
    shot(0, dict(pose=0, view=28, t=0)).save(d / "13.jpg", quality=97)
    p.set_viewport_size(dict(width=365, height=455))
    p.wait_for_function("studio.renderer.domElement.width===365")
    for n, i in [(9, 16), (12, 1)]:
        canvas = Image.new("RGB", (1466, 912), "white")
        for j, t in enumerate([3, 2.05, 1.76, 1.56, 1.4, 1.25, 1.05, 0]):
            canvas.paste(
                shot(0, dict(pose=i, view=25, t=t)), (j % 4 * 367, j // 4 * 457)
            )
        canvas.save(d / f"strip{n}.jpg", quality=94)
    save(d / "points.json", logs)
    save(
        d / "contact.json",
        p.evaluate(
            Path(__file__).with_name("contact-check.js").read_text(encoding="utf8")
        ),
    )
    save(
        d / "check.json",
        p.evaluate(
            Path(__file__).with_name("check-study.js").read_text(encoding="utf8")
        ),
    )
    # 旧链接回落到自然垂臂，依次验证新增原图、机位和本地对照页。
    p.set_viewport_size(dict(width=1200, height=820))
    p.goto(url + "body-lab.html?pose=6&view=28")
    p.wait_for_function("!!window.studio")
    assert p.input_value("#pose") == "0"
    assert p.locator("#pose option").count() == 22
    p.evaluate("document.querySelector('#ref').closest('details').open=true")
    for n in range(9, 16):
        p.select_option("#ref", index=n)
        p.wait_for_function("document.querySelector('#reference img').naturalWidth>0")
    if d.name == "final":
        p.goto(url + "artifacts/05-A-study/compare.html")
        for n in [9, 10, 11, 12, 13]:
            p.click(f'nav:first-of-type button[value="{n}"]')
            p.wait_for_function(
                "n=>document.querySelector('#now').src.endsWith(n===12?'/reach/final/angler-hold.jpg':n===13?'/back/final/rest-28.jpg':n===10?'/shoulder/final/0.jpg':'/'+n+'.jpg')&&Array.from(document.querySelectorAll('figure img,#source')).every(i=>i.complete&&i.naturalWidth>0)",
                arg=n,
            )
            if n == 13:
                for v in [30, 31, 32, 28]:
                    p.click(f'#angles button[value="{v}"]')
                    for phase in ["reach", "return", "raise", "watch", "rest"]:
                        p.click(f'#phases button[value="{phase}"]')
                        p.wait_for_function(
                            "file=>Array.from(document.querySelectorAll('figure img')).every(i=>i.src.endsWith(file)&&i.complete&&i.naturalWidth>0)",
                            arg=f"/{phase}-{v}.jpg",
                        )
            if n == 10:
                for slug in [
                    "2",
                    "mid",
                    "14",
                    "16",
                    "1",
                    "light",
                    "training",
                    "full",
                    "three",
                    "0",
                ]:
                    page_selector = f'#poses button[value="{slug}"]'
                    p.click(page_selector)
                    p.wait_for_function(
                        "id=>Array.from(document.querySelectorAll('figure img')).every(i=>i.src.endsWith('/'+id+'.jpg')&&i.complete&&i.naturalWidth>0)",
                        arg=slug,
                    )
            p.click("#before")
            assert p.input_value("input") == "100"
            p.click("#after")
            assert p.input_value("input") == "0"
        for section, controls in [
            (
                15,
                {
                    "stages": [
                        "base41",
                        "base42",
                        "angler",
                        "angler42",
                        "angler43",
                        "standing",
                        "waist",
                        "bind",
                        "fk",
                        "ik",
                        "roll",
                        "keys",
                        "rest",
                        "mid",
                        "abduct",
                        "bend",
                        "check",
                        "base",
                    ]
                },
            ),
            (
                12,
                {
                    "body12": ["base", "angler"],
                    "action12": ["rest", "rising", "lower", "detail", "hold"],
                },
            ),
            (14, {"arm": [0, 30, 45, 60, 120, 90], "detail": [34, "up", "down", 33]}),
            (
                6,
                {
                    "neck": [1, 2, 3, 4, 0],
                    "neckpose": ["bow", "turn", "raise", "lean", "stand"],
                },
            ),
        ]:
            p.click(f'nav:first-of-type button[value="{section}"]')
            for id, values in controls.items():
                for value in values:
                    p.click(f'#{id} button[value="{value}"]')
                    p.wait_for_function(
                        "Array.from(document.querySelectorAll('figure img,#source')).every(i=>i.complete&&i.naturalWidth>0)"
                    )
    b.close()
    assert not errors, errors
