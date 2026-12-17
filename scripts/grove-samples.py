"""同一台机器同一浏览器串行打开两个版本，每档采集三个独立的四秒窗口。"""
import json,os,sys
from pathlib import Path
from playwright.sync_api import sync_playwright
out=Path(os.getenv('GROVE_OUT','artifacts/01-A-R2'))
out.mkdir(parents=True,exist_ok=True)
gpu=sys.argv[1] if len(sys.argv)>1 else 'mx'
urls=[os.getenv('R1_BASE','http://127.0.0.1:5294/'),os.getenv('R1_URL','http://127.0.0.1:5293/')]
reverse='reverse' in sys.argv
if reverse: urls.reverse()
with sync_playwright() as pw:
 b=pw.chromium.launch(args=['--enable-gpu','--use-angle=d3d11','--force-high-performance-gpu' if gpu=='mx' else '--force-low-power-gpu'])
 results=[]
 for url in urls:
  p=b.new_page(viewport=dict(width=1440,height=810))
  p.goto(url,timeout=120000)
  p.wait_for_function("window.cabin?.metrics().completed>5",timeout=120000)
  info=p.evaluate("""()=>{const g=document.querySelector('canvas').getContext('webgl2');return {gpu:g.getParameter(g.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)}}""")
  info['url']=url
  for mode in ['high','low']:
   if mode=='low':p.keyboard.press('p')
   p.wait_for_function("f=>cabin.metrics().completed>=f+4",arg=p.evaluate("cabin.metrics().frames"),timeout=60000)
   samples=p.evaluate("""async()=>{const data=[]
   for(let i=0;i<3;i++){
     const first=cabin.metrics().completed,start=performance.now()
     await new Promise(done=>setTimeout(done,4000))
     const stats=cabin.metrics(),seconds=(performance.now()-start)/1000
     data.push({...stats,seconds,meanFPS:(stats.completed-first)/seconds})
   }
   return data}""")
   info[mode]=samples
   print(url,info['gpu'],mode,[round(s['meanFPS'],2) for s in samples],flush=True)
  results.append(info)
  p.close()
 b.close()
 (out/(('reverse-' if reverse else 'samples-')+gpu+'.json')).write_text(json.dumps(results,indent=2))
