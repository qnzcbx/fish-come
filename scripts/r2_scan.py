"""左右环扫及俯视。按真实控制器推进姿势，渲染提交前逐三角形检查镜头净空。"""

import sys
from r2_scene import (
    browser,
    gallery,
    page,
    save,
    setup,
    settle,
    shot,
    out,
    sync_playwright,
)
from r2_wind import capture

driver = """()=>{
const {T}=a, V=T.Vector3, eye=new V(), near=new V(),tri=new T.Triangle()
const pool=[]
document.querySelector('#fold').click();document.querySelector('#fold').hidden=true
function distance(mesh){
  const geo=mesh.geometry
  const count=geo.attributes.position.count,indices=geo.index
  for(let i=0;i<count;i++){
    const pt=pool[i]??=new V()
    mesh.getVertexPosition(i,pt).applyMatrix4(mesh.matrixWorld)
  }
  let dist=1
  for(let k=0;k<indices.count;k+=3){
    tri.set(pool[indices.getX(k)],pool[indices.getX(k+1)],pool[indices.getX(k+2)])
    tri.closestPointToPoint(eye,near)
    dist=Math.min(dist,near.distanceToSquared(eye))
  }
  return Math.sqrt(dist)
}
// 按空间焊接纹理接缝。袖口内侧的末圈为有意保留的开口，袖山不应有开口。
window.boundary=mesh=>{
 const g=mesh.geometry,pt=g.attributes.position,v=new V(),ids=[],edges=new Map()
 for(let i=0;i<pt.count;i++)ids.push(v.fromBufferAttribute(pt,i).toArray().map(x=>Math.round(x*1000)).join(','))
 const index=g.index.array
 for(let i=0;i<index.length;i+=3)for(let j=0;j<3;j++){
  let a=ids[index[i+j]],b=ids[index[i+(j+1)%3]]
  const k=a<b?a+'|'+b:b+'|'+a
  edges.set(k,1+(edges.get(k)||0))
 }
 const open=[...edges].filter(([k,n])=>n===1)
 return {open:open.length,upper:open.filter(([k])=>+k.split(',')[0]<-350000).length,nonManifold:[...edges.values()].filter(n=>n>2).length}
}
window.record=([n,count,rate])=>new Promise(resolve=>{
  lab.seek(n,0);lab.select(0)
  if(n===6){for(let j=0;j<850;j++)r.tick(1/60);r.act(w.use.spot);for(let j=0;j<220;j++)r.tick(1/60)}
  const old=c.lens.before,g=a.r.getContext(),submit=g.fenceSync,rows=[]
  let k=0
  const origin=cam.rotation.y
  c.lens.before=()=>{
    for(let j=0;j<60/rate;j++){
      let u=(k+j*rate/60)/count
      const sweep=Math.sin(2*Math.PI*u*(n===5||n===12?2:1))
      const down=n===2?1.53:1.15
      const x=n===9?-.18-.97*Math.sin(Math.PI*u)**2:-down+.36*Math.max(0,Math.cos(4*Math.PI*u))
      cam.rotation.set(x,n===2?origin+.58*sweep:1.22*sweep,0,'YXZ')
      if(n===2)w.tick(1/60,0,-1,false)
      r.tick(1/60)
    }
    return 0
  }
  g.fenceSync=function(...args){
    eye.copy(cam.position)
    const shirt=a.scene.getObjectByName("linen-shoulders"),h=r.hands
    const state=r.state(),stats=[]
    for(const hand of [h.right,h.left])if(hand.arm.root.visible&&hand.arm.root.parent){
      const sleeve=hand.arm.root.getObjectByName("rolled-linen")
      stats.push([distance(sleeve),hand.arm.report.extension,hand.wrist.toArray()])
    }
    rows.push([state.phase,cam.rotation.y,cam.rotation.x,shirt?distance(shirt):null,stats,state.prep,
      this.canvas.toDataURL('image/jpeg',.9)])
    if(++k>=count){
      this.fenceSync=submit;c.lens.before=old
      resolve({rows,near:cam.near,fov:cam.fov,aspect:cam.aspect,
        cloth:boundary(h.right.arm.root.getObjectByName('rolled-linen')),shirt:shirt?boundary(shirt):null})
    }
    return submit.apply(this,args)
  }
})
}"""


