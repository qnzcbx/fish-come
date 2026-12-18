"""开发服务下的人台多视角实拍、动作检查与双显卡测试。"""

from pathlib import Path
import sys, json, base64

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from cabin_bench import browser, sync_playwright

D = Path("artifacts/05-A-study" if "--study" in sys.argv else "artifacts/05-A-R5")
B = Path("artifacts/05-A-R4")
url = "http://127.0.0.1:5184/"


def save(f, x):
    f.parent.mkdir(parents=True, exist_ok=True)
    f.write_text(json.dumps(x, ensure_ascii=False, indent=2), encoding="utf8")


def run(pw, card, task):
    b = browser(pw, card)
    p = b.new_page(viewport=dict(width=1280, height=720))
    errors = []
    warnings = []
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.on(
        "console",
        lambda m: (
            (errors if m.type == "error" else warnings).append(m.text)
            if m.type in ("error", "warning")
            else None
        ),
    )
    p.goto(url + "body-lab.html", wait_until="networkidle")
    p.wait_for_function("!!window.studio")
    if task == "perf":
        res = p.evaluate(
            Path(__file__).with_name("measure.js").read_text(encoding="utf8")
        )
        res.update(errors=errors, warnings=warnings, version=b.version)
        save(D / "perf" / f"{card}.json", res)
        print(res["gpu"], res["frames"], res["models"], res["scan"], flush=True)
    elif task == "contact":
        save(
            D / "perf" / "contact.json",
            p.evaluate(
                Path(__file__).with_name("contact-check.js").read_text(encoding="utf8")
            ),
        )
    else:
        from gallery import capture

        capture(p, B, D)
        save(D / "controls.json", dict(errors=errors, warnings=warnings))
    b.close()
    assert not errors, errors[:3]


if __name__ == "__main__":
    with sync_playwright() as pw:
        for card in ["xe", "mx"] if "perf" in sys.argv else ["xe"]:
            run(pw, card, sys.argv[1])
