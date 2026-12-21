import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {sheet,refs,refUrl} from './plates.mjs'
import {create,init,lights,views} from './scene.mjs'
import {states,sample,duration,pose} from './motion.mjs'

const $=s=>document.querySelector(s)
const qa=new URLSearchParams(location.search).has('qa')
const app=await create().catch(e=>{
 $('#loading').textContent='本机模型加载失败。'+e.message
 throw e
})
const canvas=app.render.domElement
const vp=$('#viewport'),ref=$('#reference'),image=ref.querySelector('img')
vp.append(canvas)
$('#loading').remove()
function shot(opts={},w=520,h=520,ids=['G1','GR']){
 app.draw({...init,hair:false,...opts},w*ids.length,h,ids)
 return canvas.toDataURL('image/jpeg',.968).split(',')[1]
}
function initial(){
 const key=location.hash.slice(1),hair=['hair',''].includes(key)
 return {...init,hair,ref:hair?'40a':'40b',input:null,perspective:false,
   set:({eyes:'new',ab:'ab',width:'w5',micro:'new'})[key]||'all',
   part:({eyes:'眼睛',width:'眼睛',micro:'单眼微距'})[key]||'头部'}
}
const s=initial()
if(qa)window.gr={...app,shot,sheet,s,sample}
else mount()
function mount(){
 const modes={'三栏对照':'all','同屏比较':'pair','G1':'old','G1.1':'new','A / B':'ab'}
 const variants={ab:['A','GR'],a:['A'],w0:['W0'],w5:['W5'],w8:['W8'],w10:['W10'],old:['G1'],new:['GR'],pair:['G1','GR'],all:['G1','GR']}
 const times=[0,.69,.75,4.75,7.03,11.59,9.18,12.7,13.8]
 const clean=new AbortController(),{signal}=clean
 const flags=[],sliders=[]
 let loopBlink=false,manual=false
 let camera,controls,ids,w,h,scheduled=0,spin=false,playing=false,t=0,slow=false,last=0
 const on=(el,name,fn)=>el.addEventListener(name,fn,{signal})
 function buttons(parent,items,current,set){
  for(const [name,value] of Object.entries(items)){
   const b=document.createElement('button')
   b.type='button';b.textContent=name
   on(b,'click',()=>{set(value);refresh()})
   flags.push(()=>{const active=current()===value;b.classList.toggle('on',active);b.setAttribute('aria-pressed',String(active))})
   parent.append(b)
  }
 }
 function group(title,key,items,cols='',change=()=>{}){
   const h2=document.createElement('h2'),div=document.createElement('div')
   h2.textContent=title;div.className='group '+cols;$('#settings').append(h2,div)
   const entries=Array.isArray(items)?Object.fromEntries(items.map(v=>[v,v])):items
   buttons(div,entries,()=>s[key],v=>{s[key]=v;change(v)})
 }
 function setMode(v){
    if(v==='ab'||v==='a'||v.startsWith('w'))s.hair=false
    s.set=v;ids=variants[v];ref.hidden=v!=='all'
    $('#labels').replaceChildren(...ids.map(id=>{
     const el=document.createElement('div'),txt=document.createElement('span')
     function label(){
       txt.textContent=id==='GR'?'Head-B · '+(s.hair?(s.design==='旧版'?'旧发型':'独立发型'):'无发'):id==='A'?'Head-A · 归档':id==='G1'?'G1 · 基线':'Head-A  +'+id.slice(1)+'%'
     }
     el.updateLabel=label;label()
     el.append(txt);return el
    }))
    reset()
 }
 // 参考图只显示对应的独立单元，移动观察相机时保持静止。
 function reference(){
   if(ref.hidden)return
   const k=s.ref
   if(image.dataset.ref!==k){image.src=refUrl(k);image.dataset.ref=k}
   const rows=k==='40c'?3:2
   const index=Object.keys(views).indexOf(s.view)
   const mapping={'正面':0,'左侧':1,'背面':2,'正上方':3,'后上方':4,'前上方':5,'轻俯视':5}
   const mapped=k==='40d'?mapping[s.view]:index<6?index:undefined
   const n=k==='40c'?s.preset:mapped??0
   const W=ref.clientWidth,H=ref.clientHeight
   const sc=n%3,sr=Math.floor(n/3),front=n===0||k==='40c'
   let frac=.78,cx=.5,cy=.427
   if(s.part==='头部'&&W<H){frac=Math.max(s.hair?.596:.54,.78*W/H);cy=.438}
   if(s.part==='半身'||s.part==='全身') {frac=1;cy=.5}
   if(front&&s.part==='眼睛'){frac=.372;cy=(k==='40c'&&n===3)?.478:.414}
   if(front&&s.part==='单眼微距'){frac=.157;cx=.586;cy=.412}
   if(front&&s.part==='鼻唇'){frac=.31;cy=.557}
   if(s.part==='单眼微距')opts.center=[.03345,1.735,.091]
   if(s.part==='耳朵'&&[2,4].includes(n)&&k==='40b'){frac=.263;cx=n===2?.564:.436;cy=.47}
   const size=Math.min(W,H)/frac
   const left=W*.5-(sc+cx)*size,top=H*.5-(sr+cy)*size
   const crop=[sr,2-sc,rows-1-sr,sc].map(q=>(q*size+1.4)+'px').join(' ')
   Object.assign(image.style,{width:3*size+'px',height:rows*size+'px',left:left+'px',top:top+'px',clipPath:'inset('+crop+')'})
   $('#refTitle').textContent=k+' · '+(k==='40c'?states[n]:k==='40d'?['正面','左侧','背面','俯视','斜后方','前上方'][n]:Object.keys(views)[n])
   $('#refNote').textContent=k==='40c'?'静态表情参考 · 机位近似':mapped==null?'无同机位 · 正面参考':'参考图固定 · 机位近似'
 }
 function refresh(){
    s.compare=s.hair?'':s.set
    for(const f of flags)f()
    for(const l of $('#labels').children)l.updateLabel()
    reference()
    $('#play').textContent=playing?'Ⅱ 暂停':'▶ 播放'
    $('#slow').textContent=slow?'¼ ×':'1 ×'
    $('#spin').classList.toggle('on',spin)
    progress()
    request()
 }
 function progress(){
   $('#time').value=t.toFixed(2)+(innerWidth<730?' s':' / 15 s')
   $('#seek').value=t
   const phases=['眨眼','左右观察','上下移动视线','低头阅读','从书上抬眼','浅笑与恢复','转头远望','专注与放松','恢复平视']
   const phase=[1.12,2.42,3.85,6.31,8.08,10.54,12.09,14.03,15.01].findIndex(x=>t<x)
   $('#status').textContent=!s.express?'关闭表情':manual?'手动调节':loopBlink?'自然眨眼':s.input?phases[phase]:states[s.preset]
   const p=s.input||pose(s.preset)
   for(const [i,label,r,o] of sliders){r.value=Math.round(p[i]*(i===5?100:1));o.value=r.value+(i===5?'%':'°')}
 }
 function reset(){
   if(!ids)return
   const pixel=Math.min(devicePixelRatio*1.55,2.25)
   w=Math.max(2,Math.round(vp.clientWidth*pixel/ids.length))*ids.length;h=Math.max(2,Math.round(vp.clientHeight*pixel))
   const opts={...s}
   if(s.part==='头部'&&s.body==='stand')Object.assign(opts,{span:s.hair?.36:.318,center:[0,1.731,.016]})
   if(s.part==='眼睛')Object.assign(opts,{span:.152,center:[0,1.737,.09]})
   if(s.part==='单眼微距')opts.center=[.03345,1.735,.091]
   if(s.part==='耳朵'&&s.view.includes('右'))opts.center=[-.075,1.71,-.014]
   // 横向画布也能保留两只眼睛，减少横向超宽窗口的额外留白。
   const aspect=w/ids.length/h
   if(aspect<1&&s.part==='头部'&&s.body==='stand'){
     opts.span=Math.max(s.hair?.243:.22,(s.hair?.36:.318)*aspect)
     opts.center[1]=1.725
   }
   if(aspect>1&&s.part==='眼睛')opts.span=Math.max(.081,.152/aspect)
   if(aspect>1&&s.part==='单眼微距')opts.span=Math.max(.028,.065/aspect)
   controls?.dispose()
   camera=app.frame(opts,aspect)
   controls=new OrbitControls(camera,canvas)
   controls.target.copy(app.target(opts));controls.minZoom=.36;controls.maxZoom=8
   controls.minDistance=.075;controls.maxDistance=7
   controls.rotateSpeed=.77;controls.autoRotateSpeed=1.55
   controls.addEventListener('change',request)
   controls.addEventListener('start',()=>{spin=false;refresh()})
   controls.update()
   reference();request()
 }
 function request(){if(!scheduled&&!signal.aborted)scheduled=requestAnimationFrame(redraw)}
 function redraw(now){
   scheduled=0
   const dt=Math.min(.24,Math.max(0,(now-last)*.001));last=now
   if(playing){
     t=(t+dt*(slow?.25:1))%(loopBlink?1.28:duration)
     s.input=sample(t);progress()
   }
   controls.autoRotate=spin
   if(spin)controls.update(dt)
   app.draw(s,w,h,ids,camera)
   if(playing||spin)request()
 }
 function play(){
   playing=!playing
   if(playing){last=performance.now();s.express=true;manual=false}
   refresh()
 }
 function home(){
    playing=spin=false;t=0
    slow=loopBlink=manual=false;Object.assign(s,initial());setMode(s.set)
    reset();refresh()
 }
 buttons($('#mode'),modes,()=>s.set,setMode)
 group('参考图','ref',Object.keys(refs),'four',()=>{if(s.set!=='all')setMode('all')})
 group('观察部位','part',['头部','眼睛','单眼微距','鼻唇','耳朵','刘海','发顶','半身','全身'],'',v=>{
   if(v==='耳朵')s.view='左侧'
   else if(['眼睛','单眼微距','鼻唇','刘海','发顶'].includes(v))s.view='正面'
   reset()
 })
 group('无发候选','compare',{'Head-A':'a','Head-B':'new','并排':'ab'},'',v=>{s.hair=false;setMode(v)})

 group('眼裂宽度 · 以 Head-A 为基准','set',{'原宽':'w0','+5%':'w5','+8%':'w8','+10%':'w10'},'four',v=>{
   s.fit=true;s.design='新版';s.hair=false;setMode(v)
 })
 const eye=document.createElement('div')
 eye.className='sliders'
 $('#settings').append(eye)
 for(const [i,label,min,max] of [[5,'闭合',0,100],[4,'左右',-19,19],[3,'俯仰',-15,20]]){
  const row=document.createElement('label'),r=document.createElement('input'),o=document.createElement('output')
  r.type='range';r.min=min;r.max=max;r.value=0;r.setAttribute('aria-label',label)
  row.append(label,r,o);eye.append(row);sliders.push([i,label,r,o])
  on(r,'input',()=>{playing=loopBlink=false;manual=s.express=true
    s.input=Array.from(s.input||pose(s.preset));s.input[i]=Number(r.value)/(i===5?100:1);refresh()})
 }
 const demos=document.createElement('div')
 demos.className='group two';eye.append(demos)
 buttons(demos,{'自然眨眼':true,'完整演示':false},()=>playing?loopBlink:null,v=>{
   loopBlink=v;playing=false;manual=false;t=0;s.input=pose(0);play()
 })
 group('机位','view',Object.keys(views),'',reset)
 group('表情','preset',Object.fromEntries(states.map((v,i)=>[v,i])),'',i=>{
   manual=loopBlink=playing=false;t=times[i];s.input=null;s.express=true
 })
 group('光照','light',Object.keys(lights))
 group('材质','style',['完整材质','统一白模','无光底色','线框','法线','轮廓','发型单独','头皮与发束'],'',v=>{
   if(['发型单独','头皮与发束'].includes(v)){s.design='新版';s.hair=true;setMode('new')}
 })
 group('发型','design',['新版','旧版'],'two',()=>{s.hair=true;if(!ids.includes('GR'))setMode('new')})
 group('原绑定姿势','body',{'绑定':'bind','站立':'stand','前伸':'reach','侧平举':'lateral','屈肘':'elbow','深屈':'deep','坐姿':'sit','阅读':'read','微笑':'smile'},'',reset)
 for(const [key,name] of Object.entries({hair:'头发',brow:'眉毛',lash:'睫毛',eyes:'眼球材质',skin:'皮肤材质',fit:'面部修形',linked:'眼睑联动',express:'面部表情',perspective:'透视'})){
   buttons($('#tools'),{[name]:true},()=>s[key],()=>{
     s[key]=!s[key]
     if(key==='express'&&!s.express)playing=false
     if(key==='hair'){
       reset()
       if(!s.hair&&['发型单独','头皮与发束'].includes(s.style))s.style='完整材质'
       if(s.hair&&(ids.includes('A')||s.set.startsWith('w')))setMode('new')
     }
     if(key==='perspective')reset()
   })
 }
 on($('#play'),'click',play)
 on($('#slow'),'click',()=>{slow=!slow;refresh()})
 on($('#seek'),'input',e=>{playing=loopBlink=manual=false;s.express=true;t=Number(e.target.value);s.input=sample(t);refresh()})
 on($('#spin'),'click',()=>{spin=!spin;last=performance.now();refresh()})
 on($('#home'),'click',home)
 on(canvas,'dblclick',()=>{spin=false;reset();refresh()})
 on(window,'hashchange',()=>{
   home()
   setMode(s.set)
   refresh()
 })
 on(window,'keydown',e=>{if(e.code==='Space'&&!e.repeat&&!e.target.matches('input')){e.preventDefault();play()}})
 const size=new ResizeObserver(reset)
 size.observe(vp)
 setMode(s.set);refresh()
 on(window,'pagehide',e=>{
  if(e.persisted)return
  clean.abort();size.disconnect();cancelAnimationFrame(scheduled);controls.dispose()
  app.dispose()
 })
}
