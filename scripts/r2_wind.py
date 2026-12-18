"""按统一时钟实拍标本室。连续一分钟按播放时间采样，分镜另存双版本高清帧。"""

from pathlib import Path
import base64, sys, time
from pond_check import browser, page, sync_playwright, save

out = Path("artifacts/05-A-R2")


def capture(dest, name, data):
    (dest / (str(name) + ".jpg")).write_bytes(base64.b64decode(data.split(",")[1]))


def launch(b):
    p = page(b)
    p.set_viewport_size(dict(width=960, height=540))
    p.on(
        "console",
        lambda e: print(e.text[:2400], flush=True) if e.type == "error" else None,
    )
    p.goto("http://127.0.0.1:5293/trees.html", timeout=90000)
    p.wait_for_function("!!window.lab", timeout=90000)
    p.evaluate("""async()=>{
      document.querySelector("form").hidden=true
      await lab.show('hero','fork')
      window.snap=(time,version=1,weights=false,strength=.86)=>{
        lab.configure({time,version,weights,strength})
        return lab.inspect().r.domElement.toDataURL('image/jpeg',.92)
      }
    }""")
    return p


def test(p):
    p.evaluate(
        'document.querySelector("form").hidden=false;document.querySelector("#view").value="fork"'
    )
    p.select_option("#preset", "0")
    assert p.evaluate("lab.inspect().skin.flow.value.length()===0")
    p.select_option("#preset", ".86")
    for angle in [-90, 90, 20]:
        p.evaluate(
            """a=>{const e=document.querySelector('#angle');e.value=a;e.dispatchEvent(new Event("input"))}""",
            angle,
        )
        assert p.evaluate(
            "a=>Math.abs(lab.inspect().skin.flow.value.angle()-a*Math.PI/180) % (Math.PI*2)<.0001 || Math.abs(lab.inspect().skin.flow.value.angle()-a*Math.PI/180-Math.PI*2)<.0001",
            angle,
        )
    p.mouse.move(710, 270)
    p.mouse.down()
    prev = p.evaluate("lab.inspect().cam.position.toArray()")
    p.mouse.move(758, 246, steps=4)
    p.mouse.up()
    assert p.evaluate("lab.inspect().cam.position.toArray()") != prev
    p.evaluate("lab.show('hero','fork')")

    p.select_option("#version", "2")
    p.select_option("#preset", "2.48")
    p.check("#weights")
    p.screenshot(path=out / "lab.png")
    p.uncheck("#weights")
    p.select_option("#speed", ".25")
    p.click("#wind")
    p.wait_for_timeout(600)
    assert p.evaluate("lab.inspect().playing && lab.inspect().time>0")
    p.click("#wind")
    assert not p.evaluate("lab.inspect().playing")
    p.select_option("#version", "1")
    p.evaluate('document.querySelector("form").hidden=true')
    for k in ["hero", "oak", "willow"]:
        p.evaluate('k=>lab.show(k,"fork")', k)
        capture(out, k, p.evaluate("snap(1.33,1,true)"))
    assert not p.errors, p.errors


def minute(p):
    p.set_viewport_size(dict(width=960, height=432))
    p.evaluate("window.onresize()")
    dest = out / "minute"
    dest.mkdir(exist_ok=True)
    times = []
    for name in ["fork", "leaf", "crown", "full"]:
        p.evaluate('v=>lab.show("hero",v)', name)
        print("开始", name, flush=True)
        start = time.monotonic()
        for j in range(120):
            t = j / 8
            time.sleep(max(0, start + t - time.monotonic()))
            frame = p.evaluate("t=>snap(t,2)", len(times) / 8)
            capture(dest, len(times), frame)
            times.append([name, t, time.monotonic() - start])
        time.sleep(max(0, start + 15 - time.monotonic()))
        save(dest / "time.json", times)
        print(name, round(time.monotonic() - start, 1), flush=True)
    assert not p.errors, p.errors


def clips(p):
    p.set_viewport_size(dict(width=640, height=360))
    p.evaluate("window.onresize()")
    for view, rate in [
        ("fork", 0.86),
        ("leaf", 0.86),
        ("crown", 2.48),
        ("root", 0.0),
        ("shore", 2.05),
    ]:
        p.evaluate("v=>lab.show('hero',v)", view)
        for mode in [0, 1]:
            dest = out / (view + str(mode))
            dest.mkdir(exist_ok=True)
            for j in range(61):
                capture(
                    dest, j, p.evaluate("a=>snap(...a)", [j * 0.1, mode, False, rate])
                )
            print(view, mode, flush=True)
    assert not p.errors, p.errors


if __name__ == "__main__":
    with sync_playwright() as pw:
        b = browser(pw, "mx")
        p = launch(b)
        if "measure" in sys.argv:
            save(
                out / "motion.json",
                p.evaluate(Path("scripts/r2_measure.js").read_text(encoding="utf8")),
            )
            print("变换反馈完成", flush=True)
            sys.argv.remove("measure")
        for cmd in sys.argv[1:]:
            {"test": test, "minute": minute, "clips": clips}[cmd](p)
        b.close()
