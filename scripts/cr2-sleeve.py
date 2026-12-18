"""在肘局部坐标中测量闭合截面、轴向伸缩及由三角面构成的袖管体积。"""
import os,sys
os.environ['B_OUT']='artifacts/02-C-R2/sleeve'
from b_common import p,url,save,finish,out
results={}
try:
 p.set_viewport_size({'width':1260,'height':740})
 p.goto(url+'hands-lab.html',wait_until='networkidle',timeout=90000)
 p.wait_for_function("window.lab")
 p.evaluate("lab.frame(29)")
 results=p.evaluate("""()=>{
 const {grip,life,scene}=lab,{hand:a}=grip,o=a.root.getObjectByName('rolled-linen')
 const v=a.root.position.clone(),w=v.clone(),cross=v.clone(),M=a.root.matrixWorld.clone()
 function data(angle,mode,twist,mirror=-1){
 a.root.scale.x=mirror*.001
 life.flexion(angle/135,mode,twist)
 M.copy(a.upper.matrixWorld).invert().multiply(o.matrixWorld)
 const pt=(i,j)=>o.getVertexPosition(i*65+j,v).applyMatrix4(M).sub(a.fore.position).clone()
 const rings=Array.from({length:12},(_,k)=>Array.from({length:64},(_,j)=>pt(k+3,j)))
 const centers=rings.map(r=>r.reduce((s,p)=>s.add(p),v.clone().setScalar(0)).divideScalar(64))
 // 用有向面积向量定义每个局部截面的平面，再求平面内最小卡尺宽。
 const sections=rings.map((r,i)=>{
 let area=v.clone().setScalar(0)
 for(let j=0;j<64;j++)area.add(cross.crossVectors(r[j],r[(j+1)%64]))
 const A=area.length()/2,n=area.normalize(),d=v.clone().subVectors(r[0],centers[i]).projectOnPlane(n).normalize(),b=w.clone().crossVectors(n,d)
 let min=Infinity
 for(let j=0;j<90;j++){
 v.copy(d).multiplyScalar(Math.cos(j*Math.PI/90)).addScaledVector(b,Math.sin(j*Math.PI/90))
 let low=Infinity,high=-Infinity
 for(const x of r){const s=x.dot(v);low=Math.min(low,s);high=Math.max(high,s)}
 min=Math.min(min,high-low)
 }
 return {area:A,width:min}
 })
 let sum=0
 const tri=(x,y,z)=>{sum+=x.dot(cross.crossVectors(y,z))/6}
 for(let j=0;j<64;j++){
 const l=(j+1)%64,A=rings[0],B=rings.at(-1)
 tri(centers[0],A[l],A[j]);tri(centers.at(-1),B[j],B[l])
 for(let i=1;i<rings.length;i++){
 const a=rings[i-1],b=rings[i]
 tri(a[j],a[l],b[j]);tri(a[l],b[l],b[j])
 }
 }
 const stretch=rings[0].map((_,j)=>rings.slice(1).reduce((s,r,k)=>s+r[j].distanceTo(rings[k][j]),0))
 return {angle,sections,volume:Math.abs(sum),short:Math.min(...stretch),long:Math.max(...stretch),marker:rings[6][16].toArray()}
 }
 const log={}
 for(const twist of [0,75]){
 for(const mode of ['r1','weights','rigid','corrected']){
  const rows=[]
  for(let k=0;k<=45;k++)rows.push(data(k*3,mode,twist))
  log[mode+twist]=rows
 }}
 const left=data(96,'corrected',75,1),right=data(96,'corrected',75)
 log.mirrorDiff=Math.abs(left.volume-right.volume)
 // 同姿态反复测量，包含矩阵更新，额外单列截面计算时间。
 const cost={}
 for(const mode of ['r1','weights','rigid','corrected']){
  for(let k=0;k<100;k++)life.flexion(k/100,mode,75)
  const before=grip.clothFit.stats(),times=[]
  for(let j=0;j<7;j++){
   const t=performance.now()
   for(let k=0;k<400;k++)life.flexion((k%136)/135,mode,75)
   times.push((performance.now()-t)/400)
  }
  cost[mode]={median:times.sort((a,b)=>a-b)[3],update:(grip.clothFit.stats().ms-before.ms)/2800}
 }
 log.cost=cost
 return log
 }""")
 save('sweep',results)
 print(results['cost'],results['mirrorDiff'],flush=True)
 for mode in ['r1','weights','rigid','corrected']:
    rows=results[mode+'75']
    rest=results['r10'][0]
    print(mode,[(r['angle'],round(100*r['sections'][6]['area']/rest['sections'][6]['area'],1),round(r['sections'][6]['width'],1),round(100*r['volume']/rest['volume'],1),round(r['short']),round(r['long']))for r in rows[::15]],flush=True)
 assert results['mirrorDiff']<.001
 assert min(r['sections'][6]['width'] for r in results['corrected75'])>100
 def shot(key):
    p.evaluate("()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))")
    p.locator("canvas").screenshot(path=out/(key+'.png'),timeout=120000)
 for mode in ['r1','weights','rigid','corrected']:
    p.select_option('#cloth',value=mode)
    for k in [0,45,90,120,135]:
        p.evaluate("""k=>{let s=document.getElementById('time');s.value=k*1000/135;s.dispatchEvent(new Event('input'))}""",k)
        shot(mode+str(k))
 p.select_option('#version',index=3)
 for k in [2,3]:
    p.select_option('#camera',index=k)
    shot('split'+str(k))
finally:
 finish()

