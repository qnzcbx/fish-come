"""相同时段使用相同的采样率，抽节时另按每一节的进度同步。"""

from rod_revision import *


def run(p, port, dest):
    size = p.viewport_size
    p.set_viewport_size({"width": 768, "height": 432})
    setup(p, port)
    p.evaluate("document.getElementById('fold').click()")
    for n, sec in [
        (0, 2.5),
        (1, 2),
        (2, 4),
        (4, 4),
        (5, 0),
        (8, 4),
        (9, 2),
        (11, 3),
        (12, 0),
        (13, 2.5),
    ]:
        if len(sys.argv) > 3 and str(n) not in sys.argv[3:]:
            continue
        data = p.evaluate(
            """([n,sec])=>new Promise(resolve=>{
        lab.select(0);lab.seek(n,0)
        const count=Math.round((sec||Number(document.querySelector('#time').max))*10)+1
        const g=a.r.getContext(),src=g.fenceSync,frames=[]
        g.fenceSync=function(...args){
         const state=r.state()
         frames.push([state.phase,state.seat,state.prep,t.extension,t.release,this.canvas.toDataURL("image/jpeg",.87)])
         if(frames.length>=count){this.fenceSync=src;resolve(frames)}
         else lab.step(.1)
         return src.apply(this,args)
        }
        })""",
            [n, sec],
        )
        target = dest / str(n)
        target.mkdir(parents=True, exist_ok=True)
        for j, row in enumerate(data):
            (target / f"{j}.jpg").write_bytes(b64decode(row.pop().split(",")[1]))
        save(target / "frames.json", data)
        print(n, len(data), data[-1], flush=True)
    assert not p.errors, p.errors
    if len(sys.argv) == 3 or "hands" in sys.argv:
        p.set_viewport_size(size)
        photos(p, dest, port, ready=True)


if __name__ == "__main__":
    with sync_playwright() as pw:
        b = browser(pw, "mx")
        run(page(b), int(sys.argv[2]), folder / sys.argv[1])
        b.close()
