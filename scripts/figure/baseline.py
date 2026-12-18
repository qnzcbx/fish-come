from verify import B, browser, sync_playwright, Path
from cabin_bench import page
from PIL import Image
import base64

d = Path("artifacts/05-A-R4/baseline-recheck")
d.mkdir(parents=True, exist_ok=True)
with sync_playwright() as pw:
    b = browser(pw, "xe")
    p = page(b)
    p.goto("http://127.0.0.1:5184/?profile&q=high")
    p.wait_for_function("window.cabin?.metrics().full", timeout=90000)
    p.screenshot(path=d / "game.jpg")
    print(p.errors)
    p.goto("http://127.0.0.1:5184/body-r3.html", wait_until="networkidle")
    p.wait_for_function("!!window.lab")
    p.set_viewport_size(dict(width=660, height=560))
    p.evaluate("document.querySelector('aside').hidden=true")
    for i in range(11):
        for v in [0, 2, 1, 8, 4, 5]:
            data = p.evaluate(
                "o=>{lab.show(o);return lab.renderer.domElement.toDataURL('image/jpeg',.92)}",
                dict(view=v, pose=i, t=4.75 if i >= 8 else 0),
            )
            (d / f"{i}-{v}.jpg").write_bytes(base64.b64decode(data.split(",")[1]))
    for m in [1, 2]:
        p.evaluate("mode=>lab.show({view:8,pose:0,mode,bones:true})", m)
        p.screenshot(path=d / f"diag{m}.jpg")
    print(p.errors)
    b.close()
    for a, c in [(0, 6), (6, 11)]:
        grid = Image.new("RGB", (1320, (c - a) * 187))
        for i in range(a, c):
            for j, v in enumerate([0, 2, 1, 8, 4, 5]):
                grid.paste(
                    Image.open(d / f"{i}-{v}.jpg").resize((220, 187)),
                    (220 * j, (i - a) * 187),
                )
        grid.save(d / f"grid{a}.jpg", quality=91)
