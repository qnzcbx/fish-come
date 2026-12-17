"""相同相机运动、分项开关与显卡完成帧。只向本地开发响应注入测量钩子。"""
import os,time,sys,shutil,subprocess
from pathlib import Path
os.environ['B_OUT']='artifacts/01-B-R1'
from b_common import b,p,url,gpu,go,save,finish,settle
base=os.getenv('B_BASE','http://127.0.0.1:5294/')
tag='bench-'+gpu+('-final' if 'final' in sys.argv else '-repeat' if 'repeat' in sys.argv else '')
log={'browser':b.version,'order':[]}
profile=Path('scripts/r1.profile.js').read_text(encoding='utf8').strip().removesuffix(';')
# 每个测量窗口从同一时刻重放，控制器性能另由实际行走记录验证。
motion="""if(window.motion){
  const t0=(t-window.epoch)*.001, k=Math.sin(t0*1.75);
  if(window.motion==='hall'){
    cam.position.set(2.4+.67*k,1.65,2.52);cam.lookAt(1.9,1.12,0)
  }else if(window.motion==='door'){
    cam.position.set(1.13,1.65+site.floor(1.13,5.27+.96*k),5.27+.96*k);cam.lookAt(1,.65,8)
  }else if(window.motion==='trail'){
    cam.position.set(-1.86,1.2,3.45+1.76*k);cam.lookAt(-3.78,.62,6.38)
  }else if(window.motion==='turn'){
    cam.position.set(2.02,1.12,-1.87);cam.lookAt(2.02+6*Math.sin(k),-.59,-1.87-6*Math.cos(k))
  }
}"""
def inject(route):
    r=route.fetch()
    s=r.text()
    if 'finish.ts' in route.request.url:
        assert 'if(p.z> -10.)' in s
        s=s.replace('const uniforms = {','const uniforms = { aoSwitch:{value:1},').replace('uniform sampler2D frame','uniform float aoSwitch; uniform sampler2D frame').replace('if(p.z> -10.)','if(aoSwitch>.5&&p.z> -10.)').replace('uniforms.lens.value.set(','uniforms.aoSwitch.value=window.skipAO?0:1;uniforms.lens.value.set(')
    else:
        assert all(x in s for x in ['control.tick(dt);','r.info.reset();','const fence = gl.fenceSync'])
        s=s.replace('control.tick(dt);','if(window.frozen)return;control.tick(dt);').replace('r.info.reset();',motion+';r.info.reset();window.timer?.start();').replace('const fence = gl.fenceSync','window.timer?.end();const fence = gl.fenceSync')
    route.fulfill(response=r,body=s)
p.route('**/src/core.ts*',inject)
p.route('**/src/rendering/finish.ts*',inject)
p.route_web_socket('**/*',lambda ws:ws.connect_to_server().on_message(lambda data:None))
measure="""async (duration)=>{
 const {r}=measure, gl=r.getContext(),ext=gl.getExtension('EXT_disjoint_timer_query_webgl2');
 const next=()=>new Promise(requestAnimationFrame);
 const qs=[],ms=[],a=cabin.metrics(),start=performance.now(),epoch=Date.now();
 window.epoch=start
 if(ext)window.timer={start(){const q=gl.createQuery();gl.beginQuery(ext.TIME_ELAPSED_EXT,q);qs.push(q)},end(){gl.endQuery(ext.TIME_ELAPSED_EXT)}}
 await new Promise(done=>setTimeout(done,duration))
 window.timer=null
 const b=cabin.metrics(),sec=(performance.now()-start)/1000
 for(let i=0;qs.length&&i<120&&!gl.getQueryParameter(qs.at(-1),gl.QUERY_RESULT_AVAILABLE);i++)await next()
 const disjoint=ext&&gl.getParameter(ext.GPU_DISJOINT_EXT)
 for(const q of qs){
   if(!disjoint&&gl.getQueryParameter(q,gl.QUERY_RESULT_AVAILABLE))ms.push(gl.getQueryParameter(q,gl.QUERY_RESULT)/1e6);
   gl.deleteQuery(q)
 }
 return {epoch,sec,ms,disjoint,fps:(b.completed-a.completed)/sec,frames:b.frames-a.frames,reflections:b.reflections-a.reflections,shadows:b.shadows-a.shadows,cpu:(b.cpu-a.cpu)/(b.ticks-a.ticks),end:b}
}"""
def sample(name,change='',duration=2000,motion=''):
    p.evaluate("()=>{window.motion='"+motion+"';window.epoch=performance.now();"+change+"}")
    settle()
    row=p.evaluate(measure,duration)
    if gpu=='mx' and shutil.which('nvidia-smi'):
        row['endClock']=subprocess.check_output(['nvidia-smi','--query-gpu=timestamp,temperature.gpu,clocks.gr,clocks_throttle_reasons.sw_thermal_slowdown','--format=csv,noheader'],text=True).strip()
    if not row['frames']:
        record.setdefault('stalled',{})[name]=row
        settle()
        row=p.evaluate(measure,duration)
    assert row['frames']>0
    record['samples'][name]=row
    print(key,name,round(row['fps'],1),len(row['ms']),row['reflections'],row['end']['calls'],row['end']['triangles'],flush=True)
    save(tag,log)
