"""14 号图实拍。四个象限使用同一投影尺度，肩腋特写单独渲染。"""

import base64, math, sys
from verify import browser, sync_playwright, url, Path, save

name = sys.argv[1] if len(sys.argv) > 1 else "final"
d = Path("artifacts/05-A-study/abduction") / name
d.mkdir(exist_ok=True, parents=True)
with sync_playwright() as pw:
    b = browser(pw, "mx")
    p = b.new_page(viewport=dict(width=1672, height=941))
    errors = []
    p.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.goto(
        url + "body-lab.html?model=angler&pose=2&view=33&clean",
        wait_until="networkidle",
    )
    p.wait_for_function("!!window.studio")
    angles = [0, 30, 45, 60, 90] if name == "before" else [0, 30, 45, 60, 90, 120]
    for a in angles:
        t = (
            3 / math.pi * math.acos(2 * a / 90 - 1)
            if name == "before"
            else 2 + 3 / math.pi * math.acos(1 - a / 60)
        )
        for view in [33, 34]:
            data = p.evaluate(
                """async o=>{await studio.show(o);return studio.renderer.domElement.toDataURL('image/jpeg',.97)}""",
                dict(t=t, view=view),
            )
            (d / f"{a}-{view}.jpg").write_bytes(base64.b64decode(data.split(",")[1]))
    if name == "final":
        from cycle import cycle

        cycle(p, d, True)
    b.close()
    assert not errors, errors
