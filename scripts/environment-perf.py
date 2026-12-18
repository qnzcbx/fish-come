"""同机位分档对照。以主帧提交和完成栅栏计时，截图另跑。"""
import os,sys,statistics,subprocess
old="before" in sys.argv
repeat="repeat" in sys.argv
os.environ["B_OUT"]="artifacts/03-A/baseline" if old else "artifacts/03-B/perf"
from b_common import p,save,go,finish,gpu,url,out
def thermal():
 try:
  return subprocess.check_output(["nvidia-smi","--query-gpu=temperature.gpu,clocks.gr,clocks.mem,memory.used","--format=csv,noheader"],timeout=4,creationflags=subprocess.CREATE_NO_WINDOW).decode().strip()
 except Exception:return None
report={}
name=('old-' if old else 'repeat-' if repeat else 'new-')+gpu
if old and (out/(name+".json")).exists():raise SystemExit("已采集旧版")
try:
 report["gpu"]=go()
 p.evaluate("""()=>{
 const {r,cam,exterior}=cabin.inspect(),g=r.getContext(),ext=g.getExtension('EXT_disjoint_timer_query_webgl2'),fence=g.fenceSync.bind(g),reset=r.info.reset.bind(r.info)
 let active=false,q=null,queries=[],frames=[],start=0
 r.info.reset=()=>{reset();if(active&&!q){start=performance.now();if(ext){q=g.createQuery();g.beginQuery(ext.TIME_ELAPSED_EXT,q)}}}
 g.fenceSync=(...a)=>{if(q){g.endQuery(ext.TIME_ELAPSED_EXT);queries.push(q);q=null}
 if(active){const t=performance.now();frames.push([t,t-start,r.info.render.calls,r.info.render.triangles])}
 return fence(...a)}
 const wait=()=>new Promise(ok=>requestAnimationFrame(ok))
 window.sample=async ([outside,high,weather,hour,n])=>{
 if(cabin.metrics().quality!==high)window.dispatchEvent(new KeyboardEvent("keydown",{code:"KeyP"}))
 cabin.view(0)
 if(outside){cam.position.set(2.02,1.16,-1.87);cam.lookAt(1.4,-.32,-6);exterior.invalidate()}
 if(cabin.env)cabin.env.preview(hour,weather)
 const begin=cabin.metrics().completed
 while(cabin.metrics().completed<begin+14)await wait()
 queries=[];frames=[]
 const a=cabin.metrics(),t=performance.now()
 if(ext)g.getParameter(ext.GPU_DISJOINT_EXT)
 active=true
 while(cabin.metrics().completed<a.completed+n)await wait()
 active=false
 const end=cabin.metrics(),ms=performance.now()-t
 const times=[]
 for(const q of queries){while(!g.getQueryParameter(q,g.QUERY_RESULT_AVAILABLE))await wait()
 times.push(g.getQueryParameter(q,g.QUERY_RESULT)/1e6);g.deleteQuery(q)}
 const bad=ext&&g.getParameter(ext.GPU_DISJOINT_EXT)
 return {frames,gpu:bad?[]:times,ms,fps:1000*(end.completed-a.completed)/ms,end,programs:r.info.programs.length,heap:performance.memory?.usedJSHeapSize,shadows:end.shadows-a.shadows,reflections:end.reflections-a.reflections}
 }
 }""")
 for quality in ([gpu=="xe"] if repeat else [True,False]):
  for outside in [False,True]:
   if repeat and outside and gpu=='xe':continue
   cases=['clear','mist','cloudy','light','heavy','storm','night','after']
   if repeat:cases=['clear','mist','heavy'] if gpu=='xe' else ['clear','storm','night','after']
   for weather in (['clear'] if old else cases):
    key=('high-' if quality else 'low-')+('shore-' if outside else 'seat-')+weather
    a=p.evaluate('a=>sample(a)',[outside,quality,'medium' if weather=='night' else weather,21 if weather=='night' else 6.5 if weather=='mist' else 10,240 if repeat else 72 if weather=='clear' else 44])
    report[key]=a
    a['thermal']=thermal() if gpu=='mx' else None
    f=a['frames']
    a['medians']=[round(statistics.median(v),3) if v else None for v in [[y[0]-x[0]for x,y in zip(f,f[1:])],*[ [x[i] for x in f] for i in (1,2,3)],a['gpu']]]
    print(key,round(a['fps'],1),a['medians'],a['thermal'],flush=True)
    save(name,report)
finally:finish()

