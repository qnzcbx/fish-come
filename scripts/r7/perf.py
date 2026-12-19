"""独占页面以正常时钟测量。关闭录屏和截屏，保留逐帧原始记录。"""

from session import *
import math, statistics, os

phone_only = bool(os.environ.get("R7_PHONE"))

preview = "http://127.0.0.1:5284/"
ctx = {}
try:
    exec(
        Path("scripts/life-intel.py").read_text("utf8").split("if len(sys.argv)>1:")[0],
        ctx,
    )
except Exception as e:
    print("本机驱动无可用读数", e)
    ctx.clear()
sample = ctx.get("sample", lambda: [])


def test(b, model, quality):
    p = start(b, model, quality, preview, False)
    info = p.evaluate(
        """()=>{const g=r.getContext();return {gpu:g.getParameter(g.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL),first:samples.visible,ready:performance.getEntriesByType('mark').filter(v=>/all|tools|stable/.test(v.name)).map(v=>[v.name,v.startTime]),load:performance.now(),files:performance.getEntriesByType('resource').filter(v=>/glb|arm.bin/.test(v.name)).map(v=>[v.name,v.transferSize,v.duration]),screen:[innerWidth,innerHeight],buffer:[g.drawingBufferWidth,g.drawingBufferHeight]}}"""
    )
    print(model, quality, info, flush=True)
    assert "Iris" in info["gpu"]
    assert len(
        [u for u in info["files"] if "balanced-" in u[0] or "tall-" in u[0]]
    ) == int(model != "r3")
    p.evaluate("F.stage(2.47,-1.95,true)")
    p.wait_for_function("c.pond()?.fish?.ready", timeout=75000)
    p.evaluate("""()=>{c.view(0); window.rec=(n,go)=>new Promise(ok=>{
   const rows=[]
   c.lens.restore=()=>{const m=c.metrics();rows.push([performance.now(),m.calls,m.triangles,m.completed,m.textures,m.geometries,m.programs,W.state().phase,F.speed]);if(rows.length>=n+1){c.lens.restore=undefined;ok(rows)}}
   go()
 })}""")

    def bench(key, n, go="", init="", wait=""):
        if init:
            p.evaluate("()=>{" + init + "}")
        if wait:
            p.wait_for_function(wait, timeout=40000)
        pre = sample()
        rows = p.evaluate("rec(" + str(n) + ",()=>{" + go + "})")
        delta = [j[0] - i[0] for i, j in zip(rows, rows[1:])]
        data = dict(
            fps=round(n * 1000 / sum(delta), 2),
            p95=round(sorted(delta)[math.ceil(0.95 * n) - 1], 2),
            calls=round(statistics.mean(i[1] for i in rows[1:])),
            triangles=round(statistics.mean(i[2] for i in rows[1:])),
            completed=rows[-1][3] - rows[0][3],
            before=pre,
            after=sample(),
        )
        print(key, data, flush=True)
        info[key] = dict(**data, rows=rows)
        save(
            out
            / ("phone-final" if phone_only else "perf-final")
            / f"{model}-{quality}.json",
            info,
        )

    bench("warm", 18)
    if not phone_only:
        bench("window", 42)
        bench(
            "walk",
            32,
            'F.stage(2.72,4.14);cam.rotation.set(-.52,0,0,"YXZ");ctl.axes(0,-1)',
        )
        bench(
            "bank",
            42,
            "",
            'ctl.axes(0,0);F.stage(2.47,-1.95,true);cam.rotation.set(-1.46,0,0,"YXZ");',
            "rec(8,()=>{}).then(()=>true)",
        )
        bench(
            "watch", 32, "", "c.view(0);W.toggle()", 'W.state().phase==="InspectWatch"'
        )
    else:
        p.evaluate("c.view(0)")
    p.evaluate("W.toggle('phone')")
    p.wait_for_function("W.state().phase==='InspectPhone'", timeout=30000)
    xy = p.evaluate(
        """()=>{const v=W.inspect().device.screen.localToWorld(new T.Vector3(16,-24,0)).project(cam);return [(1+v.x)*640,(1-v.y)*360]}"""
    )
    p.mouse.click(*xy)
    bench("phone", 28)
    if phone_only:
        assert not p.errors, p.errors
        p.close()
        time.sleep(5)
        return
    bench(
        "tea",
        30,
        "L.sip()",
        'W.cancel(true);c.view(0);L.begin("cup")',
        'W.state().phase==="Hold"',
    )
    bench(
        "page",
        26,
        "",
        'W.cancel(true);c.view(0);L.begin("next")',
        'W.state().phase==="Turn"',
    )
    bench("rest", 24, "W.cancel(true);c.view(0)")
    assert not p.errors, p.errors
    p.close()
    time.sleep(4)


with sync_playwright() as pw:
    b = browser(pw, "xe")
    for q, model in [
        ("low", "r3"),
        ("low", "balanced"),
        ("low", "tall"),
        ("high", "r3"),
        ("high", "balanced"),
        ("high", "tall"),
    ]:
        if len(sys.argv) == 1 or model + "-" + q in sys.argv:
            test(b, model, q)
    b.close()
