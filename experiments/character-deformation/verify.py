"""单浏览器验证。运行前在仓库根启动 Vite，参数为开发服务地址。"""

import json, sys
from pathlib import Path
from playwright.sync_api import sync_playwright

base = Path(__file__).resolve().parent
url = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:5184").rstrip(
    "/"
) + "/experiments/character-deformation/"
shots = base / "views"
shots.mkdir(exist_ok=True)


def write(name, data):
    (base / (name + ".json")).write_text(
        json.dumps(data, ensure_ascii=False, indent=2), "utf8"
    )


def shot(name, w=1350, h=600, **o):
    p.set_viewport_size(dict(width=w, height=h))
    p.evaluate("o=>studySet(o)", o)
    p.wait_for_function(
        """o=>{
 const data=study.r.domElement.dataset.frame
 if (!data||document.querySelector("strong"))return false
 const f=JSON.parse(data)
 return Object.keys(o).every(k=>JSON.stringify(f[k])===JSON.stringify(o[k]))&&study.r.domElement.width===innerWidth
 }""",
        arg=o,
        timeout=40000,
    )
    p.screenshot(path=shots / (name + ".jpg"), quality=94)
    print(name, flush=True)


def capture():
    # 先走一遍实际界面的快捷键、步进、对照和形态开关。
    p.get_by_role("button", name="看表 1.200 s").click()
    p.wait_for_function('study.state.mode==="seatWatch"')
    p.get_by_role("button", name="下一帧").click()
    p.wait_for_function("study.state.t>1.21")
    p.get_by_role("button", name="上一帧").click()
    p.get_by_role("button", name="动作 × 形变").click()
    p.wait_for_function('study.state.layout==="matrix"')
    p.get_by_label("屈肘修正").uncheck()
    p.wait_for_function("!study.state.joint")
    p.get_by_role("button", name="圈图 · 右膝").click()
    p.wait_for_function(
        'study.state.mode==="seatPhone" && study.state.t===1.2 && study.state.view==="kneeSide" && study.state.side==="R"'
    )
    p.get_by_role("button", name="取机 1.007 s").click()
    p.wait_for_function('study.state.mode==="standPhone" && study.state.joint')
    p.screenshot(path=shots / "lab.jpg", quality=93)
    p.add_style_tag(
        content="aside,footer{display:none}.stage,.panels{inset:0}main{flex-direction:row}.panels span{font-size:15px}"
    )
    for mode, t, side, name in [
        ("standPhone", 1.007, "R", "phone"),
        ("seatWatch", 1.2, "L", "watch"),
    ]:
        opts = dict(mode=mode, t=t, side=side)
        shot(name, 1480, 762, **opts)
        shot(
            name + "-elbow",
            1548,
            524,
            **opts,
            scheme="ACD",
            focus="Fore",
            style="uniform",
        )
        shot(name + "-eye", 1512, 496, **opts, view="eye", style="cloth", motion=True)
        shot(name + "-matrix", 1344, 848, **opts, layout="matrix", view="angle")
    for deg, roll in [(30, 0), (60, -36), (90, 0), (90, 72), (120, -58), (145, 0)]:
        L = dict(elbow=deg, knee=0, roll=roll, wrist=0, open=14, forward=0, turn=0)
        shot(
            "elbow" + str(deg) + ("-roll" if roll and deg == 90 else ""),
            1350,
            488,
            scheme="ACD",
            mode="joint",
            focus="Fore",
            style="uniform",
            side="L",
            view="left",
            L=L,
            R=L,
            t=0,
        )
    for style in ["heat", "wire", "normals", "solid", "bones"]:
        shot(
            style,
            1336,
            660,
            mode="standPhone",
            focus="Fore",
            style=style,
            view="right" if style in ("wire", "solid", "bones") else "incident",
            t=1.007,
        )
    for view in ("front", "left", "back", "top"):
        shot(
            "shoulder-" + view,
            1200,
            594,
            mode="abduct" if view != "top" else "reach",
            t=0,
            focus="Upper",
            view=view,
            side="L",
        )
    for name, mode, side, t in [
        ("knee", "lap", "left", 0),
        ("fossa", "relax", "rear", 0),
        ("support", "next", "left", 1.64),
        ("feet", "relax", "right", 0),
    ]:
        shot(
            name,
            1320,
            614,
            mode=mode,
            view=side,
            focus="Shin" if name in ["knee", "fossa"] else "legs",
            side="L",
            motion=True,
            t=t,
        )
    for name, mode, view in [
        ("reach", "reach", "angle"),
        ("rod", "rod", "angle"),
        ("wrist", "standWatch", "eye"),
        ("reading", "next", "eye"),
    ]:
        shot(
            name,
            1472,
            578,
            mode=mode,
            view=view,
            scheme="D",
            layout="pair",
            focus="seat" if name == "rod" else "torso",
            motion=True,
            t=1.64 if mode == "next" else 1.18 if mode == "standWatch" else 0,
        )
    for name, t in [("tap-in", 1.425), ("tap", 1.55), ("tap-out", 1.675)]:
        shot(
            name,
            1440,
            796,
            mode="seatTap",
            layout="matrix",
            view="eye",
            style="cloth",
            side="L",
            t=t,
        )
    for tag, mode, t, focus, view, style in [
        ("seated", "seatPhone", 1.2, "legs", "left", "clay"),
        ("seated-shirt", "seatPhone", 1.2, "legs", "left", "cloth"),
        ("seated-back", "seatPhone", 1.2, "legs", "back", "clay"),
        ("seated-front", "seatPhone", 1.2, "legs", "front", "clay"),
        ("seated-top", "seatPhone", 1.2, "legs", "top", "clay"),
        ("seated-side", "seatPhone", 1.2, "legs", "right", "clay"),
        ("seated-joint", "seatPhone", 1.2, "Shin", "left", "uniform"),
        ("seated-standing", "idle", 0, "legs", "left", "clay"),
        ("seated-extend", "extend", 2.5, "legs", "left", "clay"),
        ("seated-load", "settle", 1.35, "seat", "left", "cloth"),
        ("seated-settled", "settle", 2.7, "seat", "angle", "clay"),
    ]:
        shot(
            tag,
            1456,
            690,
            mode=mode,
            t=t,
            focus=focus,
            view=view,
            side="L",
            style=style,
        )
    shot(
        "circled",
        1340,
        877,
        mode="seatPhone",
        t=1.2,
        side="R",
        view="kneeSide",
        focus="seat",
    )
    shot(
        "circled-knee",
        1430,
        464,
        mode="seatPhone",
        t=1.2,
        side="R",
        view="kneeSide",
        focus="Shin",
        zoom=1.04,
    )
    shot("25", 1440, 720, layout="25", scheme="D", mode="next", t=1.64, motion=True)
    shot("26", 1440, 814, layout="26", scheme="D", mode="next", t=1.64, motion=True)
    shot(
        "short",
        1336,
        685,
        scheme="CD",
        mode="prev",
        height=180,
        t=1.64,
        view="right",
        motion=True,
    )
    shot(
        "page",
        1240,
        780,
        layout="matrix",
        mode="next",
        t=1.64,
        focus="Fore",
        view="angle",
        style="cloth",
    )


