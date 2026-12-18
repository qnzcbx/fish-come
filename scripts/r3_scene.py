"""按相同的转头轨迹记录两版实拍，保留每帧相机和接触数据。"""

from pathlib import Path
import sys
from r2_scene import setup, settle, shot, browser, page, sync_playwright, save
from r2_wind import capture

out = Path("artifacts/05-A-R3")
cases = [
    ("carry", 1, 0, -1.53),
    ("left", 9, 1.04, -1.07),
    ("right", 9, -1.08, -0.89),
    ("extend", 5, 0.83, -1.15),
    ("fold", 12, -0.94, -1.15),
    ("lower", 8, -0.64, -1.02),
    ("stand", 6, -1.19, -1.09),
    ("sit", 4, 0, -1.42),
]
driver = """()=>{
 document.querySelector('#fold').click();document.querySelector('#fold').hidden=true
 window.run=([key,n,y,x,count,hz])=>new Promise(resolve=>{
   lab.seek(n,0);lab.select(0)
   const g=a.r.getContext(),submit=g.fenceSync,rows=[]
   if(n===1){w.stage(-1.85,2.7,false);cam.rotation.set(-.55,0,0,'YXZ');for(let i=0;i<60;i++)r.tick(1/60)}
   if(n===6){for(let j=0;j<860;j++)r.tick(1/60);r.act(w.use.spot);for(let j=0;j<205;j++)r.tick(1/60)}
   let k=0
   c.lens.before=()=>{
     for(let j=0;j<60/hz;j++){
       const u=(k+j*hz/60)/count,s=Math.sin(u*2*Math.PI)
       if(n===4){if(k*60/hz+j===135)w.act(undefined,true);w.tick(1/60,0,0,false)}
       const f= Math.cos(u*2*Math.PI)
       const yaw=n===1?.48*s:n===4?0:n===9?y+.12*s:1.22*Math.sin(4*Math.PI*u)
       const pitch=n===1?x+.29*(1-f):n===9?Math.max(-1.15,x+.23*s):x+.14*(1-f)
       cam.rotation.set(pitch,yaw,0,'YXZ');r.tick(1/60)
     }
     return 0
   }
   g.fenceSync=function(...args){
      const h=r.hands,b=h?.m.body
      const row={phase:r.state().phase,yaw:cam.rotation.y,pitch:cam.rotation.x,eye:cam.position.toArray(),viewEye:b?.viewEye.toArray(),drift:h.right.actual.distanceTo(r.pivot),frame:r.state().frameCost,
      audit:b&&window.audit?.(b,cam),jpg:this.canvas.toDataURL('image/jpeg',.93)}
      rows.push(row)
      if(++k>=count){
        this.fenceSync=submit;c.lens.before=()=>0
        resolve({rows,hz,near:cam.near,fov:cam.fov,aspect:cam.aspect})
      }
      return submit.apply(this,args)
   }
 })
}"""


def record(p, label, port, mode="all"):
    dest = out / label
    dest.mkdir(exist_ok=True, parents=True)
    setup(p, port)
    print("ready", p.evaluate("[!!c.watch.inspect(),c.metrics().frames]"), flush=True)
    p.evaluate(driver)
    if label != "before":
        p.evaluate(Path("scripts/r3_audit.js").read_text(encoding="utf8"))
    sizes = [(896, 440, 6), (768, 432, 3), (798, 342, 3), (342, 608, 3)]
    if label == "before" or mode != "all":
        sizes = sizes[:1]
    for i, (width, height, hz) in enumerate(sizes):
        p.set_viewport_size(dict(width=width, height=height))
        settle(p, 2)
        for key, n, y, x in cases:
            if mode == "fit" and n not in (1, 9, 5):
                continue
            d = dest / f"{key}{i}"
            d.mkdir(exist_ok=True)
            secs = 14 if n in (5, 12) else 5 if n == 4 else 4
            data = p.evaluate(
                "x=>run(x)", [key, n, y, x, hz * secs if mode != "fit" else 12, hz]
            )
            for k, row in enumerate(data["rows"]):
                capture(d, k, row.pop("jpg"))
            save(d / "data.json", data)
            print(
                key,
                i,
                data["rows"][-1]["phase"],
                data["rows"][0].get("audit"),
                flush=True,
            )
    if label in ("after", "final"):
        p.set_viewport_size(dict(width=1180, height=630))
        p.evaluate("""()=>{lab.seek(9,0);lab.select(0);cam.rotation.set(-.235,0,0,"YXZ")
           window.advance=()=>{for(let i=0;i<80;i++){c.watch.tick(1/60,false);r.tick(1/60)}}
           window.snap=()=>({phase:c.watch.state().phase,camera:r.hands.m.arm.root.parent===cam,assist:r.hands.m.arm.root.parent?.name==="rodAssist",held:r.hands.h.held.visible,drift:r.hands.right.actual.distanceTo(r.pivot)})
           c.watch.toggle("watch");advance()}""")
        settle(p, 2)
        shot(p, dest, "watch")
        result = p.evaluate("""()=>{
          const raised=snap();c.watch.cancel();advance()
          const lowered=snap(),body=r.hands.m.body,geo=body.mesh.geometry
          let geometry=0,material=0,texture=0,reused=0
          geo.addEventListener('dispose',()=>geometry++)
          body.mesh.material.addEventListener('dispose',()=>material++)
          body.mesh.material.map.addEventListener('dispose',()=>texture++)
          for(let j=0;j<12;j++){
             r.reset();c.watch.dress(a.scene)
             if(body.root.parent)throw Error('空闲时衣物仍挂在场景中')
             lab.seek(1,0);c.watch.dress(a.scene,r.bodyYaw)
             if(r.hands.m.body===body&&body.root.parent===a.scene)reused++
          }
          const counts={vertices:geo.attributes.position.count,faces:geo.index.count/3,seams:body.seams.length,stats:body.stats()}
          r.dispose();c.watch.dispose()
          return {raised,lowered,counts,reused,geometry,material,texture}
        }""")
        save(dest / "reuse.json", result)
        assert result["raised"]["camera"] and result["lowered"]["assist"]
        assert all(
            result[k]["held"] and result[k]["drift"] < 0.0001
            for k in ("raised", "lowered")
        )
        assert result["reused"] == 12 and all(
            result[k] == 1 for k in ("geometry", "material", "texture")
        )
    assert not p.errors, p.errors


if __name__ == "__main__":
    with sync_playwright() as pw:
        b = browser(pw, "xe")
        record(page(b), sys.argv[1], int(sys.argv[2]), *sys.argv[3:])
        b.close()
