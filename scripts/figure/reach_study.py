"""12 号图。按半身构图拍摄前伸，检查起手、保持和放下。"""

import base64, sys
from verify import browser, sync_playwright, url, Path, save

name = sys.argv[1] if len(sys.argv) > 1 else "final"
d = Path("artifacts/05-A-study/reach") / name
d.mkdir(exist_ok=True, parents=True)
with sync_playwright() as pw:
    b = browser(pw, "mx")
    p = b.new_page(viewport=dict(width=1672, height=941))
    errors = []
    p.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.goto(url + "body-lab.html?pose=1&view=40&clean", wait_until="networkidle")
    p.wait_for_function("!!window.studio")
    for model in ["base", "angler"]:
        for tag, t in [
            ("rest", 3),
            ("rising", 4.5),
            ("hold", 0),
            ("lower", 1.5),
            ("detail", 0),
        ]:
            data = p.evaluate(
                """async o=>{await studio.show(o);return studio.renderer.domElement.toDataURL('image/jpeg',.97)}""",
                dict(model=model, t=t, view=41 if tag == "detail" else 40),
            )
            (d / f"{model}-{tag}.jpg").write_bytes(base64.b64decode(data.split(",")[1]))
    if name == "final":
        from cycle import cycle

        cycle(p, d, False)
    b.close()
    assert not errors, errors
