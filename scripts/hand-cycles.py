"""真实 WebGL 页面中加速时钟。每轮在抬腕和收回时分别等到一帧完成。"""
import os
os.environ['B_OUT']=os.getenv('HAND_OUT','artifacts/02-A')
from b_common import p,go,save,finish,url,gpu
report={}
try:
    report['gpu']=go(url+'?q=low')
    p.wait_for_selector('.watch')
    report['cycles']=p.evaluate("""async()=>{
    const w=cabin.watch,{r,cam}=cabin.inspect(),step=w.tick,btn=document.querySelector('.watch')
    const result=[],events=[]
    window.addEventListener('fish:interaction',e=>{if(e.detail.id==='watch')events.push(e.detail.stage)})
    const next=()=>new Promise(resolve=>requestAnimationFrame(resolve))
    const draw=async()=>{
       const frame=cabin.metrics().frames
       while(cabin.metrics().completed<=frame)await next()
    }
    const snap=()=>{
      const {progress,phase,cpu,frames,ikTime,attached}=w.state()
      const {calls,triangles,geometries,textures}=cabin.metrics()
      return {progress,phase,cpu,frames,ikTime,attached,calls,triangles,geometries,textures,programs:r.info.programs.length,lost:r.getContext().isContextLost(),heap:performance.memory?.usedJSHeapSize}
    }
    // 同步步进正式状态机，每轮仍提交真实蒙皮和腕表。
    w.tick=()=>{}
    try{
      for(let i=0;i<100;i++){
        btn.click()
        for(let k=0;k<18;k++)step(.05,false)
        await draw()
        const up=snap()
        btn.click()
        for(let k=0;k<15;k++)step(.05,false)
        await draw()
        const down=snap()
        if(up.phase!=='InspectWatch'||!up.attached||down.phase!=='Idle'||down.lost||w.inspect().arm.root.parent||events.length!==(i+1)*4)throw Error(JSON.stringify({i,up,down}))
        result.push({up,down})
      }
    }finally{w.tick=step}
    return result
    }""")
    rows=report['cycles']
    for key in ['geometries','textures','programs']:
        values=[r['down'][key] for r in rows[4:]]
        print(key,values[0],values[-1],max(values))
        assert values[-1]<=values[0]+1
    print(rows[-1])
    report['passed']=True
finally:
    save('cycles-'+gpu,report)
    finish()
