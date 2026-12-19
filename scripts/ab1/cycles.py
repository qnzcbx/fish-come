"""用正式时钟记录完整动作周期，统计完成帧、阶段和回收后的资源。"""

import sys

sys.path.insert(0, "scripts/r7")
from session import *

out = Path(os.environ.get("R7_OUTPUT", "artifacts/05-A-R7-AB-1")) / "qa"
with sync_playwright() as pw:
    b = browser(pw, "xe")
    for role in ["balanced", "tall"]:
        p = start(b, role, "low", "http://127.0.0.1:5284/", False)
        p.evaluate("F.stage(2.47,-1.95,true)")
        p.wait_for_function("c.pond()?.fish?.ready", timeout=80000)
        p.evaluate("c.view(0)")
        p.wait_for_timeout(1300)
        data = {}
        for key, goal in [
            ("watch", "InspectWatch"),
            ("phone", "InspectPhone"),
            ("next", "Read"),
            ("prev", "Read"),
        ]:
            rows = p.evaluate(
                """([key,goal])=>new Promise((ok,bad)=>{
     const rows=[],start=performance.now();
     let hold=0,idle=0;
     c.lens.restore=()=>{
       const m=c.metrics(),t=performance.now()-start,phase=W.state().phase;
       rows.push([t,m.completed,phase,m.calls,m.geometries,m.textures,m.programs]);
       if(phase===goal){if(!hold)hold=t; if(t-hold>450)W.cancel()}
       if(phase==='Idle'&&hold)idle++;
       if(idle>=4||t>24000){
         c.lens.restore=undefined;
         if(idle>=4)ok(rows);else bad(Error(key+' '+phase+' '+hold));
       }
     }
     if(goal==='Read')L.begin(key);else W.toggle(key)
   })""",
                [key, goal],
            )
            intervals = sorted(y[0] - x[0] for x, y in zip(rows, rows[1:]))
            meta = dict(
                fps=round(
                    (rows[-1][1] - rows[0][1]) * 1000 / (rows[-1][0] - rows[0][0]), 2
                ),
                p95=round(intervals[int(len(intervals) * 0.95)], 1),
                frames=len(intervals),
                phases=list(dict.fromkeys(v[2] for v in rows)),
                end=rows[-1][4:],
            )
            print(role, key, meta, flush=True)
            assert goal in meta["phases"] and (
                goal != "Read" or "Turn" in meta["phases"]
            )
            data[key] = dict(**meta, rows=rows)
            save(out / (role + "-cycles.json"), data)
        p.evaluate(Path("scripts/r7/stage.js").read_text("utf8"))
        counts = p.evaluate("""()=>{const out=[];for(let i=0;i<4;i++){
    for(const id of ["next","prev"]){
     L.begin(id);step(.05,32);r.render(scene,cam);until("Read");W.cancel();until("Idle");
    }
    r.render(scene,cam);out.push([r.info.memory.geometries,r.info.memory.textures,r.info.programs.length,L.p.paper.spread,W.state().phase]);
  }return out}""")
        print(role, counts, p.errors, flush=True)
        assert not p.errors and all(v == counts[-1] for v in counts[1:])
        data["pages"] = counts
        save(out / (role + "-cycles.json"), data)
        p.close()
        time.sleep(4)
    b.close()
