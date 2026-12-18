"""同机位读取实验室实际帧，另存修改前后的同名截图。"""

import sys, base64, json
from pathlib import Path

sys.path.insert(0, "scripts")
from cabin_bench import browser, page, sync_playwright

out = Path("artifacts/05-A-R6")
url = "http://127.0.0.1:5184/"
cases = [
    (0, 0),
    (0, 8),
    (0, 38),
    (0, 28),
    (1, 43),
    (1, 42),
    (2, 33),
    (15, 10),
    (4, 11),
    (16, 18),
    (5, 8),
    (9, 8),
    (9, 14),
    (9, 6),
    (9, 7),
    (8, 16),
    (19, 12),
    (20, 17),
    (21, 18),
    (12, 2),
    (0, 29),
    (1, 43),
    (15, 10),
    (2, 34),
    (5, 23),
]


def save(path, data):
    path.parent.mkdir(exist_ok=True, parents=True)
    path.write_text(json.dumps(data, ensure_ascii=False, indent=1), "utf8")


if __name__ == "__main__":
    folder = out / sys.argv[1]
    folder.mkdir(exist_ok=True, parents=True)
    with sync_playwright() as pw:
        b = browser(pw, "xe")
        p = page(b)
        p.goto(url + "body-lab.html?clean")
        p.wait_for_function("!!window.studio")
        frames = []
        for i, (pose, view) in enumerate(cases):
            opts = dict(
                pose=pose,
                view=view,
                t=1.4 if pose == 12 else 0,
                model="base" if i >= 20 else "angler",
            )
            data = p.evaluate(
                """async o=>{await studio.show(o);let r=studio.renderer;return [r.domElement.toDataURL(),r.info.render,studio.cam.projectionMatrix.elements,studio.cam.matrixWorld.elements]}""",
                opts,
            )
            (folder / f"{i}.png").write_bytes(base64.b64decode(data[0].split(",")[1]))
            frames.append([opts, *data[1:]])
        save(folder / "shots.json", frames)
        p.evaluate("studio.show({model:'angler'})")
        save(
            folder / "lab.json",
            p.evaluate(Path("scripts/figure/measure.js").read_text("utf8")),
        )
        assert not p.errors, p.errors
        p.close()
        b.close()
