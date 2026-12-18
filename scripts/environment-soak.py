"""真实场景的时间、天气循环、持续降雨和挂载验收。"""
import os,sys
os.environ['B_OUT']='artifacts/03-B'
from b_common import p,go,url,save,finish
log={}
quick='remount' in sys.argv
report='remount' if quick else 'stability-final'
try:
 if not quick:
  log['gpu']=go(url+'?q=low')
  p.wait_for_function("cabin.watch.life")
  p.mouse.click(87,98)
  p.wait_for_function("cabin.watch.life.sound.stats().ambient?.loaded.length===6")
  log['calendar']=p.evaluate("""()=>{
  const {env,watch,metrics}=cabin,{clock,weather:w}=env,{piece,device}=watch.inspect()
  function ok(b){if(!b)throw Error('日历检查')}
  const start=new Date(2026,11,31,23,59,59,900).getTime()
  clock.set(start)
  clock.speed(120)
  clock.update(clock.last+60000)
  ok(clock.now()===start+7200000&&new Date(clock.now()).getFullYear()===2027)
  const stamp=clock.now()
  clock.speed(0);clock.update(clock.last+99999)
  ok(clock.now()===stamp)
  clock.live();ok(Math.abs(clock.now()-Date.now())<100)
  const now=new Date()
  for(let i=0;i<144;i++){
  clock.at(i/6);piece.clock.sync();device.update(false)
  ok(piece.clock.now()===clock.now()&&device.ui.app.now()===clock.now())
  }
  const t=env.time
  clock.speed(120);env.update(.016)
  ok(Math.abs(env.time-t-.016)<1e-5)
  const simulate=()=>{
  w.reseed(41)
  const codes=[]
  for(let j=0;j<86400;j++){w.update(1);if(j%120===0)codes.push(w.mode)}
  return codes
  }
  const sample=simulate()
  ok(sample.join()===simulate().join())
  w.reseed(7391);w.allowFlash=false;w.set('storm',true);w.lightning();w.update(.05);ok(w.flash===0)
  w.allowFlash=true;w.set('clear',true)
  clock.at(0)
  return {samples:144,crossMidnight:stamp,seedReplay:sample}
  }""")
  p.keyboard.press('l')
  p.wait_for_function('!cabin.metrics().on')
  log['loops']=p.evaluate("""async()=>{
  const {env,watch,metrics,inspect}=cabin,{clock,weather:w}=env,{piece,device}=watch.inspect(),{r}=inspect()
  const next=()=>new Promise(ok=>requestAnimationFrame(ok))
  async function submit(){
  const n=metrics().completed
  while(n>=metrics().completed)await next()
  if(metrics().on||piece.clock.now()!==device.ui.app.now()||r.getContext().isContextLost())throw Error("灯光、时钟或上下文")
  }
  const snapshot=()=>({...metrics(),programs:r.info.programs.length,heap:performance.memory?.usedJSHeapSize,audio:watch.life.sound.stats()})
  const days=[],storms=[]
  for(let j=0;j<3;j++){
  for(let i=0;i<96;i++){
  clock.at(i/4);await submit()
  }
  days.push(snapshot())
  }
  clock.at(10)
  for(let n=0;n<10;n++){
  w.play()
  const states=new Set()
  for(let i=0;i<130&&w.replay;i++){
  for(let j=0;j<12;j++)w.update(.05)
  states.add(w.mode)
  await submit()
  }
  if(w.replay||!states.has('heavy')||!states.has('after'))throw Error('天气过程')
  storms.push(snapshot())
  }
  Object.assign(window,{snapshot})
  w.set('heavy',true)
  return {days,storms}
  }""")
  print("循环完成",flush=True)
  log['rain']=[]
  for i in range(13):
     if i:p.wait_for_timeout(10000)
     row=p.evaluate('snapshot()')
     log['rain'].append(row)
     print(i,row['completed'],row['textures'],row['geometries'],row['programs'],flush=True)
     save(report,log)
  for field in ['textures','geometries','programs']:
     assert len(set(a[field] for a in log['rain'][2:]))==1,field
  assert all(a['completed']<b['completed']for a,b in zip(log['rain'],log['rain'][1:]))
 p.route('**/mount-test.html',lambda r:r.fulfill(status=200,content_type='text/html',body='<canvas></canvas><div class="tea-actions"><button></button><button></button></div>'))
 p.goto(url+'mount-test.html')
 log['mount']=p.evaluate("""async()=>{
 const {start}=await import('/src/core.ts')
 const results=[]
 const make=()=>document.createElement('button'),v=document.querySelector('canvas')
 for(let i=0;i<3;i++){
 let failure=''
 const stop=start(v,make(),make(),make(),make(),make(),make(),e=>failure=e)
 while(!window.cabin?.watch.life||cabin.metrics().completed<5){
 if(failure)throw Error(failure)
 await new Promise(ok=>requestAnimationFrame(ok))
 }
 dispatchEvent(new PointerEvent('pointerdown'))
 const {r}=cabin.inspect(),{ctx}=cabin.watch.life.sound.mix
 const n=r.info.memory.geometries
 if(r.getContext().getError()!==0)throw Error('画布复用异常')
 stop()
 await new Promise(ok=>setTimeout(ok,400))
 if(window.cabin||ctx.state!=='closed')throw Error('释放失败')
 results.push({loaded:n,after:r.info.memory,state:ctx.state})
 }
 return results
 }""")
 assert all(not any(item['after'].values())for item in log['mount'])
 log['passed']=True
finally:
 save(report,log);finish()
