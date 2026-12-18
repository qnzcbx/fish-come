"""逐提交帧录制正式场景。世界日历、天气进程、动作秒数分别推进。"""
from pathlib import Path
import base64,os,subprocess
os.environ['B_OUT']='artifacts/03-B'
from b_common import p,go,url,save,finish,out
log={}
try:
 p.set_viewport_size({'width':960,'height':540})
 go(url+'?q=low')
 p.wait_for_function('cabin.watch.life')
 p.evaluate("""()=>{
 const {env:e,watch}=cabin,{clock,weather:w}=e,{r}=cabin.inspect(),g=r.getContext()
 const update=e.update.bind(e),fence=g.fenceSync.bind(g)
 let snap,action
 e.update=()=>{if(action){action();action=null}}
 g.fenceSync=(...args)=>{
 if(snap&&!action){
 snap(r.domElement.toDataURL('image/jpeg',.94).split(',')[1]);snap=null
 }
 return fence(...args)}
 window.photo=([kind,i])=>new Promise(ok=>{
 action=()=>{
 if(!i){w.set('clear',true);if(kind==='weather')w.play()}
 if(kind==='day')clock.at(i/8)
 else{clock.at(11);for(let j=0;j<5;j++)w.update(.05)}
 update(1/12)
 }
 snap=ok
 })
 }""")
 for name,n,folder in [('day',193,'03-A'),('weather',257,'03-B')]:
    root=Path('artifacts')/folder
    frames=root/'frames'
    frames.mkdir(exist_ok=True)
    log[name]=[]
    for i in range(n):
        s=p.evaluate('a=>photo(a)',[name,i])
        (frames/f'{i:03}.jpg').write_bytes(base64.b64decode(s))
        log[name].append(p.evaluate('()=>{const {clock,weather:w}=cabin.env;return [clock.hour,w.mode,w.rain,w.wet,w.replay]}'))
        if i%60==0:print(name,i,flush=True)
    subprocess.run(['ffmpeg','-threads','3','-loglevel','error','-y','-framerate','12','-i',str(frames/'%03d.jpg'),'-c:v','libx264','-threads','3','-crf','17','-preset','veryfast','-pix_fmt','yuv420p','-movflags','+faststart',str(root/(name+'.mp4'))],check=True)
 assert not log['weather'][-1][-1] and max(x[2] for x in log['weather'])>.78
finally:
 save('films',log);finish()
