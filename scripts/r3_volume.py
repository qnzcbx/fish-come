"""在实验室以固定步长复查快速动作中两侧袖山的几何变化，不包含截图和渲染耗时。"""

from pathlib import Path
from pond_check import browser, page, save, sync_playwright

out = Path("artifacts/05-A-R3")
with sync_playwright() as pw:
    b = browser(pw, "xe")
    p = page(b)
    p.goto("http://127.0.0.1:5293/body-lab.html")
    p.wait_for_function("!!window.lab")
    p.evaluate(
        """async()=>{window.a={T:await import(performance.getEntriesByType("resource").find(e=>e.name.includes("/three.js?")).name)}}"""
    )
    p.evaluate(Path("scripts/r3_audit.js").read_text(encoding="utf8"))
    data = p.evaluate("""()=>{
     const r=lab.renderer,render=r.render,all={}
     r.render=()=>{}
     try{
      for(const pose of [8,10]){
       lab.show({pose,view:8,t:0})
       lab.body.viewEye.copy(lab.eye.position)
       const rows=all[pose]=[]
       for(let i=0;i<=840;i++){
        lab.seek(i/60)
        const b=lab.body
        rows.push({sides:audit(b,lab.cam).sides,elbows:b.sides.map(s=>s.e.toArray())})
       }
      }
     }finally{r.render=render}
     return all
    }""")
    save(out / "volume.json", data)
    for pose, rows in data.items():
        for k in [0, 1]:
            seq = [r["sides"][k]["volume"] for r in rows]
            step = max(
                (abs(y / x - 1), i) for i, (x, y) in enumerate(zip(seq, seq[1:]))
            )
            print(pose, k, min(seq), max(seq), step, flush=True)
            assert min(seq) > 0 and step[0] < 0.2
    assert not p.errors, p.errors
    b.close()
