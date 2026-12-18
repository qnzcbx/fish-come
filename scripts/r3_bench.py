"""新旧生产版依次跑同一段窗景和等待。每阶段两端读取独显频率、利用率和系统负载。"""

from pond_check import browser, page, enter, settle, measure, save, sync_playwright
from pathlib import Path
from rod_bench import clocks
import time, psutil, sys

confirm = "confirm" in sys.argv
repeat = "repeat" in sys.argv or confirm
out = Path("artifacts/05-A-R3/perf")
if repeat:
    out = out / ("confirm" if confirm else "repeat")


def load():
    nvidia = clocks()
    return dict(
        time=time.time(),
        cpu=psutil.cpu_percent(),
        freeMB=round(psutil.virtual_memory().available / 1048576),
        device=nvidia,
    )


def run(b, card, port):
    p = page(b)
    enter(p, "eco", "high", port)
    p.wait_for_function("c.rod?.() && c.pond?.()?.fish", timeout=90000)
    # 走到岸边触发鱼群的按需准备，再回到固定窗景开始对照。
    p.evaluate("c.walk.stage(2.47,-1.95,true)")
    p.wait_for_function("c.pond().fish.ready", timeout=90000)
    renderer = p.evaluate("""()=>{
      const g=a.r.getContext()
      window.rod=c.rod();window.w=c.walk
      window.go=s=>{for(let i=0;i<Math.round(s*20);i++)rod.tick(.05)}
      c.env.preview(10,"clear");c.view(0)
      return g.getParameter(g.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)
    }""")
    assert ("MX330" if card == "mx" else "Iris") in renderer, renderer
    record = {
        "renderer": renderer,
        "sets": {},
        "startup": p.evaluate("""()=>({
     gpu:samples.gpu,visible:samples.visible,hand:samples.hand,
     files:performance.getEntriesByType('resource').filter(e=>/jacket|arm.bin|body-|action-/.test(e.name)).map(e=>[e.name,e.startTime,e.responseEnd,e.encodedBodySize])
    })"""),
    }

    def profile():
        return p.evaluate("""()=>{
         const m=c.watch.inspect(),{cam,scene,T}=a
         const fr=new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse))
         const meshes=[],bones=new Set(),buffers=new Set()
         let bytes=0
         for(const g of [m.arm.root,m.grip.hand.root,m.body?.root,scene.getObjectByName('linen-shoulders')])
          g?.traverse(o=>{
           if(o.isBone)bones.add(o)
           if(!o.isMesh||!['skin','rolled-linen','linen-shoulders','linen-shirt'].includes(o.name))return
           const geo=o.geometry
           for(const attr of [...Object.values(geo.attributes),geo.index])if(attr&&!buffers.has(attr.array)){
             buffers.add(attr.array);bytes+=attr.array.byteLength
           }
           meshes.push([o.name,(geo.index?.count??geo.attributes.position.count)/3,o.skeleton?.bones.length??0,!o.frustumCulled||fr.intersectsObject(o)])
          })
         return {meshes,bones:bones.size,bytes,body:m.body?.stats()??{ms:0,frames:0}}
        }""")

    for key, cmd in [
        ("window", "c.view(0)"),
        ("bank", 'w.stage(2.47,-1.95,true);a.cam.rotation.set(-.235,0,0,"YXZ")'),
        (
            "wait",
            'w.stage(.9,2.4);a.cam.lookAt(.245,1.24,2.31);w.act();go(2.6);w.stage(2.47,-1.95,true);a.cam.rotation.set(-.235,0,0,"YXZ");go(.7);w.act();go(14.8);w.act();go(5)',
        ),
        ("look", 'a.cam.rotation.set(-1.07,1.04,0,"YXZ")'),
    ]:
        p.evaluate(cmd)
        settle(p, 32 if repeat else 8)
        start = load()
        start["character"] = profile()
        samples = p.evaluate(
            measure.replace("c.pond?.()?.stats()", "rod.state()"), 120 if repeat else 36
        )
        end = load()
        end["character"] = profile()
        print(
            card,
            port,
            key,
            len(samples),
            samples[-1][8]["phase"],
            "MX330",
            end["device"].splitlines()[-1],
            flush=True,
        )
        assert key not in ("wait", "look") or samples[-1][8]["phase"] == "Waiting"
        record["sets"][key] = {"frames": samples, "start": start, "end": end}
        record["errors"] = p.errors
        save(out / f"{card}-{port}.json", record)
    p.close()
    assert not p.errors, p.errors


if __name__ == "__main__":
    with sync_playwright() as pw:
        for card in [v for v in sys.argv[1:] if v not in ("repeat", "confirm")] or [
            "mx",
            "xe",
        ]:
            b = browser(pw, card)
            for port in [5295, 5302] if repeat and not confirm else [5302, 5295]:
                run(b, card, port)
            b.close()
