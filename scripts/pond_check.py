"""生产对照与独立画面采集。沿用 04.A-R1 时间、相机基准和首屏探针。"""

from cabin_bench import browser, page, sync_playwright
from pathlib import Path
import json, sys

B = Path("artifacts/04-B")
C = Path("artifacts/04-C")
views = {
    "window": 0,
    "back": 5,
    "bank": [2.02, 1.20, -1.87, 1.85, -0.43, -7.3, 57],
    "shoal": [2.08, 1.17, -2.4, 2, -0.76, -3.86, 58],
    "lilies": [3.77, 1.12, -2.33, 4.9, -0.65, -5.58, 52],
    "low": [1.6, -0.19, -3.53, 3, -0.62, -6, 59],
    "beds": [4.24, 1.19, -4.08, 4.9, -0.84, -5.42, 54],
    "deep": [1.65, 2.2, -4.85, 1.87, -1, -7.9, 58],
    "under": [1.83, -0.83, -3.95, 2.7, -1.15, -6.8, 67],
    "over": [2, 29.5, -18.5, 2, -1, -18.51, 59],
}


def save(f, v):
    f.parent.mkdir(parents=True, exist_ok=True)
    f.write_text(json.dumps(v, ensure_ascii=False, indent=1), encoding="utf8")


def enter(p, stage, q="high", port=None, extra=""):
    port = port or (5296 if stage == "base" else 5295)
    p.goto(
        f"http://127.0.0.1:{port}/?profile&q={q}&pond={stage}&no-flash" + extra,
        timeout=90000,
    )
    p.wait_for_function(
        "samples.visible && window.cabin?.metrics().full", timeout=90000
    )
    p.evaluate("""()=>{window.c=cabin;window.a=c.inspect();window.aqua=c.pond?.();window.jump=v=>{
 if(typeof v==='number')c.view(v);else{c.control.preset(1);a.cam.position.set(...v);a.cam.lookAt(...v.slice(3));a.cam.fov=v[6];a.cam.updateProjectionMatrix();a.exterior.invalidate()}
 }}""")


def settle(p, n=4):
    p.wait_for_function(
        "f=>c.metrics().completed>=f",
        arg=p.evaluate("c.metrics().frames") + n,
        timeout=90000,
    )


def move(p, v, h=10, w="clear"):
    p.evaluate(
        "([v,h,w])=>{jump(v);c.env.preview(h,w)}",
        [views.get(v, v) if isinstance(v, str) else v, h, w],
    )
    settle(p)


def shot(p, folder, name):
    p.screenshot(path=folder / (name + ".jpg"), quality=94, timeout=90000)


def capture(b, stage, keys, port=None):
    folder = B / stage
    folder.mkdir(exist_ok=True)
    p = page(b)
    p.on(
        "console",
        lambda m: print(m.text[:900], flush=True) if m.type == "error" else None,
    )
    enter(p, stage, port=port)
    if stage != "base":
        p.wait_for_function("window.cabin?.pond?.()?.ready", timeout=45000)
        p.evaluate("window.aqua=c.pond()")
    for k in keys:
        move(p, k)
        if k not in ["window", "back"] and p.evaluate("!!window.aqua?.fish"):
            p.wait_for_function("aqua.fish.ready")
        p.wait_for_timeout(550)
        shot(p, folder, k)
        print(stage, k, flush=True)
    save(folder / "shots.json", p.evaluate("[c.metrics(),c.pond?.()?.stats()]"))
    assert not p.errors, p.errors
    p.close()


