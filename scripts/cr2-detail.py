"""在相同视角核对手指、手腕和肘部，同时量取与附近静止茶具的间距。"""
import os,base64
os.environ['B_OUT']='artifacts/02-C-R2/detail'
from b_common import p,url,out,finish,save
try:
 p.set_viewport_size(dict(width=1246,height=540))
 p.goto(url+'hands-lab.html',wait_until='networkidle',timeout=90000)
 p.wait_for_function('window.lab')
 p.evaluate('lab.frame(21)')
 for prior in [1,0]:
    photos=p.evaluate("""prior=>{
     const {renderer,cam,scene,life}=lab,{p,m}=life
     const v=m.wrist.clone(),b=v.clone()
     const photos={}
     function snap(key,i,u,target,offset,fov=32){
      life.frame(i,u,false,prior)
      scene.updateMatrixWorld(true)
      if(target==='wrist')m.arm.wrist.getWorldPosition(v)
      else if(target==='elbow')m.arm.fore.getWorldPosition(v)
      else if(target==='handle'){
       m.arm.wrist.getWorldPosition(v)
       v.lerp(p.cup.getWorldPosition(b),.5);v.y+=.023
      }else if(target==='pot'){
       p.pot.getObjectByName('handleGrip').getWorldPosition(v)
      }else v.copy(p.paper.contact.corner)
      cam.position.copy(v).add(b.fromArray(offset))
      cam.lookAt(v);cam.fov=fov;cam.updateProjectionMatrix()
      renderer.render(scene,cam)
      photos[key]=renderer.domElement.toDataURL('image/jpeg',.95).split(',')[1]
     }
     snap('hold',1,.519,'handle',[.038,.127,.386],35)
     snap('palm',1,.519,'handle',[-.085,-.13,.21],34)
     snap('wrist',1,.519,'wrist',[.085,.33,-.058],36)
     snap('grasp',3,1,'pot',[.225,.136,-.222])
     snap('pour',4,.53,'wrist',[.018,.184,.424],37)
     snap('elbow',1,.519,'elbow',[.417,.099,.074],39)
     snap('lift',4,.47,'elbow',[.38,.018,.156],43)
     snap('next',6,.135,'page',[-.19,.138,.226])
     snap('prev',8,.354,'page',[-.103,.126,.25])
     return photos
    }""",prior)
    for key,b64 in photos.items():(out/f'r{2-prior}-{key}.jpg').write_bytes(base64.b64decode(b64))
 rows=p.evaluate("""()=>{
 const {life,scene}=lab,{p,m}=life,arm=m.arm
 const v=m.wrist.clone(),inv=arm.skin.matrixWorld.clone()
 const result={}
 for(const [id,i] of [['cup',1],['pot',4],['next',5],['prev',8]]){
  const other=id==='cup'?'pot':'cup'
  let floor=1,gap=1,when=0,mesh=''
  for(let j=0;j<=90;j++){
   life.frame(i,j/90,false)
   scene.updateMatrixWorld(true)
   inv.copy(p[other].matrixWorld).invert()
   for(const o of [arm.skin,arm.root.getObjectByName('rolled-linen')]){
    for(let k=0;k<o.geometry.attributes.position.count;k++){
      o.getVertexPosition(k,v).applyMatrix4(o.matrixWorld)
      if(v.z<.89&&v.x<2.85&&v.x>1.15)floor=Math.min(floor,v.y-.76)
      v.applyMatrix4(inv)
      const r=Math.hypot(v.x,v.z)
      const d=other==='cup'?Math.min(Math.max(r-.047,v.y-.073),Math.max(r-.074,v.y-.013)):Math.max(r-.077,v.y-.123)
      if(d<gap){gap=d;when=j;mesh=o.name}
    }
   }
  }
  result[id]={other,gap:gap*1000,table:floor*1000,when,mesh}
 }
 return result
 }""")
 print(rows,flush=True)
 save('clearance',rows)
 for id,r in rows.items():assert min(r['table'],r['gap'])>0,(id,r)
finally:
 finish()

