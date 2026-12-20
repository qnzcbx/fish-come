"""单浏览器验证。运行前在仓库根启动 Vite，参数为开发服务地址。"""

import json, sys
from pathlib import Path
from playwright.sync_api import sync_playwright

base = Path(__file__).resolve().parent
url = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:5184").rstrip(
    "/"
) + "/experiments/character-deformation/"
shots = base / "views" / "e"
shots.mkdir(exist_ok=True)


def write(name, data):
    (base / ("e-" + name + ".json")).write_text(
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
    # 快捷机位、原动作状态、逐帧与形态开关都从实际控件进入一次。
    for label, view in [
        ("腋间 · 背侧", "axilla"),
        ("后仰 · 上臂", "rodLow"),
        ("前斜 · 腋下", "rodFront"),
    ]:
        p.get_by_role("button", name=label).click()
        p.wait_for_function(
            "v=>study.state.view===v&&study.state.mode==='rodWatch'&&!study.state.motion&&study.state.t===1.2",
            arg=view,
        )
    p.screenshot(path=shots / "lab.jpg", quality=94)
    p.get_by_role("button", name="下一帧").click()
    p.wait_for_function("study.state.t>1.21")
    p.get_by_role("button", name="动作 × 形变").click()
    p.wait_for_function("study.state.layout==='matrix'")
    p.get_by_label("屈肘修正").uncheck()
    p.wait_for_function("!study.state.joint")
    p.add_style_tag(
        content="aside,footer{display:none}.stage,.panels{inset:0}main{flex-direction:row}.panels span{font-size:15px}"
    )
    from evidence import angles

    shot("axilla", 1644, 886, view="axilla")
    shot("axilla-matrix", 1644, 1772, view="axilla", layout="matrix")
    shot("axilla-180", 1644, 886, view="axilla", height=180)
    shot("axilla-cross", 1644, 886, view="axilla", light="cross")
    for style in ["solid", "normals", "wire"]:
        shot("axilla-" + style, 1644, 886, view="axilla", style=style)
    for view in ("rodFront", "rodLow"):
        shot(view, 2016, 1092, view=view, motion=False)
        shot(view + "-matrix", 1728, 1872, view=view, layout="matrix", motion=False)
        shot(
            view + "-near",
            1440,
            755,
            view=view,
            focus="Upper",
            side="L",
            zoom=1.14,
            style="uniform",
        )
        for light in ["edge", "cross"]:
            shot(view + "-" + light, 1380, 746, light=light, view=view)
        shot(view + "-shirt", 1416, 766, style="cloth", view=view)
    for style in ["wire", "heat", "solid", "bones", "normals"]:
        shot(
            "arm-" + style,
            1332,
            674,
            view="rodLow",
            style=style,
            focus="Upper",
            bone="Upper",
            side="L",
        )
    for name, kw in [
        ("raw", dict(shape=False, helper=False)),
        ("no-shoulder", dict(shoulder=False)),
        ("no-twist", dict(twist=False)),
        ("no-keys", dict(shape=False)),
    ]:
        shot(name, 1344, 728, view="rodLow", style="uniform", **kw)
    for n, roll in [
        (0, 0),
        (30, 0),
        (45, 0),
        (60, -32),
        (90, 0),
        (90, 75),
        (120, -52),
        (135, 0),
        (145, 0),
        (145, 67),
    ]:
        shot(
            f"elbow-{n}-{roll}",
            1248,
            575,
            mode="joint",
            focus="Fore",
            side="R",
            R=angles(n, roll),
            view="right",
            light="cross",
            style="uniform",
        )
    for ab in [0, 30, 45, 60, 90, 120]:
        shot(
            "open-" + str(ab),
            1280,
            596,
            mode="joint",
            focus="Upper",
            side="L",
            L=angles(39, 13, 9, 0, ab),
            view="back" if ab == 60 else "front",
        )
    for name, mode, view, focus, side, t, style in [
        ("idle", "idle", "front", "torso", "R", 0, "clay"),
        ("idle-side", "idle", "left", "torso", "L", 0, "uniform"),
        ("phone", "standPhone", "incident", "torso", "R", 1.007, "clay"),
        ("phone-eye", "standPhone", "eye", "torso", "R", 1.007, "cloth"),
        ("watch", "seatWatch", "angle", "torso", "L", 1.2, "clay"),
        ("watch-eye", "seatWatch", "eye", "torso", "L", 1.2, "cloth"),
        ("rod", "rod", "angle", "seat", "R", 1.2, "cloth"),
        ("rod-eye", "rodWatch", "eye", "torso", "L", 1.2, "cloth"),
        ("seated", "seatPhone", "left", "legs", "L", 1.2, "clay"),
        ("seam", "seatPhone", "left", "legs", "L", 1.2, "cloth"),
        ("seam-back", "seatPhone", "rear", "legs", "L", 1.2, "cloth"),
        ("tap", "seatTap", "eye", "torso", "L", 1.55, "cloth"),
        ("lower", "lower", "angle", "torso", "R", 2.1, "cloth"),
        ("reach", "reach", "left", "torso", "R", 0, "clay"),
        ("reach-top", "reach", "top", "torso", "R", 0, "cloth"),
        ("knee", "lap", "right", "Shin", "R", 0, "clay"),
        ("extend", "extend", "left", "legs", "L", 2.5, "clay"),
        ("knee-low", "seatPhone", "kneeSide", "seat", "R", 1.2, "clay"),
        ("load", "settle", "left", "seat", "L", 1.42, "cloth"),
        ("page", "next", "top", "seat", "R", 1.64, "cloth"),
        ("page-eye", "prev", "eye", "torso", "R", 1.64, "cloth"),
        ("lift", "pot", "front", "torso", "R", 1.78, "cloth"),
        ("pour", "pot", "angle", "torso", "R", 2.89, "uniform"),
        ("pour-eye", "pot", "eye", "torso", "R", 2.89, "cloth"),
        ("sip", "cup", "front", "torso", "R", 2.98, "clay"),
        ("sip-eye", "cup", "eye", "torso", "R", 2.86, "cloth"),
        ("arc", "arc", "rear", "Upper", "R", 3.17, "cloth"),
    ]:
        shot(
            name,
            1456,
            692,
            mode=mode,
            t=t,
            view=view,
            style=style,
            side=side,
            focus=focus,
        )
    for name, mode, view, t in [
        ("phone", "standPhone", "incident", 1.007),
        ("watch", "seatWatch", "angle", 1.2),
        ("rod", "rodWatch", "rodLow", 1.2),
        ("palm", "seatPhone", "left", 1.2),
        ("page", "prev", "right", 1.64),
    ]:
        shot(
            "short-" + name,
            1260,
            658,
            mode=mode,
            view=view,
            t=t,
            height=180,
            style="cloth" if name in ["palm", "page"] else "clay",
            focus="legs" if name == "palm" else "torso",
            zoom=1.44 if name == "palm" else 1,
        )
    shot("25", 1440, 720, layout="25", scheme="E", mode="next", t=1.64, motion=True)
    shot("26", 1440, 814, layout="26", scheme="E", mode="next", t=1.64, motion=True)


def sequence(mode, view, focus, style, side, layout):
    # 从同一 WebGL 画布同步取帧。保留时间戳和分栏，缩放仅用于动图预览。
    from PIL import Image, ImageDraw, ImageFont
    import math, base64, io

    p.set_viewport_size(
        dict(
            width=944,
            height=506 if view == "axilla" else 566 if layout == "matrix" else 440,
        )
    )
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
            scheme="DE",
            motion=view != "axilla",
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
            for col, key in enumerate(["D 稳定基线", "E 候选"]):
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
        shots / (("axilla" if view == "axilla" else mode) + ".webp"),
        save_all=True,
        append_images=frames[1:],
        duration=83,
        quality=84,
        method=2,
        loop=0,
    )
    print("连续", mode, len(frames), flush=True)


