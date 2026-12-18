"""真实场景轮换。截图与计时分开。独显读数为设备级，不能推算单进程显存。"""

from visual import *
import subprocess, time, threading

culling = "frustum" in sys.argv
modes = ["balanced", "frustum"] if culling else ["off", "r3", "full", "balanced"]
cases = [
    "down",
    "wait",
    "window",
    "carry",
    "seat",
    "left",
    "right",
    "room",
    "watch",
    "rain",
    "night",
    "outside",
]
probe = Path(__file__).with_name("game.js").read_text("utf8")


def clocks(done, data):
    while not done.is_set():
        s = subprocess.run(
            [
                "nvidia-smi",
                "--query-gpu=memory.used,memory.total,temperature.gpu,clocks.gr,utilization.gpu",
                "--format=csv,noheader,nounits",
            ],
            capture_output=True,
            text=True,
            creationflags=subprocess.CREATE_NO_WINDOW,
        )
        data.append([time.time(), s.stdout.strip()])
        done.wait(1)


def run(pw, card, width, q, photos):
    b = browser(pw, card)
    p = page(b)
    p.set_viewport_size(dict(width=width, height=width * 9 // 16))
    p.route_web_socket("**/*", lambda ws: None)
    warnings = []
    p.on(
        "console",
        lambda m: warnings.append(m.text[:320]) if m.type == "warning" else None,
    )
    p.goto(url + "character-load.html?model=off&clean&no-flash&q=" + q, timeout=90000)
    p.wait_for_function("!!window.loadLab", timeout=120000)
    device = p.evaluate(
        """()=>{const g=loadLab.r.getContext();return g.getParameter(g.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)}"""
    )
    print(device, width, q, flush=True)
    assert ("MX330" if card == "mx" else "Iris") in device
    data = dict(
        device=device,
        version=b.version,
        viewport=width,
        q=q,
        warnings=warnings,
        errors=p.errors,
        sets=[],
        telemetry=[],
    )
    folder = out / ("frustum" if culling else "game-load" if photos else "performance")
    path = folder / f"{card}-{width}-{q}.json"
    done = threading.Event()
    if card == "mx" and not photos:
        threading.Thread(
            target=clocks, args=(done, data["telemetry"]), daemon=True
        ).start()
    try:
        for index, order in enumerate([modes] if photos else [modes, modes[::-1]]):
            for mode in order:
                for key in (
                    ["wait", "down", "window"]
                    if culling
                    else cases
                    if photos or (width == 1280 and q == "high" and index == 0)
                    else ["down", "wait"]
                ):
                    begin = time.time()
                    result = p.evaluate(
                        probe,
                        [
                            mode,
                            key,
                            5 if photos else 10,
                            2 if photos else (42 if key in ("down", "wait") else 16),
                        ],
                    )
                    result.update(begin=begin, end=time.time(), round=index)
                    assert (
                        result["fish"]
                        and result["newBody"]
                        == (mode in ("balanced", "full", "frustum"))
                        and (mode == "r3" or not any(result["old"]))
                    ), result["old"]
                    if mode == "r3":
                        if key in [
                            "down",
                            "wait",
                            "rain",
                            "night",
                            "left",
                            "right",
                            "outside",
                        ]:
                            assert result["setup"]["phase"] == "Waiting", result[
                                "setup"
                            ]
                        if key == "watch":
                            assert result["setup"]["watch"] == "InspectWatch"
                    if photos:
                        target = folder / mode / (key + ".jpg")
                        target.parent.mkdir(exist_ok=True, parents=True)
                        p.screenshot(path=target, quality=94)
                    data["sets"].append(result)
                    save(path, data)
                print(index, mode, len(data["sets"]), flush=True)
    finally:
        done.set()
        b.close()
    assert not p.errors, p.errors


with sync_playwright() as pw:
    if "photos" in sys.argv:
        run(pw, "xe", 1280, "high", True)
    else:
        for card in [c for c in sys.argv[1:] if c in ["mx", "xe"]]:
            for w, q in [(1280, "high"), (1440, "high"), (1280, "low"), (1440, "low")]:
                run(pw, card, w, q, False)
                if culling:
                    break