def sequence(mode, view, focus, style, side, layout):
    # 从同一 WebGL 画布同步取帧。保留时间戳和分栏，缩放仅用于动图预览。
    from PIL import Image, ImageDraw, ImageFont
    import math, base64, io

    p.set_viewport_size(dict(width=944, height=566 if layout == "matrix" else 440))
    p.evaluate(
        "async o=>study.update({...(await import('./pose.ts')).defaults,...o})",
        dict(
            mode=mode,
            view=view,
            layout=layout,
            side=side,
            focus=focus,
            t=0,
            style=style,
            scheme="CD",
            motion=True,
        ),
    )
    duration = p.evaluate("study.run.duration")
    font = ImageFont.truetype("C:/Windows/Fonts/msyh.ttc", 14)
    frames = []
    count = math.ceil(duration * 12)
    for i in range(count + 1):
        t = duration * i / count
        data = p.evaluate(
            """t=>{study.state.t=t;study.draw();return study.r.domElement.toDataURL("image/jpeg",.93).split(",")[1]}""",
            t,
        )
        frame = Image.open(io.BytesIO(base64.b64decode(data))).convert("RGB")
        draw = ImageDraw.Draw(frame)
        for row in range(2 if layout == "matrix" else 1):
            for col, key in enumerate(["C 原形变", "D 新形变"]):
                note = (
                    ("  ·  " + ("新动作" if row else "原动作"))
                    if layout == "matrix"
                    else ""
                )
                draw.text(
                    (10 + col * frame.width // 2, 8 + row * frame.height // 2),
                    key + note,
                    fill="#23473d",
                    font=font,
                )
        draw.text((10, frame.height - 27), f"{t:.2f} s", font=font, fill="#23473d")
        frames.append(frame)
    frames[0].save(
        shots / (mode + ".webp"),
        save_all=True,
        append_images=frames[1:],
        duration=83,
        quality=84,
        method=2,
        loop=0,
    )
    print("连续", mode, len(frames), flush=True)


def sweep():
    p.set_viewport_size(dict(width=920, height=540))
    for mode in [
        "settle",
        "extend",
        "cycle",
        "twist",
        "pole",
        "sweep",
        "arc",
        "reach",
        "abduct",
        "idle",
        "lap",
        "relax",
        "standWatch",
        "seatWatch",
        "standPhone",
        "seatPhone",
        "standTap",
        "seatTap",
        "next",
        "prev",
        "rodWatch",
        "rod",
    ]:
        for side in (
            "LR" if mode in ["twist", "pole", "sweep", "arc", "extend"] else "R"
        ):
            for motion in (
                [False, True]
                if mode
                in [
                    "standWatch",
                    "seatWatch",
                    "standPhone",
                    "seatPhone",
                    "standTap",
                    "seatTap",
                    "next",
                    "prev",
                ]
                else [True]
            ):
                key = (
                    mode
                    + (
                        "-" + side
                        if mode in ["twist", "pole", "sweep", "arc", "extend"]
                        else ""
                    )
                    + ("" if motion else "-base")
                )
                row = p.evaluate(
                    "async a=>(await import('./measure.ts')).sweep(study,...a)",
                    [mode, side, motion],
                )
                records[key] = row
                print(key, row["frames"], row["rows"]["D"]["maxRollStep"], flush=True)
                write("motion", records)


def films():
    p.add_style_tag(
        content="aside,footer,.panels{display:none}.stage{inset:0}main{flex-direction:row}"
    )
    for args in [
        ("standPhone", "angle", "torso", "clay", "R", "matrix"),
        ("seatWatch", "angle", "torso", "clay", "L", "matrix"),
        ("standWatch", "front", "torso", "cloth", "L", "matrix"),
        ("seatPhone", "angle", "torso", "cloth", "R", "matrix"),
        ("seatTap", "angle", "torso", "cloth", "L", "matrix"),
        ("next", "angle", "torso", "cloth", "R", "matrix"),
        ("prev", "top", "seat", "clay", "R", "matrix"),
        ("settle", "left", "seat", "clay", "L", "normal"),
        ("extend", "left", "legs", "clay", "L", "normal"),
        ("sweep", "right", "Fore", "uniform", "R", "normal"),
        ("twist", "angle", "Hand", "clay", "L", "normal"),
        ("arc", "front", "Upper", "clay", "R", "normal"),
        ("pole", "front", "Fore", "clay", "L", "normal"),
    ]:
        sequence(*args)


def tea(b):
    # 单独打开原有完整场景的 balanced 对照，避免将实验剖面接入正式控制器。
    sys.path.insert(0, str(base.parents[1] / "scripts/r7"))
    from session import start, photo

    page = start(b, "balanced", site=url.split("experiments/")[0])
    phase = page.evaluate("""()=>{
        W.cancel(true);step();L.begin('pot');until('Lift');until('Pour')
        step(.04, 7)
        return status7()
    }""")
    print(phase, flush=True)
    assert phase["phase"] == "Pour"
    for name, view in [("tea", "eye"), ("tea-side", "side")]:
        photo(page, shots / (name + ".jpg"), view)
    assert not page.errors, page.errors
    page.close()


with sync_playwright() as pw:
    high = "high" in sys.argv
    b = pw.chromium.launch(
        args=[
            "--enable-gpu",
            "--use-angle=d3d11",
            "--force-high-performance-gpu" if high else "--force-low-power-gpu",
        ]
    )
    if sys.argv[2:3] == ["tea"]:
        tea(b)
        b.close()
        sys.exit(0)
    p = b.new_page(viewport={"width": 1420, "height": 832}, device_scale_factor=1)
    p.route_web_socket("**/*", lambda w: None)
    errors = []
    records = {}
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.on(
        "console", lambda m: errors.append(m.text[:500]) if m.type == "error" else None
    )
    p.goto(url)
    p.wait_for_function(
        'window.study?.run && !document.querySelector("strong")', timeout=50000
    )
    task = sys.argv[2] if len(sys.argv) > 2 else "all"
    if task in ("metrics", "all"):
        p.add_style_tag(
            content="aside,footer,.panels{display:none}.stage{inset:0}main{flex-direction:row}"
        )
        p.set_viewport_size(dict(width=960, height=540))
        p.wait_for_function(
            "study.r.domElement.width===960 && study.r.domElement.height===540"
        )
        record = p.evaluate("async()=> (await import('./measure.ts')).measure(study)")
        assert record["size"] == [960, 540], record["size"]
        print(record["gpu"], flush=True)
        target = "metrics-high" if high else "metrics"
        if "repeat" in sys.argv:
            # 同一块 GPU 的独立复测只追加各配置的计时，保留首轮长帧。
            first = json.loads((base / (target + ".json")).read_text("utf8"))
            assert first["gpu"] == record["gpu"] and first["size"] == record["size"]
            times = {}
            for label in "ACD":
                row = record["models"]["185"][label]
                assert first["models"]["185"][label]["bytes"] == row["bytes"]
                times[label] = {
                    k: row[k]
                    for k in ("clay", "cloth", "zero", "plain", "dense")
                    if k in row
                }
            first["repeat"] = times
            write(target, first)
        else:
            write(target, record)
        if task == "all":
            p.reload()
            p.wait_for_function(
                'window.study?.run && !document.querySelector("strong")', timeout=50000
            )
    if task in ("capture", "all"):
        capture()
    if task in ("fit", "all"):
        p.add_style_tag(
            content="aside,footer{display:none}.stage,.panels{inset:0}main{flex-direction:row}"
        )
        # 同时看两种身高白模与成衣，用同一个正交视宽核对手指接触和臀下间隙。
        for stature in (180, 185):
            shot(
                "fit-" + str(stature),
                1500,
                694,
                scheme="D",
                height=stature,
                mode="seatPhone",
                focus="legs",
                view="left",
                layout="pair",
                side="L",
                t=1.2,
                zoom=1.37,
            )
    if task in ("sweep", "all"):
        sweep()
    if task in ("contacts", "all"):
        p.set_viewport_size(dict(width=760, height=460))
        checks = p.evaluate("async()=> (await import('./measure.ts')).contacts(study)")
        write("contacts", checks)
        for name, c in checks.items():
            assert c["wristMM"] < 0.05 and c["rotationDeg"] < 0.05, (name, c)
            if "padMM" in c:
                assert (
                    c["padMM"] < 0.05 and c["minTipZMM"] >= 0 and c["minPadZMM"] >= 0
                ), (name, c)
                print(name, c, flush=True)
    if task in ("seating", "all"):
        p.set_viewport_size(dict(width=670, height=480))
        data = p.evaluate("async()=> (await import('./seating.ts')).seating(study)")
        write("seating", data)
        print("坐姿采样", len(data))
    if task in ("films", "all"):
        films()
    b.close()
    assert not errors, errors
