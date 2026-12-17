"""高画质主帧计时和独立的加速循环。计时查询覆盖主渲染和后处理。"""
import os,sys
os.environ.setdefault('B_OUT','artifacts/02-B')
from b_common import p,go,save,finish,url,gpu
cycles='cycles' in sys.argv
report={}
def listeners():
    result={}
    for expr in ['window','document','document.querySelector("canvas")','document.querySelector(".phone")','document.querySelector(".watch")']:
        obj=cdp.send('Runtime.evaluate',dict(expression=expr))['result']['objectId']
        result[expr]=len(cdp.send('DOMDebugger.getEventListeners',dict(objectId=obj))['listeners'])
        cdp.send('Runtime.releaseObject',dict(objectId=obj))
    return result
try:
    report['gpu']=go(url+('?q=low' if cycles else ''))
    p.wait_for_selector('.phone')
    cdp=p.context.new_cdp_session(p)
    p.evaluate("""()=>{
      const W=cabin.watch,step=W.tick,M=W.inspect(),{r,cam,T}=cabin.inspect()
      const gl=r.getContext(),d=M.device,app=d.ui.app
      const next=()=>new Promise(requestAnimationFrame)
      async function draw(){
        const f=cabin.metrics().frames
        while(cabin.metrics().completed<=f)await next()
      }
      function advance(dt){step(dt,false)}
      W.tick=()=>{}
      const snap=()=>{
        const {frames,cpu,ikTime,phase,attached}=W.state(),{calls,triangles,geometries,textures}=cabin.metrics()
        return {phase,attached,calls,triangles,geometries,textures,programs:r.info.programs.length,frames,cpu,ikTime,...d.ui.stats(),lost:gl.isContextLost()}
      }
      const events=[]
      addEventListener('fish:interaction',e=>events.push(e.detail))
      Object.assign(window,{W,step,M,r,cam,T,gl,d,app,next,draw,advance,snap,events})
    }""")
    if cycles:
        report['cycles']=[]
        report['listeners']=[listeners()]
        for count in [5,45,50]:
            rows=p.evaluate("""async n=>{
                const rows=[]
                for(let i=0;i<n;i++){
                    events.length=0
                    W.toggle('phone')
                    for(let k=0;k<16;k++)advance(.06)
                    await draw()
                    const up=snap()
                    W.toggle('phone')
                    for(let k=0;k<13;k++)advance(.06)
                    await draw()
                    const down=snap()
                    if(up.phase!=='InspectPhone'||!up.attached||down.phase!=='Idle'||down.lost||M.arm.root.parent||M.grip.held.parent||events.length!==6)throw Error(JSON.stringify({up,down,events}))
                    rows.push({up,down})
                }
                return rows
            }""",count)
            report['cycles'].extend(rows)
            report['listeners'].append(listeners())
            print(len(report['cycles']),rows[-1],flush=True)
        assert report['listeners'][0]==report['listeners'][-1]
        for k in ['geometries','textures','programs']:
            assert len(set(row['down'][k] for row in report['cycles'][4:]))==1,k
        # 在指定抬升比例反向，另测触点提交前取消及排队切换取消。
        report['interrupts']=p.evaluate("""async()=>{
            const history=[],state=()=>{const {phase,progress}=W.state();history.push({phase,progress});return progress}
            W.toggle('phone');advance(.5);const first=state()
            W.toggle('phone');advance(.08);const down=state()
            W.toggle('phone');advance(.04);const up=state()
            if(!(down<first&&first<1&&up>down&&down>0))throw Error('反向不连续')
            advance(1);state();W.toggle('phone');W.toggle('phone');state()
            if(W.state().phase!=='InspectPhone')throw Error('同帧反向')
            await draw()
            const v=d.screen.localToWorld(new T.Vector3(-15,-24,0)).project(cam)
            for(const type of ['pointerdown','pointerup'])r.domElement.dispatchEvent(new PointerEvent(type,{pointerId:1,isPrimary:true,button:0,clientX:(1+v.x)*innerWidth/2,clientY:(1-v.y)*innerHeight/2}))
            advance(.12);state()
            if(W.state().phase!=='TouchPhone')throw Error('未触屏')
            W.toggle('watch');advance(.04);state();W.cancel();advance(.8);state()
            if(W.active()||app.state.page!=='home'||M.arm.root.parent||M.grip.held.parent)throw Error('取消失败')
            return history
        }""")
        report['switches']=p.evaluate("""async()=>{
            W.toggle('watch');advance(.9)
            for(let i=0;i<40;i++){
              const expect=i%2?'InspectWatch':'InspectPhone'
              W.toggle(i%2?'watch':'phone')
              for(let j=0;j<29;j++){
                advance(.06)
                if(M.arm.root.visible&&M.grip.held.visible)throw Error('动作互斥')
              }
              if(W.state().phase!==expect)throw Error(expect)
              await draw()
            }
            W.cancel(true)
            return 40
        }""")
    else:
        report['metrics']=p.evaluate("cabin.metrics()")
        report['samples']=p.evaluate("""async()=>{
          const ext=gl.getExtension('EXT_disjoint_timer_query_webgl2')
          let active=false,current,queries=[],durations=[],last=0,draws=[]
          const reset=r.info.reset.bind(r.info),fence=gl.fenceSync.bind(gl)
          r.info.reset=()=>{
            reset()
            if(active&&ext&&!current){current=gl.createQuery();gl.beginQuery(ext.TIME_ELAPSED_EXT,current)}
          }
          gl.fenceSync=(...args)=>{
            if(current){gl.endQuery(ext.TIME_ELAPSED_EXT);queries.push(current);current=null}
            if(active){
              draws.push([r.info.render.calls,r.info.render.triangles])
              const now=performance.now()
              if(last)durations.push(now-last)
              last=now
            }
            return fence(...args)
          }
          const result={}
          async function sample(name,fn,frames=18){
            await draw();await draw()
            const before=snap(),start=cabin.metrics().frames,t0=Date.now()
            if(ext)gl.getParameter(ext.GPU_DISJOINT_EXT)
            active=true;last=0
            W.tick=(dt)=>fn(dt,cabin.metrics().frames-start)
            while(cabin.metrics().frames-start<frames)await next()
            active=false;W.tick=()=>{}
            const end=snap(),count=cabin.metrics().frames-start,t1=Date.now()
            const gpu=[]
            for(const q of queries){
              while(!gl.getQueryParameter(q,gl.QUERY_RESULT_AVAILABLE))await next()
              gpu.push(gl.getQueryParameter(q,gl.QUERY_RESULT)/1e6);gl.deleteQuery(q)
            }
            const disjoint=ext&&gl.getParameter(ext.GPU_DISJOINT_EXT)
            result[name]={before,end,draws,count,t0,t1,durations,gpu:disjoint?[]:gpu,disjoint,cpuMs:(end.cpu-before.cpu)/count,paint:(end.paint-before.paint)/count,redraws:end.uploads-before.uploads}
            queries=[];durations=[];draws=[]
          }
          await sample('idle',advance)
          W.toggle();advance(.9);await sample('watch',advance)
          W.cancel(true);W.toggle('phone');advance(.95);await sample('phone',advance)
          const v=d.screen.localToWorld(new T.Vector3(-15,-24,0)).project(cam)
          for(const type of ['pointerdown','pointerup'])r.domElement.dispatchEvent(new PointerEvent(type,{pointerId:1,isPrimary:true,button:0,clientX:(1+v.x)*innerWidth/2,clientY:(1-v.y)*innerHeight/2}))
          advance(.28)
          if(!M.arm.root.visible||app.state.page!=='inbox')throw Error('双手未接触')
          await sample('both',()=>advance(0))
          advance(.3)
          await sample('scroll',(dt,i)=>{app.scroll(i%12<6?24:-24);advance(dt)})
          await sample('switch',(_,i)=>{if(i%18===0)W.toggle(i%36?'phone':'watch');advance(.1)},72)
          W.cancel(true);await sample('rest',advance,8)
          W.tick=step
          return result
        }""")
        for k,v in report['samples'].items():
            print(k,v['end']['calls'],v['end']['triangles'],v['redraws'],v['cpuMs'],len(v['gpu']),flush=True)
    report['passed']=True
finally:
    save(('cycles-' if cycles else 'timing-')+gpu,report)
    finish()

