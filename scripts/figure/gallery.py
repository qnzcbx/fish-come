"""按照实拍机位建立图录。参考图仅链接用户文件。"""

import base64, json
from pathlib import Path


def capture(p, B, D):
    def size(w, h):
        p.set_viewport_size(dict(width=w, height=h))

    def shot(path, pose=0, view=8, **extra):
        path = path.with_suffix(".jpg")
        path.parent.mkdir(parents=True, exist_ok=True)
        data = p.evaluate(
            """async o=>{await studio.show(o);return studio.renderer.domElement.toDataURL('image/jpeg',.94)}""",
            dict(pose=pose, view=view, t=0, mode=0, side="R", light=0, **{}) | extra,
        )
        path.write_bytes(base64.b64decode(data.split(",")[1]))

    def model(m):
        p.evaluate("model=>studio.show({model,hidden:true})", m)

    p.screenshot(path=D / "panel.jpg", quality=94)
    p.click("#next")
    assert abs(float(p.input_value("#seek")) - 1 / 60) < 0.0001
    p.click("#prev")
    p.select_option("#speed", value=".25")
    p.click("#play")
    p.wait_for_timeout(500)
    p.click("#play")
    assert 0 < float(p.input_value("#seek")) < 0.4
    p.keyboard.press("h")
    size(780, 880)
    for m in ("quaternius", "makehuman", "base", "angler"):
        model(m)
        for i, v in [(0, 0), (0, 8), (5, 2), (14, 8), (2, 0)]:
            shot(B / "candidates" / f"{m}-{i}-{v}", i, v)
        if m == "base":
            for i, v, k in [
                (0, 2, "side"),
                (0, 1, "back"),
                (0, 9, "shoulder"),
                (14, 11, "elbow"),
                (0, 12, "fingers"),
                (5, 13, "knee"),
            ]:
                shot(B / "anatomy" / k, i, v)
            for i in [1, 3, 4, 5, 11, 13, 15, 16, 17]:
                shot(B / "poses" / str(i), i)
            for i, v in [(1, 8), (2, 0), (4, 9)]:
                shot(B / "skeleton" / f"rig-{i}", i, v, bones=True)
            shot(B / "skeleton" / "weights", 0, 10, bones=False, mode=4)
            shot(B / "skeleton" / "proxy", 5, 8, proxy=True, targets=True, pads=True)
            shot(
                B / "anatomy" / "sport",
                0,
                0,
                mode=2,
                proxy=False,
                targets=False,
                pads=False,
            )
            size(1120, 630)
            shot(B / "first-person" / "seated", 5, 14)
            size(780, 880)
    for i, v, k in [
        (0, 0, "front"),
        (0, 2, "right"),
        (0, 3, "left"),
        (0, 1, "back"),
        (0, 4, "above"),
        (0, 8, "three"),
        (0, 9, "collar"),
        (0, 10, "sleeve"),
        (0, 11, "cuff"),
        (0, 12, "digits"),
        (14, 11, "bend"),
        (15, 8, "deep"),
        (7, 8, "carry"),
        (8, 8, "extend"),
    ]:
        shot(D / "clothing" / k, i, v)
    for i, v in [(5, 8), (5, 2), (9, 8), (9, 3), (11, 0), (11, 2), (5, 13)]:
        shot(D / "seated" / f"{i}-{v}", i, v)
    for n in range(5):
        shot(D / "materials" / str(n), 9, 8, light=n)
    for n in [3, 5, 6, 7]:
        shot(D / "deformation" / f"mode{n}", 14, 9, mode=n)
    for n in [True, False]:
        shot(D / "deformation" / f"seat-{int(n)}", 5, 8, correct=n)
    size(840, 640)
    for i, s in [
        (7, "R"),
        (8, "L"),
        (9, "R"),
        (16, "L"),
        (18, "L"),
        (19, "R"),
        (20, "R"),
        (21, "R"),
        (5, "L"),
    ]:
        for v in [12, 16, 17]:
            shot(B / "hands" / f"{i}-{v}", i, v, side=s, correct=True)
    for w, h in [(1280, 720), (1440, 600), (750, 850)]:
        size(w, h)
        for i, v in (
            [
                (0, 5),
                (9, 14),
                (9, 6),
                (9, 7),
                (5, 15),
                (8, 18),
                (16, 18),
                (18, 18),
                (19, 18),
                (20, 18),
                (21, 18),
            ]
            if w == 1280
            else [(9, 14), (0, 5), (8, 18)]
        ):
            shot(D / "first-person" / f"{i}-{v}-{w}", i, v)
    size(680, 610)
    for i, v in [(12, 2), (8, 8), (4, 8), (9, 14)]:
        for j in range(25):
            path = D / "motion" / str(i) / f"{j}.jpg"
            path.parent.mkdir(parents=True, exist_ok=True)
            if j == 0:
                shot(path, i, v)
            else:
                data = p.evaluate(
                    "t=>{studio.seek(t);return studio.renderer.domElement.toDataURL('image/jpeg',.91)}",
                    j / 4,
                )
                path.write_bytes(base64.b64decode(data.split(",")[1]))
    size(1360, 768)
    p.evaluate("studio.show({pose:0,view:0,hidden:false})")
    p.locator("summary").last.click()
    p.select_option("#ref", index=1)
    p.wait_for_function('document.querySelector("img").naturalWidth>0')
    p.screenshot(path=D / "reference.jpg", quality=91)
    p.check("#overlay")
    p.wait_for_timeout(120)
    p.uncheck("#overlay")
    p.select_option("#model", value="legacy")
    p.wait_for_function("!!window.lab")
    p.click("#return")
    p.wait_for_function("!!window.studio")
    print("实拍与交互检查通过")