measure = """async n=>{
 const {r}=a,g=r.getContext(),ext=g.getExtension('EXT_disjoint_timer_query_webgl2')
 const reset=r.info.reset,fence=g.fenceSync,queries=[],frames=[]
 let cpu=0,q,stamp=0
 r.info.reset=function(){reset.call(this);if(ext){q=g.createQuery();g.beginQuery(ext.TIME_ELAPSED_EXT,q)}stamp=performance.now()}
 g.fenceSync=function(...args){
 if(ext&&q){g.endQuery(ext.TIME_ELAPSED_EXT);queries.push(q);q=null}
 const t=performance.now(),m=c.metrics()
 frames.push([t,t-stamp,m.calls,m.triangles,m.geometries,m.textures,m.programs,performance.memory.usedJSHeapSize,c.pond?.()?.stats()])
 return fence.apply(g,args)
 }
 const start=performance.now()
 while(frames.length<n&&performance.now()-start<8500)await new Promise(requestAnimationFrame)
 g.fenceSync=fence;r.info.reset=reset
 for(let i=0;i<6;i++)await new Promise(requestAnimationFrame)
 const valid=ext&&!g.getParameter(ext.GPU_DISJOINT_EXT)
 queries.forEach((q,i)=>{frames[i].push(valid&&g.getQueryParameter(q,g.QUERY_RESULT_AVAILABLE)?g.getQueryParameter(q,g.QUERY_RESULT)/1e6:null);g.deleteQuery(q)})
 return frames
}"""


def bench(b, card, q, stage, name, scenes, n=24, extra=""):
    p = page(b)
    p.on(
        "console",
        lambda m: print(m.text[:300], flush=True) if m.type == "error" else None,
    )
    enter(p, stage, q, extra=extra)
    if stage != "base":
        p.wait_for_function("window.cabin?.pond?.()?.ready", timeout=60000)
    data = p.evaluate(
        """()=>{const g=a.r.getContext();return {card:g.getParameter(g.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL),...samples,marks:performance.getEntriesByType('mark').map(e=>[e.name,e.startTime]),resources:performance.getEntriesByType('resource').map(e=>[new URL(e.name).pathname,e.startTime,e.responseEnd,e.transferSize])}}"""
    )
    assert ("MX330" if card == "mx" else "Iris") in data["card"]
    data["scenes"] = {}
    for k in scenes:
        v, h, w = {
            "dusk": ("bank", 18.5, "clear"),
            "night": ("bank", 22, "clear"),
            "rain": ("lilies", 10, "heavy"),
        }.get(k, (k, 10, "clear"))
        move(p, v, h, w)
        if k not in ["back", "window"] and stage in ["fish", "eco"]:
            p.wait_for_function("c.pond().fish.ready", timeout=45000)
        data["scenes"][k] = p.evaluate(measure, n)
    data["buffers"] = p.evaluate(
        """()=>{const arr=new Set();c.pond?.()?.scene.traverse(o=>{if(!o.geometry)return;for(let a of [...Object.values(o.geometry.attributes),o.geometry.index,o.instanceMatrix,o.instanceColor])if(a)arr.add((a.data??a).array.buffer)});return [...arr].reduce((s,b)=>s+b.byteLength,0)}"""
    )
    data["errors"] = p.errors
    data["all"] = p.evaluate(
        "({marks:performance.getEntriesByType('mark').map(e=>[e.name,e.startTime]),requests:performance.getEntriesByType('resource').map(e=>[new URL(e.name).pathname,e.startTime,e.responseEnd,e.transferSize]),frames:samples.frames,long:samples.long})"
    )
    save(B / name / stage / (card + "-" + q + ".json"), data)
    print(
        stage,
        card,
        q,
        round(data["visible"]),
        [len(f) for f in data["scenes"].values()],
        p.errors[:1],
        flush=True,
    )
    assert not p.errors, p.errors
    p.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        mode = sys.argv[1]
        if mode == "shot":
            b = browser(pw, "mx")
            capture(
                b,
                sys.argv[2],
                sys.argv[3:] or list(views)[:7],
                5296 if sys.argv[2] == "base" else 5293,
            )
            b.close()
        else:
            for card in ["mx", "xe"]:
                b = browser(pw, card)
                for q in ["high", "low"]:
                    for stage in sys.argv[2:]:
                        bench(
                            b,
                            card,
                            q,
                            stage,
                            mode,
                            [
                                "window",
                                "back",
                                "bank",
                                "shoal",
                                "lilies",
                                "dusk",
                                "night",
                                "rain",
                            ],
                            14 if mode == "initial" else 30,
                        )
                b.close()
