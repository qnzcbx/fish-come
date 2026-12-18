"""昼夜、天气、窗扇、池面、岸边及实验室的独立实拍验收。"""
import os,sys,base64
from pathlib import Path
os.environ["B_OUT"]="artifacts/03-B"
from b_common import p,go,url,save,finish,out,settle
day=Path("artifacts/03-A/day");rain=out/"rain";close=out/"detail"
for d in [day,rain,close]:d.mkdir(exist_ok=True,parents=True)
log={}
def snap(folder,key,h,k='clear',i=0,l=0,r=0,lit=True):
 p.evaluate("""([h,k,i,l,r,lit])=>{
 const {env,control,walk,metrics,command}=cabin
 const sel=document.querySelector('#camera')
 if(sel.selectedIndex!==i){sel.selectedIndex=i;sel.dispatchEvent(new Event('change'))}
 walk.use.openings(l,r,0)
 if(metrics().on!==lit)command('KeyL')
 env.preview(h,k)
 }""",[h,k,i,l,r,lit])
 settle()
 p.screenshot(path=folder/(key+'.jpg'),quality=94,timeout=90000)
 log[key]=p.evaluate('cabin.metrics()')
 print(key,flush=True)
try:
 p.set_viewport_size(dict(width=1280,height=720))
 log['gpu']=go(url+'environment-lab.html')
 p.wait_for_function("document.querySelector('#camera').length>10")
 p.select_option('#climate',index=6)
 p.click('#lamp')
 p.click('#left')
 p.click('#hours button:nth-child(2)')
 settle()
 assert p.evaluate("!cabin.metrics().on&&cabin.walk.use.values.window&&!cabin.walk.use.right&&cabin.env.clock.hour===12.5")
 p.screenshot(path=out/'lab.png',timeout=90000)
 p.click('#fold')
 p.evaluate("""()=>{for(const e of document.querySelectorAll('#fold,.action,.phone,.watch,.notice'))e.style.display='none'}""")
 for i,t in enumerate([4.5,5.5,6.5,8,10,12.5,15.5,17.5,18.5,19.25,21,0,21]):
    snap(day,'day%02d'%i,t,lit=i!=10)
 for i,k in enumerate(['clear','cloudy','overcast','mist','drizzle','light','medium','heavy','storm','after','medium']):
    snap(rain,'sky%02d'%i,21 if i==10 else 10,k)
 for key,h,k,i,l,r in [
 ('fixed',12,'heavy',1,0,0),('glass',11,'heavy',10,0,0),('open',11,'heavy',10,1,0),
 ('eaves',14,'heavy',14,0,0),('steps',14,'heavy',12,0,0),('pool',14,'heavy',13,0,0),
 ('clearing',16,'after',13,0,0),('ripples',12,'heavy',15,0,0),('lilies',10,'medium',11,0,0),
 ('shore',8,'light',9,0,0),('residue',16,'after',10,0,0),('cloud',15,'cloudy',16,0,0),
 ('moon',23,'clear',16,0,0),('facade',16,'after',4,0,0)]:
    snap(close,key,h,k,i,l,r)
 snap(close,'fixed-beads',12,'heavy',0)
 log['leaf']=p.evaluate("""()=>{
 const {exterior:x,cam}=cabin.inspect(),w=cabin.env.weather
 cabin.control.preset(4)
 cabin.env.preview(10,'clear')
 const n=x.fall.stats().floated
 let hit
 for(let j=0;j<2400&&!hit;j++)x.fall.update(1/60,cabin.env.time,w.vector,(a,b)=>{x.leaf(a,b);hit=[a,b]})
 if(!hit||x.fall.stats().floated!==n+1||x.history.leaf!==n+1)throw Error('落叶事件')
 cam.position.set(hit[0]+.21,.01,hit[1]+.47);cam.lookAt(hit[0],-.61,hit[1]);cam.fov=42;cam.updateProjectionMatrix();x.invalidate()
 return {hit,n}
 }""")
 p.wait_for_timeout(520)
 p.screenshot(path=close/'leaf-event.jpg',quality=95)
finally:
 save('visual',log)
 finish()
