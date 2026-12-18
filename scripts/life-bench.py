"""高画质主帧计时和独立的加速循环。计时查询覆盖主渲染和后处理。"""
import os,sys
os.environ.setdefault('B_OUT','artifacts/02-C-R2')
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
    if not cycles:p.keyboard.press('v')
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
        const {frames,cpu,phase}=W.life.state(),{ikTime,attached,occupied}=W.state(),{calls,triangles,geometries,textures}=cabin.metrics()
        return {phase,attached,occupied,calls,triangles,geometries,textures,programs:r.info.programs.length,frames,cpu,ikTime,...d.ui.stats(),lost:gl.isContextLost()}
      }
      const events=[]
      addEventListener('fish:interaction',e=>events.push(e.detail))
      Object.assign(window,{W,step,M,r,cam,T,gl,d,app,next,draw,advance,snap,events})
    }""")
    p.evaluate("""()=>{
      const L=W.life,{p,m}=L,{state:water}=p.drink
      function until(test){
       for(let i=0;i<=270;i++){if(test())return;advance(.075)}
       throw Error(JSON.stringify(L.state()))
      }
      function wait(phase){until(()=>L.state().phase===phase)}
      Object.assign(window,{L,P:p,m,water,until,wait})
    }""")
    if cycles:
        report['cycles']=[]
        report['listeners']=[listeners()]
        for count in [5,45,50]:
            rows=p.evaluate("""async n=>{
              const rows=[]
              function check(ok,key){if(!ok)throw Error(key+JSON.stringify(L.state()))}
              for(let i=0;i<n;i++){
                events.length=0
                water.reset()
                const start=water.snapshot(),a=L.state().transfers
                L.begin('cup');wait('Hold')
                check(P.cup.parent===m.mount && !P.root.children.includes(P.cup),'杯子重复')
                if(i%5===0)await draw()
                L.sip();wait('Hold')
                check(Math.abs(start.cup-water.cup-52)<1e-6,'饮用')
                L.cancel();wait('Idle')
                L.begin('pot');wait('Pour')
                check(P.pot.parent===m.mount && P.drink.stream.visible,'壶或水流')
                if(i%5===0)await draw()
                wait('Idle')
                check(Math.abs(start.pot+start.cup-52-water.cup-water.pot)<1e-6&&water.cup===water.capacity,'守恒')
                const info=L.state()
                check(info.transfers===a+4&&info.error<1e-7&&!M.grip.held.parent&&P.cup.parent===P.root&&P.pot.parent===P.root,'归位')
                check(events.filter(e=>e.stage==='grab').length===2&&events.filter(e=>e.stage==='release').length===2,'事件')
                if(i%5===0)await draw()
                rows.push({info,down:snap(),water:water.snapshot()})
              }
              return rows
            }""",count)
            report['cycles'].extend(rows)
            report['listeners'].append(listeners())
            print(len(report['cycles']),rows[-1],flush=True)
        assert all(not any(row['down']['occupied'].values()) for row in report['cycles'])
        assert report['listeners'][0]==report['listeners'][-1]
        for k in ['geometries','textures','programs']:
            assert len(set(row['down'][k] for row in report['cycles'][6:]))==1,k
        report['limits']=p.evaluate("""async()=>{
          function check(ok,key){if(!ok)throw Error(key+JSON.stringify(L.state()))}
          L.begin('pot');check(!L.active(),'满杯')
          water.sip(300)
          while(water.pot){water.pour(240);water.sip(240)}
          L.begin('pot');check(!L.active(),'空壶')
          L.begin('cup');wait('Hold');L.sip();check(L.state().phase==='Hold','空杯')
          W.cancel(true);water.reset()
          L.begin('pot');wait('Pour');W.cancel()
          const stop=water.snapshot()
          check(!P.drink.stream.visible,'未停水')
          wait('Idle');check(stop.cup===water.cup,'取消仍出水')
          const pages=[]
          for(let i=0;i<5;i++){
           for(const id of ['prev','next','next','next','prev','prev']){
             L.begin(id);wait('Idle');pages.push(P.paper.spread)
           }
          }
          check(pages.join('')==='012210'.repeat(5),'页序')
          L.begin('next');wait('Turn');advance(.38);W.cancel();wait('Idle')
          check(P.paper.spread===1&&!P.paper.moving.visible,'中断')
          const radio=P.radio
          Object.assign(cabin.walk.p,{x:4.84,z:4})
          cam.position.set(4.84,1.65,4)
          const knobs=[]
          for(let i=0;i<28;i++){
           for(const id of ['power','volume','tune']){
             L.begin(id);wait('Idle')
             const {on,volume:v,channel:c}=radio.data
             check(on===!(i%2)&&v>=0&&v<=6&&c>=0&&c<=2,'电台')
             check(Math.abs(radio.needle.position.x-(c-1)*.081)<1e-6&&Math.abs(radio.volume.rotation.z-1.98+.66*v)<1e-6&&Math.abs(radio.tune.rotation.z-1.2+1.2*c)<1e-6,'旋钮')
           }
           knobs.push({...radio.data})
          }
          cabin.view(0)
          for(let i=0;i<20;i++){
            L.begin('cup');wait('Hold');L.sip();advance(.6);W.toggle(i%2?'phone':'watch')
            until(()=>W.state().phase===(i%2?'InspectPhone':'InspectWatch'))
            check(P.cup.parent===P.root&&!L.active(),'切换')
            W.cancel(true)
          }
          const idle=P.drink.stats(),page=P.paper.stats()
          for(let i=0;i<120;i++)advance(.05)
          check(P.paper.stats().updates===page.updates&&P.drink.stats().updates===idle.updates,'空闲刷新')
          return {stop,pages,knobs,swaps:20,idle,page,final:snap()}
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
            let totalMs=0
            W.tick=(dt)=>{
              const i=cabin.metrics().frames-start,t=performance.now()
              fn(dt,i)
              totalMs+=performance.now()-t
            }
            while(cabin.metrics().frames-start<frames)await next()
            active=false;W.tick=()=>{}
            const end=snap(),count=cabin.metrics().frames-start,t1=Date.now()
            const gpu=[]
            for(const q of queries){
              while(!gl.getQueryParameter(q,gl.QUERY_RESULT_AVAILABLE))await next()
              gpu.push(gl.getQueryParameter(q,gl.QUERY_RESULT)/1e6);gl.deleteQuery(q)
            }
            const disjoint=ext&&gl.getParameter(ext.GPU_DISJOINT_EXT)
            result[name]={before,end,draws,count,t0,t1,durations,gpu:disjoint?[]:gpu,disjoint,totalMs:totalMs/count,cpuMs:(end.cpu-before.cpu)/count,ikMs:(end.ikTime-before.ikTime)/count}
            queries=[];durations=[];draws=[]
          }
          await sample('idle',advance)
          W.toggle('phone');advance(.95)
          const v=d.screen.localToWorld(new T.Vector3(-15,-24,0)).project(cam)
          for(const type of ['pointerdown','pointerup'])r.domElement.dispatchEvent(new PointerEvent(type,{pointerId:1,isPrimary:true,button:0,clientX:(1+v.x)*innerWidth/2,clientY:(1-v.y)*innerHeight/2}))
          advance(.28)
          if(!M.arm.root.visible)throw Error('双手未接触')
          await sample('both',()=>advance(0))
          W.cancel(true)
          L.begin('cup');wait('Hold');await sample('hold',advance)
          L.sip();await sample('sip',()=>advance(.08),26)
          W.cancel(true)
          water.sip(105);L.begin('pot');wait('Pour')
          await sample('pour',()=>advance(.065),28)
          W.cancel(true)
          L.begin('next');wait('Turn');await sample('turn',()=>advance(.053),24)
          W.cancel(true)
          await sample('rest',advance)
          W.tick=step
          return result
        }""")
        for k,v in report['samples'].items():
            print(k,v['end']['calls'],v['end']['triangles'],v['ikMs'],v['cpuMs'],len(v['gpu']),flush=True)
    report['passed']=True
finally:
    save(('cycles-' if cycles else 'timing-')+gpu,report)
    finish()

