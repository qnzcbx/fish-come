"""按动作时间采样真实主场景，便于逐帧检查。"""
import os,sys,json
os.environ['B_OUT']='artifacts/02-C/replay'
from b_common import p,go,url,save,finish,out
partial='paper' in sys.argv
report=json.loads((out/'frames.json').read_text(encoding='utf8')) if partial else {}
try:
 report['gpu']=go()
 p.wait_for_function('window.cabin?.watch.life')
 p.evaluate("""()=>{
 const W=cabin.watch,L=W.life,{cam,scene,T}=cabin.inspect(),step=W.tick
 W.tick=()=>{}
 Object.assign(window,{W,L,step,cam,scene,T})
 }""")
 def frame(name,dt=0):
    report[name]=p.evaluate("""async dt=>{
     while(dt>1e-6){step(Math.min(.05,dt),false);dt-=.05}
     const f=cabin.metrics().frames
     while(cabin.metrics().completed<=f)await new Promise(requestAnimationFrame)
     const {p,m}=L
     const points={}
     for(const [id,v] of Object.entries({cup:[2.318,.812,.421],pot:[2.518,.84,.277],next:[2.05,.79,.409],prev:[1.81,.79,.409],power:[5.54,.858,4.043],tune:[5.53,.91,4.209],volume:[5.53,.91,3.877]})){
      const a=new T.Vector3(...v).project(cam);points[id]=[Math.round((1+a.x)*720),Math.round((1-a.y)*405),cabin.walk.use.picker.pick(a.x,a.y)?.id]
     }
     return {...L.state(),points,water:p.drink.state.snapshot(),level:p.drink.stats(),mobile:W.state().phase,cam:cam.position.toArray(),angle:2*Math.acos(Math.abs(m.arm.wrist.quaternion.w))*180/Math.PI}
    }""",dt)
    if partial and name.startswith(('start','cup','sip','back','pot')):return
    p.screenshot(path=out/(name+'.png'),timeout=90000)
    print(name,report[name]['mobile'],report[name]['points'] if name in ['start','side'] else '',flush=True)
 def seq(name,intervals):
    for i,dt in enumerate(intervals):frame(name+str(i).zfill(2),dt)
 frame('start')
 p.evaluate("L.begin('cup')")
 seq('cup',[.42,.24,.2,.19,.19,.22,.26])
 p.evaluate('L.sip()')
 seq('sip',[.2,.14,.14,.14,.14,.18,.36,.31,.21,.22,.28])
 p.evaluate('L.cancel()')
 seq('back',[.36,.42,.3,.57])
 p.evaluate("L.begin('pot')")
 seq('pot',[.63,.24,.37,.49,.32,.27,.23,.24,.62,.5,.32,.46,.46,.32,.46,.45])
 p.evaluate("L.begin('next')")
 seq('leaf',[.61,.25]+[.135]*10+[.36,.43,2.57])
 p.evaluate("""()=>{cam.position.set(4.82,1.49,4.05);cam.lookAt(5.55,.96,4.043);cabin.walk.p.set?.(4.82,4);Object.assign(cabin.walk.p,{x:4.82,z:4.05})}""")
 frame('side')
 for id in ['tune','power']:
    p.evaluate("id=>L.begin(id)",id)
    seq(id,[.59,.29,.23,.3,.8])
finally:
 save('frames',report)
 finish()
