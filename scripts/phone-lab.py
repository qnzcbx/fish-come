"""在手部实验室拍摄实物，并抽取蒙皮后顶点，估算到倒角机身的距离。"""
import os
os.environ['B_OUT']='artifacts/02-B/lab'
from b_common import p,save,finish,url,out
report={}
try:
    p.set_viewport_size(dict(width=1440,height=900))
    p.goto(url+'hands-lab.html',wait_until='networkidle')
    p.wait_for_function('window.lab')
    def shot(name):
        p.wait_for_timeout(380)
        p.screenshot(path=out/(name+'.png'))
    for i,name in enumerate(['front','back','side','grip','thumb','assist','uv','raise','switch','reverse'],10):
        p.evaluate('i=>lab.frame(i)',i)
        if i==16:
            q=p.evaluate("""()=>{const {cam,mobile,renderer}=lab,r=renderer.domElement.getBoundingClientRect()
            const v=mobile.screen.localToWorld(cam.position.clone().set(-14,15,0)).project(cam)
            return [r.left+(v.x+1)*r.width/2,r.top+(1-v.y)*r.height/2]}""")
            p.mouse.click(*q)
        shot(name)
    p.select_option('#light',index=3)
    p.evaluate('lab.frame(13)')
    shot('night')
    report['contacts']=p.evaluate("""()=>{
    const {grip:g,mobile:m,scene,arms}=lab,a=arms[0],v=scene.position.clone()
    const measure=(arm)=>{
      const skin=arm.skin,att=skin.geometry.attributes,local=m.root.matrixWorld.clone().invert().multiply(skin.matrixWorld)
      const digits=Array.from({length:8},()=>({min:1e3,below:0}))
      for(let i=0;i<att.position.count;i++){
        skin.getVertexPosition(i,v).applyMatrix4(local)
        const b=att.skinIndex.getX(i),r=digits[b<9||b>23?0:Math.floor((b-9)/3)+1]
        const x=Math.abs(v.x)-25.9,y=Math.abs(v.y)-64.8,z=Math.abs(v.z)-3.32
        const u=Math.hypot(Math.max(x,0),Math.max(y,0))+Math.min(0,Math.max(x,y))-9
        let d=Math.min(0,Math.max(u,z))+Math.hypot(Math.max(u,0),Math.max(z,0))-1
        // 镜组及侧键取包围体。机身坐标按正面观察，后摄在右上方。
        d=Math.min(d,Math.max(Math.abs(v.x-16)-14.5,Math.abs(v.y-46)-23.5,-v.z-6.4,v.z+4))
        for(const py of [36,56])d=Math.min(d,Math.max(Math.hypot(v.x-19,v.y-py)-9,-v.z-8.15,v.z+6))
        for(const [px,py,len] of [[-35.9,31,11],[-35.9,16,11],[35.9,17,17]])d=Math.min(d,Math.max(Math.abs(v.x-px)-.75,Math.abs(v.y-py)-len/2,Math.abs(v.z)-1.25))
        if(b===11&&Math.abs(v.x)<33.5&&v.z>0&&v.z-4.52<digits[6].min){digits[6]={min:v.z-4.52,p:v.toArray()}}
        if(b<9&&v.x>25&&v.y<-62&&d<digits[7].min)digits[7]={min:d,p:v.toArray()}
        if(d<r.min){r.min=d;r.p=v.toArray()}
        if(d< -1)r.below++
      }
      return digits
    }
    const result=[]
    for(const [x,y,thumb] of [[254,481,true],[247,451,true],[278,531,true],[93,481,false],[40,80,false],[258,136,false],[170,678,false],[307,624,false],[313,214,false],[322,465,false],[224,360,false],[265,229,false],[287,280,false]]){
      for(const t of [0,.1,.2,.3,.4,.5]){
        g.pose(1,{x,y,thumb},t);scene.updateMatrixWorld(true)
        const right=measure(g.hand),digits=thumb||!t?right:measure(a),point=digits[thumb?6:2].p
        const error=t===.5?Math.hypot((x/340-.5)*67-point[0],(.5-y/720)*142-point[1]):null
        const bend=b=>2*Math.acos(Math.abs(b.wrist.quaternion.w))*180/Math.PI
        result.push({x,y,thumb,t,digits,corner:right[7].min,palm:right[0].min,error,right:bend(g.hand),left:t&&!thumb?bend(a):null})
      }
    }
    if(a.skin.geometry!==g.hand.skin.geometry||a.skin.material!==g.hand.skin.material||a.skeleton===g.hand.skeleton||m.root.matrixWorld.determinant()<0)throw Error('镜像错误')
    return result
    }""")
    for r in report['contacts']:
        if r['t']==.5:print(r['x'],r['y'],r['t'],[round(d['min'],2) for d in r['digits']],r['error'])
    gap=min(min(r['palm'],min(d['min'] for d in r['digits'])) for r in report['contacts'])
    print('min',gap)
    assert gap>-.5
    report['passed']=True
finally:
    save('lab',report)
    finish()

