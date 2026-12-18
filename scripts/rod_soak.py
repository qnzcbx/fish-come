"""真实生产连续持竿，前置定位不计入十分钟。"""

from rod_check import *
import time, subprocess

with sync_playwright() as pw:
    b = browser(pw, "mx")
    p = page(b)
    enter(p, "eco")
    p.wait_for_function("c.rod()&&c.pond()", timeout=90000)
    p.evaluate(
        """()=>{window.r=c.rod();window.w=c.walk;window.aqua=c.pond();w.stage(.85,2.42);a.cam.lookAt(.245,1.26,2.31)}"""
    )
    p.keyboard.press("e")
    p.wait_for_function("r.state().phase==='CarryRod'")
    p.evaluate(
        "w.stage(2.83,-1.95,true);a.cam.rotation.set(-.235,0,0,'YXZ');c.env.preview(10,'clear')"
    )
    p.keyboard.press("e")
    p.wait_for_function("r.state().phase==='HoldRod'", timeout=60000)
    p.keyboard.press("e")
    p.wait_for_function("r.state().phase==='Waiting'&&aqua.fish.ready", timeout=60000)
    session = p.context.new_cdp_session(p)
    start = time.monotonic()
    rows = []
    for i in range(101):
        p.wait_for_timeout(max(0, i * 6001 - 1000 * (time.monotonic() - start)))
        if i % 20 == 0:
            session.send("HeapProfiler.collectGarbage")
        data = p.evaluate(
            """()=>{const g=a.r.getContext();return {...c.metrics(),...aqua.stats(),heap:performance.memory.usedJSHeapSize,lost:g.isContextLost(),card:g.getParameter(g.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL),ids:aqua.wild.ids.size,clock:aqua.wild.time,rod:r.state(),errors:r.t.errors(),voices:c.watch.life.sound.mix?.voices,now:performance.now()}}"""
        )
        data.update(seconds=time.monotonic() - start, failures=p.errors)
        if i % 10 == 0:
            data["gpu"] = subprocess.getoutput(
                "nvidia-smi --query-gpu=timestamp,clocks.gr,temperature.gpu,utilization.gpu --format=csv"
            )
            print(
                i,
                data["seconds"],
                data["frames"],
                data["gpu"],
                data["errors"],
                flush=True,
            )
        rows.append(data)
        save(out / "soak.json", rows)
        assert (
            not data["lost"]
            and not p.errors
            and data["ids"] == 56
            and data["rod"]["phase"] == "Waiting"
        )
    save(out / "soak-frames.json", p.evaluate("samples"))
    shot(p, out, "soak")
    b.close()