def scan(p, label, port, short=False):
    p.set_viewport_size(dict(width=640, height=360))
    setup(p, port)
    p.evaluate(driver)
    cases = [(9, 6), (5, 14), (12, 14), (2, 3), (6, 5), (8, 4)]
    sizes = (
        [(640, 360, 6)]
        if label == "before" or short
        else [(640, 360, 6), (756, 324, 3), (324, 576, 3)]
    )
    for i, (width, height, rate) in enumerate(sizes):
        p.set_viewport_size(dict(width=width, height=height))
        settle(p, 2)
        for n, sec in cases:
            d = out / label / f"scan{i}-{n}"
            d.mkdir(exist_ok=True, parents=True)
            result = p.evaluate("v=>record(v)", [n, rate * sec, rate])
            result["fps"] = rate
            for k, row in enumerate(result["rows"]):
                capture(d, k, row.pop())
            vals = [v[0] for row in result["rows"] for v in row[4]]
            result["min"] = min(vals + [row[3] for row in result["rows"] if row[3]])
            save(d / "frames.json", result)
            print(
                i,
                n,
                result["cloth"],
                result["shirt"],
                round(result["min"], 4),
                result["rows"][-1][0],
                flush=True,
            )
            assert result["min"] > result["near"] * 2.5
            if label != "before":
                assert not result["cloth"]["upper"] and not result["shirt"]["open"]
    assert not p.errors, p.errors


def reuse(p, dest):
    p.evaluate("""()=>{
      window.target=null; c.lens.after=()=>{}; c.lens.before=()=>0
      lab.seek(9,0);lab.select(0);cam.rotation.set(-.235,0,0,"YXZ")
      window.advanceWatch=()=>{for(let i=0;i<80;i++){c.watch.tick(1/60,false);r.tick(1/60)}}
      window.handState=()=>({phase:c.watch.state().phase,camera:r.hands.m.arm.root.parent===cam,
        assist:r.hands.m.arm.root.parent?.name==="rodAssist",held:r.hands.h.held.visible,
        drift:r.hands.right.actual.distanceTo(r.pivot)})
      c.watch.toggle("watch");advanceWatch()
    }""")
    settle(p, 2)
    shot(p, dest, "watch-rod")
    data = p.evaluate("""()=>{
      const raised=handState();c.watch.cancel();advanceWatch()
      const lowered=handState(),shirt=a.scene.getObjectByName('linen-shoulders')
      let count=0,reuse=0
      shirt.geometry.addEventListener('dispose',()=>count++)
      for(let j=0;j<12;j++){
        r.reset();if(a.scene.getObjectByName(shirt.name))throw Error('肩部未移除')
        lab.seek(1,0);if(a.scene.getObjectByName(shirt.name)===shirt)reuse++
      }
      r.dispose()
      return {raised,lowered,reuse,count}
    }""")
    save(dest / "reuse.json", data)
    print(data, flush=True)
    assert data["raised"]["camera"] and data["lowered"]["assist"]
    assert all(
        data[k]["held"] and data[k]["drift"] < 0.0001 for k in ("raised", "lowered")
    )
    assert data["reuse"] == 12 and data["count"] == 1
    assert not p.errors, p.errors


if __name__ == "__main__":
    with sync_playwright() as pw:
        b = browser(pw, "mx")
        p = page(b)
        scan(p, sys.argv[1], int(sys.argv[2]), "short" in sys.argv)
        if "gallery" in sys.argv:
            dest = out / sys.argv[1]
            gallery(p, dest, int(sys.argv[2]), True)
            reuse(p, dest)
        b.close()
