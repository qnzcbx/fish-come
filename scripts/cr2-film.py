"""在主场景提交帧的时刻采集真实画面。基线只在原始版本上录制。"""
import os,sys,base64
from pathlib import Path
tag=sys.argv[1]
if tag=='r1' and Path('artifacts/02-C-R2/r1/motion.json').exists():
    raise SystemExit('已存在基线，不能用当前版本重新录制')
os.environ['B_OUT']='artifacts/02-C-R2/'+tag
from b_common import p,go,out,save,finish,url
log={}
try:
 p.set_viewport_size(dict(width=960,height=540))
 if tag in ("r1","r2"):
    p.goto(url+'hands-lab.html',wait_until='networkidle')
    p.wait_for_function('window.lab')
    for i in [21,22,24,25,28]:
        frames=p.evaluate("""i=>{
          const {renderer,scene,cam,life}=lab
          lab.frame(i)
          return Array.from({length:21},(_,j)=>{
            life.frame(i-20,j/20,false)
            renderer.render(scene,cam)
            return renderer.domElement.toDataURL('image/jpeg',.82).split(',')[1]
          })
        }""",i)
        for j,s in enumerate(frames):(out/f'lab{i}-{j:02}.jpg').write_bytes(base64.b64decode(s))
    print('lab',flush=True)
 log['gpu']=go()
 p.wait_for_function('cabin.watch.life')
 p.evaluate("""()=>{
 const W=cabin.watch,L=W.life,{r,cam,T}=cabin.inspect(),step=W.tick,g=r.getContext(),fence=g.fenceSync.bind(g)
 const {arm}=L.m
 W.tick=()=>{}
 let snap
 g.fenceSync=(...a)=>{
 if(snap){snap(r.domElement.toDataURL('image/jpeg',.91).split(',')[1]);snap=null}
 return fence(...a)
 }
 function record(){
 const v=new T.Vector3(),pt=o=>o.getWorldPosition(v).toArray()
 const {upper,fore,wrist}=arm
 return {...L.state(),eye:pt(cam),shoulder:pt(upper),elbow:pt(fore),wrist:pt(wrist),bend:2*Math.acos(Math.min(1,Math.abs(wrist.quaternion.w)))*180/Math.PI,rot:wrist.quaternion.toArray(),detail:L.m.metrics?.(),page:L.p.paper.spread,ml:L.p.drink.state.cup}
 }
 Object.assign(window,{L,W,step,cam,T,record,take:()=>new Promise(done=>snap=done)})
 }""")
 for name,cmd in [('cup',"L.begin('cup')"),('sip','L.sip()'),('back','L.cancel()'),('pot',"L.begin('pot')"),('next',"L.begin('next')"),('prev',"L.begin('prev')")]:
    p.evaluate(cmd)
    rows=[]
    for i in range(175):
        data=p.evaluate("""async i=>{
         if(i)for(let j=0;j<5;j++)step(1/60,false)
         return {meta:record(),pic:await take()}
        }""",i)
        row=data['meta'];rows.append(row)
        (out/f'{name}{i:03}.jpg').write_bytes(base64.b64decode(data['pic']))
        if row['phase'] in ('Idle','Hold'):break
    print(name,len(rows),row['phase'],row['error'],flush=True)
    log[name]=rows;save('motion',log)
    assert i>1 and i<174
finally:
 save('motion',log)
 finish()
