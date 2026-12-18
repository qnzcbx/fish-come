"""独立视觉采集，不与性能测量同时运行。每次在主场景提交后、交换缓冲前读回。"""

import json
from base64 import b64decode
from pathlib import Path
from shutil import copyfile

from cabin_bench import browser, out, page, sync_playwright

folder = out / "visual"
folder.mkdir(exist_ok=True)
copyfile(Path(__file__).with_name("cabin_compare.html"), out / "index.html")
capture = """(()=>{
  window.records=[]
  window.snap='start'
  const proto=WebGL2RenderingContext.prototype,orig=proto.fenceSync
  proto.fenceSync=function(...args){
    const cam=window.cabin?.inspect().cam
    if(cam&&window.snap){
      const state=window.cabin.metrics()
      records.push([snap,performance.now(),state.completed,state.remaining,cam.quaternion.toArray(),this.canvas.toDataURL('image/png')])
      if(snap==='start'||snap==='turn'){
        if(snap==='turn')cam.rotation.y-=Math.PI/5
        if(records.length===7)window.snap=''
      }else window.snap=''
    }
    return orig.apply(this,args)
  }
})()"""


def drain(p, side):
    p.wait_for_function("!window.snap", timeout=90000)
    for i, (name, ms, done, left, pose, image) in enumerate(
        p.evaluate("records.splice(0)")
    ):
        label = name + str(i) if name in ["start", "turn"] else name
        log[side + "-" + label] = [ms, done, left, pose]
        (folder / (side + "-" + label + ".png")).write_bytes(
            b64decode(image.split(",")[1])
        )


log = {}
with sync_playwright() as pw:
    b = browser(pw, "mx")
    for port, side in [(5296, "before"), (5295, "after")]:
        p = page(b)
        p.add_init_script(capture)
        url = f"http://127.0.0.1:{port}/environment-lab.html?no-flash"
        p.goto(url)
        drain(p, side)
        p.wait_for_function("cabin.watch.life && cabin.metrics().full!==false")
        for key, i, n, h in [
            ("window", 0, False, False),
            ("desk", 2, False, False),
            ("room", 1, False, False),
            ("night", 0, True, False),
            ("yard", 7, False, False),
            ("pond", 4, False, False),
            ("storm", 0, False, True),
        ]:
            p.evaluate(
                """([i,n,h])=>{cabin.view(i,n);cabin.env.preview(n?21:10,h?'heavy':'clear')}""",
                [i, n, h],
            )
            p.wait_for_timeout(1500)
            p.evaluate("k=>window.snap=k", key)
            drain(p, side)
            print(side, key, flush=True)
        p.add_init_script("""new MutationObserver(()=>{if(document.querySelector('canvas[data-ready]')&&!window.turned){
          window.turned=true;records.length=0;window.snap='turn'
        }}).observe(document,{subtree:true,attributes:true,attributeFilter:['data-ready']})""")
        p.reload()
        p.wait_for_function("window.turned")
        drain(p, side)
        assert not p.errors, p.errors
        p.close()
    b.close()
(folder / "frames.json").write_text(json.dumps(log), encoding="utf8")
