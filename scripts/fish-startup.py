"""开发与生产分别用新上下文、同页重载测量小屋。"""

import json, sys
from pathlib import Path
from playwright.sync_api import sync_playwright

run = sys.argv[1]
root = Path("artifacts/04-A") / run
root.mkdir(exist_ok=True, parents=True)
file = root / "startup.json"
if run == "before" and file.exists():
    raise SystemExit("基线已有记录")
record = {"js": {f.name: f.stat().st_size for f in Path("dist/assets").glob("*.js")}}
with sync_playwright() as pw:
    b = pw.chromium.launch(
        args=["--enable-gpu", "--use-angle=d3d11", "--force-low-power-gpu"]
    )
    targets = [("dev", 5293), ("prod", 5295)]
    if run == "control":
        targets = [("old1", 5296), ("new1", 5295), ("new2", 5295), ("old2", 5296)]
    for mode, port in targets:
        p = b.new_page(viewport={"width": 1440, "height": 810})
        errors = []
        p.on("pageerror", lambda e: errors.append(str(e)))
        p.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        p.add_init_script("""{
    performance.setResourceTimingBufferSize(2000)
    const proto=WebGL2RenderingContext.prototype,f=proto.fenceSync
    const m=window.probe04={frames:[]}
    proto.fenceSync=function(...a){m.frames.push(performance.now());return f.apply(this,a)}
    new MutationObserver(()=>{
     if(!m.gpu&&document.querySelector('canvas[data-ready]')){
        m.gpu=performance.now()
        requestAnimationFrame(()=>requestAnimationFrame(()=>m.visible=performance.now()))
     }
    }).observe(document,{subtree:true,attributes:true,attributeFilter:['data-ready']})
    }""")
        for cold in [True, False]:
            kind = mode + ("-cold" if cold else "-warm")
            if cold:
                p.goto(f"http://127.0.0.1:{port}/", timeout=120000)
            else:
                p.reload(timeout=120000)
            p.wait_for_load_state("networkidle")
            p.wait_for_function(
                "probe04.visible && probe04.frames.length>=90", timeout=180000
            )
            a = p.evaluate("""()=>{const gl=document.querySelector('canvas').getContext('webgl2')
        return {...probe04,renderer:gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL),
        load:performance.getEntriesByType('navigation')[0].loadEventEnd,
        resources:performance.getEntriesByType('resource').map(x=>[new URL(x.name).pathname,x.transferSize,x.decodedBodySize]),metrics:window.cabin?.metrics()}}""")
            a["errors"] = errors[:]
            res = a["resources"]
            a["summary"] = [
                round(a["load"]),
                round(a["gpu"]),
                round(a["visible"]),
                len(res),
                sum(r[1] for r in res),
                sum(r[2] for r in res if r[0].endswith(".js")),
                round(60000 / (a["frames"][89] - a["frames"][29]), 1),
            ]
            print(kind, a["summary"], flush=True)
            record[kind] = a
            (root / "partial.json").write_text(json.dumps(record, indent=2))
            assert not errors and not any(
                "/fish/" in s or "fish-lab" in s for s, *_ in res
            )
            if not cold:
                p.screenshot(path=root / (mode + ".png"))
        p.close()
    b.close()
file.write_text(json.dumps(record, indent=2))
