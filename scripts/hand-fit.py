"""用蒙皮后的顶点检查腕部刚性区、袖口和捏合间隙。距离单位为毫米。"""
import os
os.environ['B_OUT']=os.getenv('HAND_OUT','artifacts/02-A')
from b_common import p,url,save,finish
data={}
try:
    p.goto(url+'hands-lab.html',wait_until='networkidle')
    p.wait_for_function('window.lab')
    data=p.evaluate("""()=>{
    const {arm:a,watches}=lab,{root,skin,socket}=a
    const v=root.position.clone(),sample=[]
    const g=skin.geometry.attributes
    let bind=[]
    const thumb=[],index=[]
    for(const id of [8,4,3,6])for(let i=0;i<=16;i++){
      a.pose(id,i/16)
      root.updateMatrixWorld(true)
      const inv=socket.matrixWorld.clone().invert().multiply(skin.matrixWorld)
      let min=1e6,max=0,drift=0,radius=0,cuff=1e6,num=0,edgeGap=1e6;const points=[]
      for(let j=0;j<g.position.count;j++){
        const x=g.position.getX(j)
        if(id===6&&i===16&&g.skinWeight.getX(j)>.68){
          const bone=g.skinIndex.getX(j)
          if(bone===11||bone===14)(bone===11?thumb:index).push(skin.getVertexPosition(j,v).clone())
        }
        if(x< -143||x> -31)continue
        skin.getVertexPosition(j,v).applyMatrix4(inv)
        if(x<=-52)points[j]=v.clone()
        if(x>=-51&&x<=-33){
          const r=Math.hypot(v.y/28,v.z/21)
          min=Math.min(min,r);max=Math.max(max,r)
          if(!bind[j])bind[j]=v.clone()
          drift=Math.max(drift,v.distanceTo(bind[j]));num++
        }
        if(x>=-100&&x<=-87)radius=Math.max(radius,Math.hypot(v.y,v.z))
      }
      const cloth=root.getObjectByName("rolled-linen")
      const indices=[],all=skin.geometry.index.array
      for(let k=0;k<all.length;k+=3){
        const A=points[all[k]],B=points[all[k+1]],C=points[all[k+2]]
        if(A&&B&&C&&Math.min(A.x,B.x,C.x)<-40&&Math.max(A.x,B.x,C.x)>-67)indices.push(all[k],all[k+1],all[k+2])
      }
      for(let j=35*65;j<38*65;j++){
        cloth.getVertexPosition(j,v).applyMatrix4(inv)
        const r=Math.hypot(v.y,v.z)
        cuff=Math.min(cuff,r)
        // 沿内缘顶点径向求同一截面、同一方向的皮肤半径。
        
        const sy=v.y/r,sz=v.z/r
        for(let k=0;k<indices.length;k+=3){
          const A=points[indices[k]],B=points[indices[k+1]],C=points[indices[k+2]]
          if(!A||!B||!C||v.x<Math.min(A.x,B.x,C.x)||v.x>Math.max(A.x,B.x,C.x))continue
          const e=A.y*sz-A.z*sy,f=B.y*sz-B.z*sy,h=C.y*sz-C.z*sy
          const u=(B.x-v.x)*h-(C.x-v.x)*f,b=(C.x-v.x)*e-(A.x-v.x)*h,c=(A.x-v.x)*f-(B.x-v.x)*e
          if(!(u>=0&&b>=0&&c>=0||u<=0&&b<=0&&c<=0)||Math.abs(u+b+c)<1e-10)continue
          const rr=((A.y*u+B.y*b+C.y*c)*sy+(A.z*u+B.z*b+C.z*c)*sz)/(u+b+c)
          if(rr>0)edgeGap=Math.min(edgeGap,r-rr)
        }
      }
      sample.push({id,i,num,min,max,drift,radius,cuff,edgeGap})
    }
    let gap=1e5
    for(const t of thumb)for(const s of index)gap=Math.min(gap,t.distanceTo(s))
    return {sample,gap,thumb:thumb.length,index:index.length}
    }""")
    rows=data['sample']
    print('内缘净空',min(a['edgeGap'] for a in rows));print(len(rows),min(a['num'] for a in rows),min(a['min'] for a in rows),max(a['max'] for a in rows),max(a['drift'] for a in rows),max(a['radius']for a in rows),min(a['cuff'] for a in rows),data['gap'])
    assert all(row['num']>0 and row['drift']<.01 for row in rows)
    assert 0<data['gap']<1
    assert all(0<row['edgeGap']<30 for row in rows)
finally:
    save('fit',data)
    finish()
