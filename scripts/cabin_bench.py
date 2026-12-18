"""独立进程和交替对照。冷缓存使用新上下文，热缓存沿用同一页。"""

import json
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

out = Path("artifacts/04-A-R1")
init = """()=>{
 Date.now=()=>new Date(2026,5,17,10,0,0).getTime()
 let x=731
 Math.random=()=>((x=(Math.imul(x,1664525)+1013904223)>>>0)/4294967296)
 performance.setResourceTimingBufferSize(500)
 const now=()=>performance.now()
 const m=window.samples={frames:[],long:[],heap:[]}
 new PerformanceObserver(r=>r.getEntries().forEach(e=>m.long.push([e.startTime,e.duration]))).observe({type:'longtask',buffered:true})
 const proto=WebGL2RenderingContext.prototype,fn=proto.fenceSync
 proto.fenceSync=function(...a){m.frames.push(now());return fn.apply(this,a)}
 new MutationObserver(()=>{
   if(!m.gpu&&document.querySelector('canvas[data-ready]')){
     m.gpu=now()
     requestAnimationFrame(()=>requestAnimationFrame(()=>m.visible=now()))
   }
   if(!m.hand&&document.querySelector('button.watch:not([hidden])'))m.hand=now()
 }).observe(document,{subtree:true,attributes:true,attributeFilter:['data-ready','hidden']})
 setInterval(()=>m.heap.push([now(),performance.memory?.usedJSHeapSize]),500)
}"""


def browser(pw, card):
    return pw.chromium.launch(
        args=[
            "--enable-gpu",
            "--use-angle=d3d11",
            "--enable-precise-memory-info",
            "--force-high-performance-gpu" if card == "mx" else "--force-low-power-gpu",
        ]
    )


def page(b):
    p = b.new_page(viewport={"width": 1280, "height": 720}, device_scale_factor=1)
    p.add_init_script("(" + init + ")()")
    p.errors = []
    p.on("pageerror", lambda e: print("页面错误", str(e)[:180], flush=True))
    p.on("pageerror", lambda e: p.errors.append(str(e)))
    p.on(
        "console",
        lambda m: p.errors.append(m.text[:300]) if m.type == "error" else None,
    )
    return p


def run(p, port, name, card, quality, warm=False, seconds=0, args=""):
    target = (
        out / name / (card + "-" + quality + (".json" if not warm else "-warm.json"))
    )
    if target.exists():
        raise FileExistsError(target)
    target.parent.mkdir(parents=True, exist_ok=True)
    if warm:
        p.reload(timeout=120000)
    else:
        p.goto(f"http://127.0.0.1:{port}/?q={quality}" + args, timeout=120000)
    p.wait_for_function(
        "samples.visible && samples.hand && samples.frames.length>=12 && performance.now()>samples.gpu+"
        + str(seconds * 1000),
        timeout=120000,
    )
    data = p.evaluate("""()=>{
    const g=document.querySelector('canvas').getContext('webgl2'),n=performance.getEntriesByType('navigation')[0]
    return {...samples,nav:n.toJSON(),renderer:g.getParameter(g.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL),
    resources:performance.getEntriesByType('resource').map(e=>[new URL(e.name).pathname,e.startTime,e.responseEnd,e.transferSize,e.decodedBodySize]),
    marks:performance.getEntriesByType('mark').map(e=>[e.name,e.startTime]),
    trace:window.startup?.report()}
    }""")
    data.update(errors=p.errors, version=p.context.browser.version)
    target.write_text(json.dumps(data, ensure_ascii=False), encoding="utf8")
    print(
        name,
        target.stem,
        *[
            round(n)
            for n in [data["frames"][0], data["gpu"], data["visible"], data["hand"]]
        ],
        len(data["frames"]),
        p.errors[:1],
        flush=True,
    )
    assert ("MX330" if card == "mx" else "Iris") in data["renderer"], data["renderer"]
    assert not p.errors and not any(
        "/fish/" in r[0] or "fish-lab" in r[0] for r in data["resources"]
    )


if __name__ == "__main__":
    with sync_playwright() as pw:
        mode = sys.argv[1]
        for card in ["xe", "mx"]:
            b = browser(pw, card)
            if mode == "pair":
                for i in range(5):
                    for q in ["high", "low"] if i % 2 == 0 else ["low", "high"]:
                        for port in (
                            [5296, 5295]
                            if (i + (q == "low")) % 2 == 0
                            else [5295, 5296]
                        ):
                            p = page(b)
                            for hot in [False, True]:
                                run(p, port, f"pair/{port}/{i}", card, q, hot)
                            p.close()
            else:
                port = int(sys.argv[2])
                for i, q in enumerate(["high", "low", "high"]):
                    p = page(b)
                    run(
                        p,
                        port,
                        mode + "/" + ["process", "cold", "repeat"][i],
                        card,
                        q,
                        seconds=10 if i < 2 else 0,
                    )
                    if i == 1:
                        run(p, port, mode + "/cold", card, q, True)
                    p.close()
            b.close()
