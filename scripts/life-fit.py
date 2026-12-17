"""取真实蒙皮顶点，毫米制测量握持、页角和壶体净空。"""
import os
os.environ['B_OUT']='artifacts/02-C-R1/lab'
from b_common import p,save,finish,url
report={}
try:
 p.goto(url+'hands-lab.html',wait_until='networkidle',timeout=90000)
 p.wait_for_function('window.lab')
 report=p.evaluate("""()=>{
 lab.frame(20)
 const {life:{m,p},scene}=lab,skin=m.arm.skin
 const v=m.wrist.clone(),pt=v.clone(),inv=skin.matrixWorld.clone(),attrs=skin.geometry.attributes,results={}
 const eye=v.clone().set(2.146,1.153,1.115)
 function dist(x,y,z,path,r){
 let min=Infinity
 for(let j=1;j<path.length;j++){
 const [a,b]=path[j-1],dx=path[j][0]-a,dy=path[j][1]-b
 const t=Math.max(0,Math.min(1,((x-a)*dx+(y-b)*dy)/(dx*dx+dy*dy)))
 min=Math.min(min,(x-a-t*dx)**2+(y-b-t*dy)**2)
 }
 return Math.sqrt(min+z*z)-r
 }
 function path(root){
 const a=[]
 root.traverse(o=>{
 const spline=o.geometry?.parameters?.path
 if(spline)a.push(...spline.getSpacedPoints(100).map(v=>[1000*v.x,1000*v.y]))
 })
 return a
 }
 const handle=[[45,58],[58,61],[68,55],[68,41],[58,27],[40,24]]
 const spline=p.pot.children.find(o=>o.geometry?.parameters?.path).geometry.parameters.path
 const curves=[new spline.constructor(handle.map(([x,y])=>v.clone().set(x,y,0))).getSpacedPoints(120).map(v=>[v.x,v.y]),path(p.pot)]
 const test=(id,t,angle=0)=>{
 const isPage=['next','prev'].includes(id),tea=id==='cup'||id==='pot',radio=!tea&&!isPage
 const target=tea?p[id]:radio?p.radio[id]:p.book
 m.pose(id,t,0,+(id==="prev"),angle)
 scene.updateMatrixWorld(true)
 inv.copy(target.matrixWorld).invert()
 if(isPage)pt.copy(p.paper.contact.corner).applyMatrix4(inv)
 const a={t,angle,thumb:1e4,index:1e4,middle:1e4,min:1e4,floor:1e4,wall:1e4,pen:1e4,wrist:2*Math.acos(Math.abs(m.arm.wrist.quaternion.w))*180/Math.PI}
 const pen=p.book.getObjectByName('pen'),pinv=pen.matrixWorld.clone().invert()
 for(let j=0;j<attrs.position.count;j++){
 const b=attrs.skinIndex.getX(j)
 if(b>23||b<5)continue
 skin.getVertexPosition(j,v).applyMatrix4(skin.matrixWorld)
 if(t>=.50)a.floor=Math.min(a.floor,1000*(v.y-(.76)))
 if(isPage){
 const q=v.clone().applyMatrix4(pinv).multiplyScalar(1000)
 a.pen=Math.min(a.pen,Math.hypot(q.x,q.z,Math.max(0,Math.abs(q.y)-75))-7)
 }
 v.applyMatrix4(inv)
 if(isPage)v.sub(pt)
 v.multiplyScalar(1000)
 let {x,y,z}=v,d
 if(id==='cup'){const c=Math.cos(.28),s=Math.sin(.28);[x,z]=[x*c+z*s,z*c-x*s]}
 if(tea){
 d=dist(x,y,z,curves[+(id==='pot')],id==='cup'?4.3:7.4)
 a.wall=Math.min(a.wall,Math.max(Math.hypot(x,z)-(id==='cup'?47:76),y-(id==='cup'?73:124)))
 }else if(isPage)d=Math.hypot(x,y,z)
 else if(id==='power')d=Math.max(Math.abs(x)-28,Math.abs(y)-9,z-15)
 else d=Math.max(Math.hypot(x,y)-30,Math.abs(z)-17)
 if(d<a.min){a.min=d;a.near=[b,x,y,z]}
 const n=b<=11?'thumb':b<=14?'index':b<=17?'middle':null
 if(n&&d<a[n]){
 a[n]=d
 if(isPage)a[n+"Side"]=v.applyQuaternion(p.book.quaternion).dot(p.paper.contact.normal)
 }
 }
 for(const k in a)if(a[k]===1e4)delete a[k]
 return a
 }
 m.transfer('cup',false)
 for(const id of ['cup','pot','power','tune','next','prev']){
 m.begin(id,eye.set(1.9,1.163,1.418),m.body.view,true)
 const values=Array.from({length:51},(_,j)=>.5+j*.01)
 if(['next','prev'].includes(id))values.push(...Array.from({length:50},(_,j)=>1+(j+1)*.01))
 results[id]=values.map(t=>test(id,t))
 if(id==='tune')for(const angle of [-.48,-.33,.33,.48])results[id].push(test(id,1,angle))
 }
 m.begin("pot",eye,m.body.view,true);m.pose("pot",1);m.transfer('pot',true)
 let gap=1e6,base=1e6
 for(let i=0;i<=72;i++){
 m.pose('pot',1+i/36)
 p.pot.updateWorldMatrix(true,true)
 p.pot.traverse(o=>{
 if(!o.isMesh||o.material.transparent)return
 const a=o.geometry.attributes.position
 for(let j=0;j<a.count;j++){
 v.fromBufferAttribute(a,j).applyMatrix4(o.matrixWorld).sub(p.cup.position).multiplyScalar(1000)
 base=Math.min(base,v.y+9)
 gap=Math.min(gap,Math.max(Math.hypot(v.x,v.z)-74,v.y-73))
 }
 })
 }
 results.pour={gap,base}
 m.transfer('pot',false)
 return results
 }""")
 for key,row in report.items():print(key,row[-1] if isinstance(row,list) else row,flush=True)
 for id in ['cup','pot']:
    assert min(r['min']for r in report[id])>=0
    assert max(report[id][-1][q]for q in ['thumb','index','middle'])<1
    assert min(r['floor']for r in report[id])>=0
 for id,release in [('next',.27),('prev',.417)]:
    held=[r for r in report[id] if r['t']>=1 and (r['t']-1)**2*(3-2*(r['t']-1))<=release]
    assert all(r['thumbSide']<0<r['indexSide'] and max(r['index'],r['thumb'])<1.2 for r in held)
 assert report['pour']['gap']>0
finally:
 save('fit',report)
 finish()
