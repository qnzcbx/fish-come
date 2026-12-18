"""固定相机逐像素比较完整和裁剪版，计时排除截图过程。"""

from visual import *
import numpy as np
from PIL import Image

folder = out / "performance"
folder.mkdir(exist_ok=True, parents=True)
with sync_playwright() as pw:
    b = browser(pw, "xe")
    for name in ("full", "balanced"):
        p = page(b)
        p.route(
            "**/r6-audit.html",
            lambda r: r.fulfill(
                content_type="text/html", body="<html><body></body></html>"
            ),
        )
        p.goto(url + "r6-audit.html")
        code = Path(__file__).with_name("audit.js").read_text("utf8")
        data = p.evaluate(code, name)
        print(
            name,
            data["result"]["firstVisible"],
            data["result"]["end"],
            p.errors,
            flush=True,
        )
        for key, shot in data["shots"].items():
            (folder / f"{name}-{key}.png").write_bytes(
                base64.b64decode(shot.split(",")[1])
            )
        save(folder / (name + ".json"), data["result"])
        assert not p.errors
        p.close()
    b.close()


def diff(a, b):
    d = np.abs(
        np.array(Image.open(a).convert("RGB"), dtype=int)
        - np.array(Image.open(b).convert("RGB"), dtype=int)
    )
    return {
        "mae": float(d.mean()),
        "max": int(d.max()),
        "pixels": int((d.max(axis=2) > 0).sum()),
        "over8": int((d.max(axis=2) > 8).sum()),
    }


save(
    folder / "pixels.json",
    {
        f.name: diff(f, folder / f.name.replace("full", "balanced"))
        for f in folder.glob("full-*.png")
    },
)
if (out / "visual" / "shots.json").exists():
    save(
        out / "visual" / "diff.json",
        {
            f.name: diff(f, out / "visual" / f.name)
            for f in (out / "baseline").glob("*.png")
        },
    )
