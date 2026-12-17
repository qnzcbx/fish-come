"""同一 Chromium 串行跑基线与当前版本，使用 GPU 栅栏完成帧。"""
from pathlib import Path
import os,sys
from b_common import b,p,url,gpu,out,go,settle,save,finish
baseline=os.getenv('B_BASE','http://127.0.0.1:5294/')
order=['R2','B']
if 'reverse' in sys.argv:order.reverse()
tag='bench-'+gpu+('-reverse' if order[0]=='B' else '')
log={'order':order,'browser':b.version}
profile=Path('scripts/r1.profile.js').read_text(encoding='utf8').strip().removesuffix(';')
def inject(route):
    res=route.fetch()
    src=res.text().replace('cabin: debug','cabin: debug, measure:{scene,r,cam,T,exterior}')
    # 两版重放一致的横向移动，幅度不越出室内走廊。
    src=src.replace('r.info.reset();',"""if(window.refresh) exterior.invalidate();
      if(window.moving){cam.position.x=2.4+.67*Math.sin(1.8*t*.001);cam.position.z=2.52;cam.position.y=1.65;cam.lookAt(1.9,1.12,0)}
      r.info.reset();""")
    route.fulfill(response=res,body=src)
p.route('**/src/core.ts*',inject)
def measure(name,change='1',duration=3500):
    p.evaluate('()=>{'+change+'}')
    settle()
    row=p.evaluate("""async ms=>{
        const a=cabin.metrics(),start=performance.now(),epoch=Date.now()
        await new Promise(done=>setTimeout(done,ms))
        const b=cabin.metrics(),sec=(performance.now()-start)/1000
        return {epoch,sec,frames:b.completed-a.completed,fps:(b.completed-a.completed)/sec,
        reflections:a.reflections==null?null:b.reflections-a.reflections,shadows:a.shadows==null?null:b.shadows-a.shadows,
        cpu:a.cpu==null?null:(b.cpu-a.cpu)/(b.frames-a.frames),end:b}
    }""",duration)
    batch['samples'][name]=row
    print(key,name,round(row['fps'],2),row['reflections'],flush=True)
    save(tag,log)
# 独显换序复测时记录实际频率与驱动报告的限速原因。
import subprocess,shutil
monitor=None
if gpu=='mx' and shutil.which('nvidia-smi'):
    query='timestamp,pstate,temperature.gpu,clocks.gr,clocks.mem,utilization.gpu,memory.used,clocks_throttle_reasons.hw_thermal_slowdown,clocks_throttle_reasons.sw_thermal_slowdown,clocks_throttle_reasons.sw_power_cap'
    monitor=subprocess.Popen(['nvidia-smi','--query-gpu='+query,'--format=csv','-l','1','-f',str(out/(tag+'-clocks.csv'))],creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0))
try:
    for key in order:
        batch=log[key]={'renderer':go(url if key=='B' else baseline),'samples':{}}
        p.evaluate('()=>{window.measure??=cabin.inspect()}')
        measure('seat')
        for stage in ['steady','refresh']:
            batch[stage]=p.evaluate(profile,dict(refresh=stage=='refresh'))
        measure('forced','window.refresh=true')
        measure('passing','window.refresh=false;window.moving=true')
        if key=='B':
            measure('shore',"""window.moving=false;cabin.view(4);
            {const {cam}=measure;cam.position.set(2.02,1.12,-1.87);cam.lookAt(2,-.59,-8)}""")
            measure('stillOnly','measure.exterior.fall.toggle()')
            measure('steps','cabin.view(7);{const {cam}=measure;cam.position.set(3,1.18,8.4);cam.lookAt(1.15,.2,5.4)}')
            measure('noLitter','measure.exterior.fall.still.visible=false')
            measure('noYard','measure.exterior.hedge.visible=false')
            measure('noBlend','measure.exterior.dirt.enabled.value=0')
            p.evaluate('measure.exterior.dirt.enabled.value=1;measure.exterior.hedge.visible=true;measure.exterior.fall.still.visible=true;measure.exterior.fall.toggle()')
            measure('night','cabin.view(0,true)')
        p.evaluate('window.moving=false;cabin.view(0)')
        p.keyboard.press("p")
        measure('low')
        if key=='B':
            p.keyboard.press('p')
            measure('seatAgain')
        p.goto('about:blank')
finally:
    if monitor:
        monitor.terminate()
        monitor.wait(timeout=10)
        # 驱动工具可能在最后一行中途退出，仅保留完整的采样行。
        file=out/(tag+'-clocks.csv')
        if file.is_file():
            raw=file.read_bytes()
            if not raw.endswith(b'\n'):
                file.write_bytes(raw[:raw.rfind(b'\n')+1])
    save(tag,log)
    finish()
