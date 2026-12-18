"""从真实提交帧的栅栏处读取画布，连续帧与性能基准分开运行。"""

from rod_visual import *
from base64 import b64decode

dest = out / "film"
with sync_playwright() as pw:
    b = browser(pw, "xe")
    p = page(b)
    p.set_viewport_size({"width": 864, "height": 486})
    setup(p, 5293)
    for n, seconds in [
        (0, 2.55),
        (2, 4),
        (3, 4),
        (4, 4),
        (5, 6.35),
        (8, 7),
        (11, 5),
        (12, 6.5),
        (13, 2.6),
        (14, 5),
    ]:
        if len(sys.argv) > 1 and str(n) not in sys.argv[1:]:
            continue
        frames = p.evaluate(
            """([n,count])=>new Promise(resolve=>{
   lab.mode.selectedIndex=n===14?2:0
   lab.isolate(n===14);lab.select(n===14?1:0);lab.seek(n,0)
   const g=a.r.getContext(),src=g.fenceSync,frames=[]
   g.fenceSync=function(...args){
    frames.push([r.state(),t.errors(),this.canvas.toDataURL("image/jpeg",.9)])
    if(frames.length>=count){
     this.fenceSync=src;resolve(frames)
    }else lab.step(1/12)
    return src.apply(this,args)
   }
  })""",
            [n, round(seconds * 12) + 1],
        )
        folder = dest / str(n)
        folder.mkdir(parents=True, exist_ok=True)
        for j, row in enumerate(frames):
            (folder / f"{j}.jpg").write_bytes(b64decode(row.pop().split(",")[1]))
        save(folder / "frames.json", frames)
        print(n, len(frames), frames[-1][0]["phase"], p.errors[:1], flush=True)
    assert not p.errors, p.errors
    b.close()
