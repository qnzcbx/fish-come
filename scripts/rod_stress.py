"""脚本向正式控制器送入固定时间步，渲染性能另测。"""

from rod_probe import *


def stress(p):
    p.evaluate("""()=>{
 const {T}=a
 window.step=(sec,h=.05)=>{for(let i=0;i<Math.round(sec/h);i++){w.tick(h,0,0,false);r.tick(h)}}
 window.check=(value,tag)=>{if(!value)throw Error(tag+JSON.stringify([w.state(),r.state()]))}
 window.rest=r.model.root.matrixWorld.clone()
 window.record={cycles:0,seats:0,drift:0,seatError:0,reset:0,errors:0,hook:1e5,clearance:1e5,connection:0,buoy:0,limits:{},mesh:[],interrupt:[],log:[]}
 window.stats=()=>{
 const m=r.state(),{right:h,left:l}=r.hands
 const pivot=h.arm.wrist.localToWorld(new T.Vector3(77.666,0,-49.02))
 if(m.progress>=.55)record.drift=Math.max(record.drift,pivot.distanceTo(r.pivot))
 for(const g of [h,l]){
 if(!g.arm.root.visible)continue
 const id=(g===h?"right":"left")+m.phase
 const list=record.limits[id]??={flex:0,deviation:0,twist:0,min:180,max:0}
 const q=g.arm.report
 for(const name of ["flex","deviation","twist"])list[name]=Math.max(list[name],Math.abs(q[name]))
 list.min=Math.min(list.min,q.elbow);list.max=Math.max(list.max,q.elbow)
 }
 if(t.release===1){
 const e=t.errors()
 record.errors=Math.max(record.errors,e.max);record.hook=Math.min(record.hook,e.hook)
 record.clearance=Math.min(record.clearance,e.clearance);record.connection=Math.max(record.connection,e.connection)
 record.buoy=Math.max(record.buoy,r.model.rigging.air.children[0].position.distanceTo(t.float))
 check(Number.isFinite(record.errors+m.cpu+e.angle+e.tension),"物理")
 }
 }
 // 先求真实蒙皮顶点到局部握柄轴的距离，再用三角面在截面投影中的最近点补查顶点之间的穿透。
 window.skin=()=>{
 const mesh=r.hands.right.arm.skin,g=mesh.geometry,{skinIndex:b,skinWeight:weights}=g.attributes
 r.model.root.updateMatrixWorld(true);r.hands.right.arm.root.updateMatrixWorld(true)
 const transform=new T.Matrix4().copy(r.model.root.matrixWorld).invert().multiply(mesh.matrixWorld)
 const v=new T.Vector3(),pts=[],digit=[],dist=Array(6).fill(1e4),face=dist.slice(),ids=[],at=[]
 for(let i=0;i<b.count;i++){
 mesh.getVertexPosition(i,v).applyMatrix4(transform)
 if(v.y<.019||v.y>.292||Math.abs(v.x)>.085||Math.abs(v.z)>.085)continue
 let index=0
 for(let j=1;j<4;j++)if(weights.getComponent(i,j)>weights.getComponent(i,index))index=j
 let d=Math.max(0,Math.floor((b.getComponent(i,index)-6)/3))
 if(d>5)continue
 digit[i]=d;pts[i]=v.clone()
 const x=1000*Math.hypot(v.x,v.z)-14
 if(x<dist[d]){dist[d]=x;ids[d]=i;at[d]=v.toArray()}
 }
 const tri=new T.Triangle(),zero=new T.Vector3()
 for(let i=0;i<g.index.count;i+=3){
 let j=g.index.getX(i),k=g.index.getX(i+1),l=g.index.getX(i+2)
 if(!pts[j]||!pts[k]||!pts[l])continue
 tri.set(pts[j],pts[k],pts[l])
 tri.a.y=tri.b.y=tri.c.y=0
 tri.closestPointToPoint(zero,v)
 const x=1000*v.length()-14
 if(Number.isFinite(x))face[digit[j]]=Math.min(face[digit[j]],x)
 }
 record.mesh.push({phase:r.state().phase,dist,face,ids,at})
 }
 window.back=()=>{
 r.model.root.updateMatrixWorld(true)
 const delta=Math.max(...r.model.root.matrixWorld.elements.map((v,i)=>Math.abs(v-rest.elements[i])))
 record.reset=Math.max(record.reset,delta)
 check(delta<1e-6&&r.state().phase==="Idle"&&!r.hands&&!c.watch.state().occupied.right,"归还")
 }
 window.bankSeat=()=>{
 bank(false);cam.lookAt(2.83,0,-1.905)
 check(w.state().target==="bankBench","坐下")
 w.act();step(2)
 check(w.seat==="FishingBench","座位")
 record.seatError=Math.max(record.seatError,Math.abs(cam.position.y-c.site.bench.y-1.205))
 record.seats++
 }
 window.cycle=i=>{
 const h=i===0?1/60:.1
 function sample(s,mesh=false){
 for(let j=0;j<Math.round(s/h);j++){step(h,h);if(!i&&r.hands)stats()}
 if(mesh&&!i)skin()
 }
 rack();check(w.state().target==="rod","拾取");w.act();w.act()
 sample(1.3,true);sample(1.3,true)
 check(r.state().phase==="CarryRod","携带")
 bankSeat()
 w.act();sample(1.5,true);sample(5.5,true)
 check(r.state().phase==="HoldRod","展竿")
 w.act();sample(4,true);stats()
 check(r.state().phase==="Waiting"&&t.float.y<-.61,"入水")
 w.act();sample(3)
 check(t.hook.y>-.61&&r.state().phase==="HoldRod","提起")
 r.cancel();sample(6.5)
 w.act(undefined,true);step(1.4);check(w.seat==="Standing","起身")
 rack();w.act();sample(2.6);back();record.cycles++
 }
 }""")
    for i in range(10):
        p.evaluate("i=>{for(let j=0;j<10;j++)cycle(i*10+j)}", i)
        save(out / "cycles.json", p.evaluate("record"))
        print((i + 1) * 10, flush=True)
    p.evaluate("""()=>{
 for(let j=0;j<10;j++){
 bank(false);cam.lookAt(2.83,0,-1.905);w.act();step(.15+j*.12);w.cancel();step(2)
 check(w.seat==="Standing","落座取消")
 bankSeat();w.act();step(.32);w.cancel();step(.5);check(w.seat==="FishingBench","起身取消")
 w.act();step(1.4);check(w.seat==="Standing","起身")
 }
 for(const s of [.15,.4,1,1.39,1.75,2.2]){
 rack();w.act();step(s);record.interrupt.push(r.state());w.cancel();step(2.6);back()
 }
 rack();w.act();step(2.6)
 for(const s of [.24,1.1,2.2,3.4,4.6,5.2,6.2]){
 bank(true);w.act();step(s);record.interrupt.push(r.state());w.cancel();step(6.6)
 check(r.state().phase==="CarryRod","展竿中断")
 }
 bank(true);w.act();step(6.6)
 for(const s of [.12,.75,1.4,2.15]){
 w.act();step(s);record.interrupt.push(r.state());w.cancel();step(2.45)
 check(r.state().phase==="HoldRod","垂放中断")
 }
 r.cancel();step(6.6)
 const obs=[]
 for(const [x,z] of [[.3,3.79],[5.19,3.36],[.56,-2.03],[1.18,4.88]]){
 w.stage(x,z)
 for(let j=0;j<60;j++){
 cam.rotation.y=j*Math.PI/30;step(.05)
 let dist=1
 for(const p of t.spine){
 for(const o of c.fixed){
 if(!["wall","tree","frame","sideboard","rods"].includes(o.id))continue
 const dx=o.box?Math.max(o.a-p.x,0,p.x-o.c):o.a-p.x,dz=o.box?Math.max(o.b-p.z,0,p.z-o.d):o.b-p.z
 dist=Math.min(dist,Math.hypot(dx,dz)-o.r)
 }}
 obs.push([x,z,j,dist,r.state().shield])
 }
 }
 record.obstacles=obs
 rack();w.act();step(2.6);back()
 }""")
    save(out / "cycles.json", p.evaluate("record"))
    assert not p.errors, p.errors


if __name__ == "__main__":
    with sync_playwright() as pw:
        b = browser(pw, "xe")
        p = page(b)
        start(p)
        stress(p)
        b.close()