def sweep():
    height = 180 if "180" in sys.argv else 185
    p.set_viewport_size(dict(width=644, height=399))
    log = base / f"e-motion-{height}.json"
    if "resume" in sys.argv and log.exists():
        records.update(json.loads(log.read_text("utf8")))
    for mode in [
        "pot",
        "cup",
        "lower",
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
                    "rodWatch",
                    "lower",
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
                if key in records:
                    continue
                row = p.evaluate(
                    "async a=>(await import('./measure.ts')).sweep(study,...a)",
                    [mode, side, motion, height],
                )
                records[key] = row
                print(key, row["frames"], row["rows"]["D"]["maxRollStep"], flush=True)
                write("motion-" + str(height), records)


def films():
    p.add_style_tag(
        content="aside,footer,.panels{display:none}.stage{inset:0}main{flex-direction:row}"
    )
    for args in [
        ("rodWatch", "rodLow", "torso", "clay", "L", "matrix"),
        ("rodWatch", "axilla", "torso", "clay", "L", "normal"),
        ("pot", "angle", "torso", "cloth", "R", "normal"),
        ("cup", "right", "torso", "clay", "R", "normal"),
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
        if len(sys.argv) < 4 or args[0] in sys.argv[3:]:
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
    p.goto(url + ("?withH" if "withH" in sys.argv else ""))
    p.wait_for_function(
        'window.study?.run && !document.querySelector("strong")', timeout=50000
    )
    task = sys.argv[2] if len(sys.argv) > 2 else "all"
    if task == "paired":
        from evidence import paired

        paired(p, write, high)
    if task == "stitch":
        from evidence import tailoring

        tailoring(p, shots, write)
    if task == "hfilms":
        from evidence import native_motion

        native_motion(p, write)
    if task in ("native", "fixtures"):
        from evidence import native_checks, fixtures

        if task == "native":
            native_checks(p, base, write)
        else:
            fixtures(p, base)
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
            first = json.loads((base / ("e-" + target + ".json")).read_text("utf8"))
            assert first["gpu"] == record["gpu"] and first["size"] == record["size"]
            for h, models in record["models"].items():
                for label, row in models.items():
                    assert first["models"][h][label]["bytes"] == row["bytes"]
            first["repeat"] = record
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
                scheme="E",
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
