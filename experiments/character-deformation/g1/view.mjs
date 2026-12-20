import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {sheet} from './sheets.mjs'
import {createStudio} from './studio.mjs'
const $=id=>document.getElementById(id)
const studio=await createStudio(),{render,camera,frame,draw}=studio
const space=$('space'),canvas=render.domElement
space.append(canvas)
let s={mode:'G1',ids:['G1'],part:'body',pose:'study',angle:0,tilt:0,hair:true,clay:false,bones:false,wire:false,perspective:false}
let controls,dirty=true
if(location.hash==='#ear')Object.assign(s,{part:'head',angle:90})
if(location.hash==='#hand')Object.assign(s,{part:'hand',angle:102,pose:'bind',tilt:11})
if(location.hash==='#hair')Object.assign(s,{mode:'ref',part:'head',angle:90,refHair:true})
const refs={hair:'/tasks/assets/character/34e-male-hairstyle-turnaround.png',body:'/tasks/assets/character/34-athletic-male-185-body-turnaround.png',head:'/tasks/assets/character/34b-male-face-turnaround.png'}
const ref=$('ref'),img=ref.firstElementChild
const options={
 mode:{G1:'G1',F:'F185',pair:'同屏比较',ref:'参考对照',edit:'原生 / 精修'},
 pose:{study:'标准',stand:'自然站立',bind:'绑定 A',reach:'前伸',lateral:'侧举',elbow:'屈肘 90°',deep:'深屈肘',sit:'坐姿',read:'低头',smile:'微笑'},
 part:{body:'全身',head:'头部',bust:'半身',chest:'肩背',arm:'肘臂',hand:'手掌',waist:'腰髋',knee:'大腿膝盖',calf:'小腿足踝'},
 angle:{0:'正面',90:'左侧',180:'背面','-45':'右前 45°','-90':'右侧',45:'左前 45°'},
 clay:{false:'基础肤色',flat:'皮肤底色',true:'白模'},perspective:{false:'正交',true:'透视'}
}
const toggle={hair:'短发',wire:'线框',bones:'骨架',spin:'转台',reset:'复位',refit:'参考原图',refHair:'34e 发型',crown:'俯视'}
const ui=[]
function button(root,k,v,label){
 const b=document.createElement('button');b.textContent=label;root.append(b);ui.push([b,k,v])
 b.onclick=async()=>{
   if(k==='mode'&&v==='edit')await studio.ensure('Trial')
   if(k==='reset'){s.angle=0;s.tilt=0;s.spin=false}
   else if(k==='crown'){s.mode='ref';s.part='head';s.refHair=true;s.angle=0;s.tilt=86;s.pose='study';s.spin=false;s.refit=false;s.hair=true}
   else if(k==='refHair'){s.mode='ref';s.part='head';s.refHair=!s.refHair;s.angle=0;s.tilt=0;s.refit=false;s.hair=true}
   else if(k==='refit'){s.mode='ref';s.refit=!s.refit}
   else if(v===null)s[k]=!s[k]
   else s[k]=k==='angle'?Number(v):['true','false'].includes(v)?v==='true':v
   if(k==='angle'||(k==='pose'&&s.crown)){s.spin=false;s.tilt=0}
   refresh(['reset','pose','angle','part','perspective','mode','refit','refHair','crown'].includes(k))
 }
}
for(const [k,opts] of Object.entries(options)){
 let row=$('mode')
 if(k!=='mode'){
  const h=document.createElement('h2');h.textContent=({pose:'姿态',part:'局部',angle:'观察方向',clay:'表面',perspective:'镜头'})[k]
  row=document.createElement('div');row.className='row';if(Object.keys(opts).length===2)row.style.gridTemplateColumns='1fr 1fr'
  $('settings').append(h,row)
 }
 for(const [v,label] of Object.entries(opts))button(row,k,v,label)
}
for(const [k,label] of Object.entries(toggle))button($('toggles'),k,null,label)
const dims=()=>[Math.round(space.clientWidth*Math.min(1.65,devicePixelRatio)),Math.round(space.clientHeight*Math.min(1.65,devicePixelRatio))]
function refresh(reset=true){
 s.ids=s.mode==='G1'||s.mode==='F'?[s.mode]:s.mode==='edit'?['Trial','G1']:['F','G1']
 const face=s.part==='head'||s.part==='bust',isRef=s.mode==='ref'
 const native=$('capture'),groom=isRef&&face&&s.refHair,top=groom&&s.tilt===86
 s.crown=top
 native.style.display=groom?'block':'none'
 if(groom){
   s.ids=['G1']
   const read=s.pose==='read'&&!top
   const source=top?'top':read?'read':s.angle===180?'back':s.angle===-90?'right':'hair'
   const p=native.firstElementChild
   const file='../views/g1/native-'+source+'.png'
   if(p.getAttribute('src')!==file){p.src=file;native.href=file}
   const triple=['read','hair'].includes(source)
   const col=s.angle===90?2:Math.abs(s.angle)===45?1:0
   const W=native.clientWidth,H=native.clientHeight,span=Math.min(W,H)
   const middle=triple?col+.5:350/640
   p.style.cssText='height:'+span+'px;left:'+(W/2-middle*span)+'px;top:'+((H-span)*.5)+'px'
   const view=triple?['正面','斜前','左侧'][col]:top?'俯视':s.angle===180?'背面':'右侧'
   native.lastElementChild.textContent='Humanoit · '+(read?'低头':'')+view+' ↗'
 }
 ref.style.display=isRef?'block':'none'
 if(isRef){
    const file=refs[face?(s.refHair?'hair':'head'):'body']
    if(img.getAttribute('src')!==file)img.src=file
    let W=ref.clientWidth,H=ref.clientHeight
    const value=face?Math.min(W,H):Math.min(H,W*2.17)
    const col=top?4:face&&s.refHair?(s.angle===90?1:s.angle===-90?2:s.angle===180?3:s.angle===0?0:5):face?(s.angle===90?1:s.angle===-90?4:s.angle===0?0:2):(s.angle===180?2:Math.abs(s.angle)===90?1:s.angle===0?0:3)
    // 每次只展示参考联图的当前格，避免宽窗口把上下相邻的视角一起带入。
    const mid=face?((col%3)+.5)*value:[288,676,1061,1468][col]*value/887
    img.style.cssText=s.refit?'width:100%;height:100%;object-fit:contain':('height:'+(face?value*2:value)+'px;left:'+(W/2-mid)+'px;top:'+((H-value)/2-(col>=3?value:0))+'px')
    if(face&&!s.refit){
      const left=col%3,up=col>=3?1:0
      img.style.clipPath='inset('+[up,2-left,1-up,left].map(v=>(v*value)+'px').join(' ')+')'
    }
 }
 $('labels').replaceChildren(...s.ids.map(id=>{const label=document.createElement('div');label.textContent=id==='Trial'?'G1　原生':id==='G1'?(groom?'G1 · 静态发片':'G1　精修'):'F185';return label}))
 for(const [b,k,v] of ui)b.classList.toggle('active',v==null?!!s[k]:String(s[k])===v)
 $('status').textContent=(isRef?(face?(s.refHair?'34e　':'34b　'):'34　'):'')+options.part[s.part]+'　·　'+options.pose[s.pose]
 if(reset){
   controls?.dispose()
   const [w,h]=dims(),target=frame(s,w/s.ids.length,h)
   controls=new OrbitControls(camera(s),canvas);controls.target.copy(target);controls.minDistance=.07;controls.maxDistance=10
   controls.minZoom=.52;controls.maxZoom=16;controls.update()
   controls.addEventListener('change',()=>{dirty=true})
 }
 dirty=true
}
new ResizeObserver(()=>refresh()).observe($('stage'))
canvas.ondblclick=()=>refresh()
window.addEventListener('keydown',e=>{if(e.code==='Space'){e.preventDefault();s.spin=!s.spin;refresh(false)}})
refresh()
let recording=false,previous=performance.now()
function live(now){
 if(!recording){
  controls.autoRotate=!!s.spin;controls.autoRotateSpeed=2.5
  controls.update(Math.min(.05,(now-previous)*.001))
  if(dirty){draw(s,...dims());dirty=false}
 }
 previous=now;requestAnimationFrame(live)
}
requestAnimationFrame(live)
// 离线验收复用同一场景、顶点和镜头。独立留出参考图栏，始终保持其原始宽高比。
window.lab={studio,sheet,async shot(q,w,h){
 recording=true
 const a={...s,ids:['G1'],...q}
 for(const id of a.ids)await studio.ensure(id)
 frame(a,w/a.ids.length,h);draw(a,w,h)
 const c=document.createElement('canvas');c.width=w;c.height=h
 const ctx=c.getContext('2d'),g=ctx.createLinearGradient(0,0,0,h)
 g.addColorStop(0,'#a5a4aa');g.addColorStop(.66,'#bcbabe');g.addColorStop(1,'#adaab0')
 ctx.fillStyle=g;ctx.fillRect(0,0,w,h);ctx.drawImage(canvas,0,0)
 return c.toDataURL('image/jpeg',.965).split(',')[1]
}}
