"""按实际杯壁剖面检查液面网格、重力方向、镜头净空和倒茶轨迹。"""
import os
os.environ['B_OUT']='artifacts/02-C-R2/lab'
from b_common import p,save,finish,url
report={}
try:
 p.goto(url+'hands-lab.html',wait_until='networkidle',timeout=90000)
 p.wait_for_function('window.lab')
 report=p.evaluate("""async()=>{
 const {pourRate,pourAngle}=await import('/src/life/brew.ts')
 lab.frame(20)
 const {life:{p,m},scene,cam}=lab,{drink,cup,pot}=p,{liquid,state}=drink
 const realCam=cam.clone(),eye=m.body.origin.clone(),view=m.body.view.clone()
 realCam.near=.012;realCam.fov=49;realCam.aspect=16/9;realCam.updateProjectionMatrix()
 const profile=[[13,15],[14,22],[19,31],[26,37],[39,41],[56,43],[71,43.5]]
 function radius(y){
 for(let i=1;i<profile.length;i++){
 const [h,r]=profile[i],[a,b]=profile[i-1]
 if(y<=h)return b+(y-a)*(r-b)/(h-a)
 }
 return 43.5
 }
 const samples=[],v=eye.clone()
 let planes=0
 for(const ml of [240,199,147,95,43,12,5,1,.1,0]){
 state.reset();state.sip(300);state.pour(ml)
 let clip=Infinity,edge=-Infinity,top=-Infinity,bottom=Infinity,flat=0,angle
 for(let i=0;i<=20;i++){
 const u=i/20
 angle=m.pose('cup',2,u)
 drink.update(.01,angle)
 realCam.position.copy(m.body.eye);realCam.quaternion.copy(m.body.rotation)
 realCam.updateMatrixWorld(true)
 scene.updateMatrixWorld(true)
 cup.traverse(o=>{
 if(!o.isMesh||!o.visible)return
 const a=o.geometry.attributes.position
 for(let j=0;j<a.count;j++){
 v.fromBufferAttribute(a,j).applyMatrix4(o.matrixWorld).applyMatrix4(realCam.matrixWorldInverse)
 clip=Math.min(clip,-v.z-realCam.near)
 }
 })
 if(!liquid.visible)continue
 const a=liquid.geometry.attributes.position
 let l=10,h=-10
 for(let j=0;j<a.count;j++){
 v.fromBufferAttribute(a,j).multiplyScalar(1000)
 top=Math.max(top,v.y);bottom=Math.min(bottom,v.y)
 edge=Math.max(edge,Math.hypot(v.x,v.z)-radius(v.y))
 v.multiplyScalar(.001).applyMatrix4(liquid.matrixWorld)
 l=Math.min(l,v.y);h=Math.max(h,v.y)
 }
 flat=Math.max(flat,1000*(h-l));planes++
 }
 samples.push({ml,clipMm:1000*clip,...(liquid.visible?{edge,top,bottom,flat}:{}),angle,visible:liquid.visible})
 }
 m.transfer('cup',false)
 state.reset()
 m.begin('pot',eye,view,true);m.pose('pot',1);m.transfer('pot',true)
 let error=0,offset=0
 for(let i=0;i<=40;i++){
 m.pose('pot',2+i/40)
 pot.getObjectByName('pourLip').getWorldPosition(v)
 error=Math.max(error,v.distanceTo(m.out))
 drink.flow(v,1,i/40)
 offset=Math.max(offset,Math.hypot(v.x-cup.position.x,v.z-cup.position.z))
 }
 const low=[]
 for(const ml of [630,240,150,80,20,1,.01]){
   state.reset()
   while(state.pot>ml+1e-6){state.sip(300);state.pour(state.pot-ml)}
   let start=null,limit=0,miss=0,flex=0,deviation=0
   for(let i=0;i<=50;i++){
     m.pose('pot',2+i/50)
     const a=m.metrics()
     limit+=+a.limited
     flex=Math.max(flex,Math.abs(a.flex))
     deviation=Math.max(deviation,Math.abs(a.deviation))
     pot.getObjectByName('pourLip').getWorldPosition(v)
     miss=Math.max(miss,a.error,v.distanceTo(m.out))
     if(start===null&&pourRate(i/50,ml)>0)start=i/50
   }
   low.push({ml,angle:pourAngle(ml)*180/Math.PI,start,limit,miss,flex,deviation,rate:pourRate(1,ml)})
 }
 return {samples,planes,error,offset,low}
 }""")
 for r in report['low']:
    print(r)
    assert r['miss']<1e-6 and not r['limit'] and r['rate']==1 and r['start']>.53,r
 for r in report['samples']:
    assert r['clipMm']>0
    assert r['visible']==bool(r['ml'])
    if r['visible']:assert r['edge']<.001 and r['top']<71 and r['bottom']>=13 and r['flat']<.01,r
 assert report['error']<1e-6 and report['offset']<.043
 report['passed']=True
finally:
 save('water',report)
 finish()
