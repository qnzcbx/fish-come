"""在实验室按 60 Hz 取样骨骼和真实袖口，并检查视角、版本与步进。"""
import os,math,sys
os.environ['B_OUT']='artifacts/02-C-R2/lab'
from b_common import p,url,out,save,finish
report={}
try:
 p.goto(url+'hands-lab.html',wait_until="networkidle")
 p.wait_for_function("window.lab")
 p.evaluate("lab.frame(21)")
 report=p.evaluate("""()=>{
 const {life:{m,p},scene,cam}=lab
 const {arm,body}=m,cloth=arm.root.getObjectByName("rolled-linen")
 const v=m.wrist.clone(),q=cam.quaternion.clone(),camera=cam.clone()
 camera.fov=51;camera.aspect=16/9;camera.updateProjectionMatrix()
 const results={}
 const skin=arm.skin,band=[]
 for(let j=0;j<skin.geometry.attributes.position.count;j++){
   const x=skin.geometry.attributes.position.getX(j)
   if(x>=-109&&x<=-90)band.push(j)
 }
 const local=skin.matrixWorld.clone(),pts=Array.from({length:64},()=>v.clone()),n=v.clone(),b=v.clone(),z=v.clone(),u=v.clone()
 function dimensions(r){
   // 袖口距皮肤取前臂坐标中的保守径向差，肘截面用局部多边形面积与最小宽度。
   local.copy(arm.fore.matrixWorld).invert().multiply(cloth.matrixWorld)
   let inner=Infinity,outer=0
   for(let j=36*65;j<39*65;j++){
     cloth.getVertexPosition(j,v).applyMatrix4(local)
     inner=Math.min(inner,Math.hypot(v.y,v.z))
   }
   for(const j of band){
     skin.getVertexPosition(j,v).applyMatrix4(local)
     outer=Math.max(outer,Math.hypot(v.y,v.z))
   }
   r.clearance=inner-outer
   n.setScalar(0)
   for(let j=0;j<64;j++)cloth.getVertexPosition(9*65+j,pts[j]).applyMatrix4(local)
   for(let j=0;j<64;j++)n.add(v.crossVectors(pts[j],pts[(j+1)%64]))
   r.area=n.length()*.5;n.normalize()
   u.subVectors(pts[0],pts[32]).projectOnPlane(n).normalize();b.crossVectors(u,n)
   r.width=Infinity
   for(let i=0;i<45;i++){
     z.copy(u).multiplyScalar(Math.cos(i*Math.PI/45)).addScaledVector(b,Math.sin(i*Math.PI/45))
     let lo=Infinity,hi=-Infinity
     for(const p of pts){const x=p.dot(z);lo=Math.min(lo,x);hi=Math.max(hi,x)}
     r.width=Math.min(r.width,hi-lo)
   }
 }
 for(const prior of [false,true]){
 lab.life.frame(0,1,false,+prior)
 m.transfer("cup",false)
 const deg=180/Math.PI
 for(const [name,x,y,z,pitch,yaw] of [['seat',1.9,1.163,1.418,-.24,0],['right',1.9,1.163,1.418,-.34,-.44],['standing',2.46,1.65,1.28,-.69,.1]]){
 for(const id of ['cup','pot','next','prev']){
 const page=id==='next'||id==='prev',standing=name==='standing'
 if(prior&&name!=="seat")continue
 const eye=v.clone().set(page&&standing?1.94:x,y,z)
 q.setFromEuler(cam.rotation.clone().set(pitch,yaw,0,'YXZ'))
 if(!m.begin(id,eye,q,!standing,prior))throw Error(id+name)
 const rows=[]
 const last={},initial=body.shoulder.clone(),from=+(id==="prev")
 p.paper.rest(from)
 const frame=(t,sip=0,done=false)=>{
 m.pose(id,t,sip,from,0,done,done)
 scene.updateMatrixWorld(true)
 camera.position.copy(body.eye);camera.quaternion.copy(body.rotation);camera.updateMatrixWorld()
 const {elbow,twist,flex,deviation,limited,error}=m.metrics()
 const r={t,sip,done,elbow,flex,deviation,twist,error:error*1000,limited:+limited}
 if(!rows.length)initial.copy(body.shoulder)
 r.shoulder=1000*initial.distanceTo(body.shoulder)
 r.eye=1000*eye.distanceTo(body.eye)
 for(const [key,o] of Object.entries({S:arm.upper,E:arm.fore,W:arm.wrist,C:camera,tip:arm.bones[14]})){
 o.getWorldPosition(v)
 r[key]=v.toArray()
 if(key==='E')r.elbowY=v.y*1000
 r['step'+key]=last[key]?1000*v.distanceTo(last[key]):0
 last[key]=v.clone()
 o.getWorldQuaternion(q)
 r['rot'+key]=last[key+'Q']?q.angleTo(last[key+'Q'])*deg:0
 last[key+'Q']=q.clone()
 }
 r.lateral=1000*(r.E[0]-r.S[0])
 r.abduction=Math.asin(r.lateral/298)*deg
 r.forearm=Math.asin((r.W[1]-r.E[1])/.25)*deg
 dimensions(r)
 r.open=0
 for(let j=0;j<64;j+=2){
 cloth.getVertexPosition(j,v).applyMatrix4(cloth.matrixWorld).project(camera)
 if(Math.max(Math.abs(v.x),Math.abs(v.y),Math.abs(v.z))<=1)r.open++
 }
 if(t>=1&&!page)r.object=m.point.distanceTo(p[id].getWorldPosition(v))*1000
 rows.push(r)
 }
 const seq=(sec,f)=>{let n=Math.ceil(sec*60);for(let j=1;j<=n;j++)f(j/n)}
 frame(0);seq(id==="pot"?1.18:id==="cup"?.97:.86,k=>frame(k))
 if(!page){
 m.transfer(id,true)
 seq(.84,k=>frame(1+k))
 if(id==='cup'){
 seq(.9,k=>frame(2,k));seq(.83,k=>frame(2,1-k))
 }else{
 seq(.86,k=>frame(2+k));seq(.78,k=>frame(3-k))
 }
 seq(.78,k=>frame(2-k));m.transfer(id,false)
 }else{
 seq(1.35,k=>frame(1+k))
 p.paper.rest(1-from)
 }
 seq(id==="pot"?1.08:id==="cup"?.89:.77,k=>frame(1-k,0,page))
 results[(prior?'r1-':'')+name+'-'+id]=rows
 }
 }
 }
 return results
 }""")
 save('joints',report)
 stats={}
 for key,rows in report.items():
    stats[key]={}
    for field in ['shoulder','eye','clearance','area','width','abduction','forearm','elbowY','lateral','elbow','flex','deviation','twist','error','object','stepS','stepE','stepW','stepC','steptip','rotE','rotW','rotC','open','limited']:
        a=[r.get(field,0)for r in rows]
        assert all(math.isfinite(v)for v in a)
        stats[key][field]=[round(min(a),4),round(max(a),4)]
    stats[key]['visible']=sum(bool(r['open']) for r in rows)
    stats[key]['limitedFrames']=sum(r['limited'] for r in rows)
    print(key,stats[key]['visible'],stats[key]['limitedFrames'],*(stats[key][f][-1]for f in ['stepE','rotW','error','object']),flush=True)
 save('stats',stats)
 for name,data in stats.items():
    if name.startswith('r1'):continue
    assert data['visible']==data['limitedFrames']==0,name
    assert data['error'][1]<.001 and data['object'][1]<.001,name
    assert data['clearance'][0]>0 and data['width'][0]>110,name
    assert data['rotW'][1]<6 and data['stepE'][1]<32,name
 if 'fast' in sys.argv:sys.exit(0)
 def choose(sel,i):p.select_option('#'+sel,index=i)
 def setFrame(i,u):
    p.evaluate("""([i,u])=>{lab.frame(i);let t=document.querySelector('#time');t.value=1000*u;t.dispatchEvent(new Event('input'))}""",[i,u])
 def shot(name):
    p.evaluate('()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r())))')
    p.screenshot(path=out/(name+'.png'),timeout=120000)
 for i in [20,21,22,23,24,25,26,28]:
    choose('camera',0)
    setFrame(i,{20:1,21:.27,22:.42,23:1,24:.53,25:.414,26:0,28:.414}[i])
    shot('view'+str(i))
 for angle in [1,2,3]:
    choose('camera',angle)
    for i in [21,24,25,28]:
        setFrame(i,.27 if i==21 else .47)
        shot(str(angle)+'-'+str(i))
 for ver in [1,0,3]:
    choose('version',ver);choose('camera',0)
    for i,u in [(20,1),(21,.51),(22,.55),(23,1),(24,.56),(26,.08),(28,.39)]:
        setFrame(i,u);shot('compare-'+str(ver)+'-'+str(i))
 choose('version',1);shot('old')
 choose('version',0);choose('seat',1);choose('camera',2)
 p.click('#guides');shot('debug')
 start=float(p.input_value('#time'))
 assert start==390
 p.click('#prior')
 assert 5<start-float(p.input_value('#time'))<7
 p.click('#later')
 assert abs(float(p.input_value('#time'))-start)<.001
 choose('speed',1);p.click('#play');p.wait_for_function('Number(document.querySelector("#time").value)>405')
 p.click('#play')
finally:
 finish()