def detail(refresh=False,coverage=False):
    return p.evaluate(profile,{'refresh':refresh,'groups':['yard','woods','near'] if coverage else []})
def cool():
    p.evaluate('window.frozen=true')
    temps=[]
    for i in range(36):
        time.sleep(1)
        if not shutil.which('nvidia-smi'):continue
        t=int(subprocess.check_output(['nvidia-smi','--query-gpu=temperature.gpu','--format=csv,noheader,nounits'],text=True).strip())
        temps.append(t)
        if t<=64 and i>=7:break
    record['cooldown']=temps
    p.evaluate('window.frozen=false')
    print('cooldown',temps,flush=True)
try:
    order=['B','R1','R1','B'] if gpu=='mx' else (['R1','B'] if 'final' in sys.argv else ['B','R1'])
    for i,key in enumerate(order):
        record={'key':key,'samples':{}}
        log['order'].append(record)
        record['renderer']=go(base if key=='B' else url)
        p.evaluate("()=>{window.measure=cabin.inspect();window.epoch=performance.now()}")
        if gpu=='mx':
            cool()
            sample('seat',duration=1700)
            sample('turn',duration=1700,motion='turn')
            if i in (0,1):
                sample('door','cabin.view(0,false,true,true)',duration=1700,motion='door')
                sample('trail',duration=1700,motion='trail')
        else:
            sample('seat')
            record['steady']=detail(False,True)
            record['refresh']=detail(True)
            p.evaluate("""()=>{window.casters=[];measure.scene.traverse(o=>{if(o.castShadow&&o.material?.alphaTest>0){casters.push(o);o.castShadow=false}})}""")
            record['noAlphaShadow']=detail(True)
            p.evaluate('()=>{for(const o of casters)o.castShadow=true;measure.r.shadowMap.needsUpdate=true}')
            sample('noAO','window.skipAO=true')
            sample('hall','window.skipAO=false',motion='hall')
            sample('door','cabin.view(0,false,true,true)',motion='door')
            sample('trail',motion='trail')
            sample('shore','cabin.view(0);measure.cam.position.set(2.02,1.12,-1.87);measure.cam.lookAt(2,-.59,-8)')
            sample('stillOnly','measure.exterior.fall.toggle()')
            sample('turn','measure.exterior.fall.toggle()',motion='turn')
            sample('hedge','measure.cam.position.set(.5,1.18,6.87);measure.cam.fov=74;measure.cam.updateProjectionMatrix();measure.cam.lookAt(4.65,.62,8.54);measure.exterior.invalidate()')
            record['edge']=detail(False,True)
            sample('noShrubs','measure.exterior.hedge.children.forEach(o=>{if(o.name==="shrubs")o.visible=false})')
            sample('noBlend','measure.exterior.hedge.children.forEach(o=>o.visible=true);measure.exterior.dirt.enabled.value=0')
            sample('noLitter','measure.exterior.dirt.enabled.value=1;measure.exterior.fall.still.visible=false')
            sample('edgeAgain','measure.exterior.fall.still.visible=true')
            sample('night','cabin.view(0,true)')
            p.evaluate('cabin.view(0)')
            p.keyboard.press('p')
            sample('low')
            p.keyboard.press('p')
            sample('seatAgain')
        p.goto('about:blank')
finally:
    save(tag,log)
    finish()
