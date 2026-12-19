"""人物实验室实拍。每帧先求一次人体，再变更机位。"""

import sys, os

sys.path.insert(0, "scripts/r7")
from session import *

out = Path("artifacts/05-A-R7-AB-1/lab")


def visit(b, mode, role="balanced", extra=""):
    p = page(b)
    p.route_web_socket("**/*", lambda ws: None)
    p.on(
        "console",
        lambda m: print(m.text[:200], flush=True) if m.type == "error" else None,
    )
    p.set_viewport_size({"width": 832, "height": 468})
    p.goto(
        url + f"body-lab.html?life={mode}&model={role}&hide&split=0" + extra,
        wait_until="networkidle",
    )
    try:
        p.wait_for_function("!!window.daily", timeout=35000)
    except Exception:
        print(p.errors, p.locator("#stats").inner_text())
        raise
    p.evaluate("daily.r.setAnimationLoop(null)")
    return p


def shoot(p, d, t, views):
    d.mkdir(exist_ok=True, parents=True)
    data = p.evaluate(
        """([t,views])=>{daily.go(t,views[0]);return views.map((v,i)=>{if(i)daily.render(v);return daily.r.domElement.toDataURL("image/jpeg",.92).split(",")[1]})}""",
        [t, views],
    )
    for v, src in zip(views, data):
        (d / (v + ".jpg")).write_bytes(base64.b64decode(src))


def run(b, mode, role):
    p = visit(b, mode, role)
    t = p.evaluate("daily.start")
    print(role, mode, t, flush=True)
    path = out / role / mode
    if mode in ("seatPhone", "standPhone"):
        for cm in (22, 28, 32):
            p.evaluate("cm=>daily.A.phone.setDistance(cm/100)", cm)
            shoot(p, path / str(cm), t, ["eye", "right", "phone", "quarter"])
    elif mode in ("next", "prev", "read"):
        for i, u in enumerate(
            [0.72, 1.18, 1.37, 1.68, 1.84, 2.04, 2.43, 3.42]
            if mode != "read"
            else [1.4]
        ):
            shoot(p, path / str(i), u, ["eye", "paper", "right", "high"])
    elif mode in ("seatTap", "standTap"):
        for i, u in enumerate([t - 0.22, t - 0.1, t, t + 0.1, t + 0.22]):
            shoot(p, path / str(i), u, ["eye", "phone", "right"])
    else:
        shoot(
            p,
            path,
            t,
            ["eye", "watch", "front", "right", "top", "quarter", "back", "arm"],
        )
    assert not p.errors, p.errors
    p.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        b = browser(pw, "xe")
        for role in ["balanced", "tall"] if os.getenv("BOTH") else ["balanced"]:
            for mode in sys.argv[1:] or [
                "seatWatch",
                "standWatch",
                "rodWatch",
                "seatPhone",
                "standPhone",
                "seatTap",
                "standTap",
                "read",
                "next",
                "prev",
            ]:
                run(b, mode, role)
        b.close()
