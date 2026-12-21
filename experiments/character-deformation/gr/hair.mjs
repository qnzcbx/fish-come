// 原创发型，所有控制点在下方按 40a、40d 重新放置。以眼线作垂直零点，单位毫米。
// 用无发头部的三角面定位发根。手工修订的曲线可以在 Blender 中导回。
import * as T from 'three'
import {readFileSync,writeFileSync} from 'node:fs'
const base=new URL('../views/gr/',import.meta.url)
const {cos,sin,PI}=Math,vec=(...a)=>new T.Vector3(...a),step=T.MathUtils.smoothstep
let seed=407211
const U=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296),j=r=>(2*U()-1)*r
const locks=[]
function lock(layer,n,w,p,depth=5){
 locks.push({layer,name:layer+' '+n,width:w,depth,points:p.map(row=>row.map(x=>+x.toFixed(3)))})
}
// 后颈底层贴着乳突后方，内层短于表层，向颈部内扣。
for(let n=0;n<22;n++){
 const a=1.24*(n/21*2-1),x=sin(a),z=cos(a)
 const dy=-91+19*Math.abs(x)**4+j(6)
 lock('后颈',n,19+j(2),[[57*x,52,-81*z-8],[76*x,32,-91*z-10],[79*x,5,-92*z-10],
    [75*x,-33,-84*z-13],[69*x,-54,-79*z-10],[55*x+j(4),dy,-61*z-6]],4)
}
// 发旋与后枕相互穿插，正后方呈细碎的束状收口。
for(let i=0;i<24;i++){
 const a=(i/23*2-1)*1.36,x=sin(a),z=cos(a),k=j(8)
 const h=7*sin(a*9)+j(5)
 lock('枕部',i,25+j(5),[[13+20*x,99,-46*z-11],[16+33*x,111+h,-67*z-17],
 [9+61*x,89+h,-94*z-13],[2+79*x,55,-101*z-17],[86*x-6,21+k,-101*z-17],
 [78*x+j(5),-11,-97*z-14],[71*x+j(4),-37+k,-90*z-11],[62*x+j(4),-72+h+17*x*x,-79*z-5]],8)
}
for(const side of [-1,1]){
 const l=(a,n,w,path,h=6)=>lock(a,(side>0?'左':'右')+n,w,path.map(([x,y,z])=>[x*side,y,z]),h)
 // 鬓角之外单独留出耳轮。
 for(let i=0;i<6;i++){
   const t=i/5
   l('鬓角',i,6+j(1.7),[[62,44,58-t*16],[74,28,57-t*18],[79,7,42-15*t],[75,-6,35-9*t],[72+j(2),-14-17*t+j(6),29-9*t]],2.5)
 }
 for(let i=0;i<10;i++){
   const t=i/9
   l('耳后',i,16,[[61,72,25-67*t],[75,50,30-84*t],[81,27,23-78*t],[80,17,-6-57*t],[76,-5,-27-43*t],[68,-31,-33-38*t],[59,-54-17*t+j(6),-41-39*t]],5)
 }
 for(let i=0;i<14;i++){
   const t=i/13,a=j(5),b=j(7)
   l('侧扫',i,20+j(4),[[37,65+t*29,77-64*t],[57,72+23*t,82-59*t],
   [76,58+34*t+a,66-62*t],[86,38+36*t+a,48-68*t],[91,25+29*t+b,23-60*t],[87,20+17*t,1-59*t],
   [80,15+7*t,-21-55*t],[71+j(4),-7-19*t+b,-39-46*t]],6)
 }
 // 偏分从额前右侧延伸至头顶，主发流与后枕有交叉，避免从颅顶向下放射。
 for(let i=0;i<18;i++){
   const t=i/17,a=j(7),b=j(9),part=-14+26*t+sin(t*7)*4
   const z=64-116*t,ht=116-24*((t-.54)*2)**2
   l('顶层',i,24+j(5),[[part*side,ht-3,z],[part*side+16,ht+14+a*.5,z+8],
   [38,ht+14+a*.7,z+14-14*t],[61,ht+1+b,z+10-25*t],
   [77-13*t,ht-17+b,z-3-15*t],[87-19*t,ht-43+a,z-18-20*t],
   [92-41*t,ht-69+b,z-39-12*t],[85-t*55,ht-90+j(7),z-57+6*t]],6)
 }
 for(let n=0;n<5;n++){
   const z=19-13*n
   l('发旋',n,18,[[7*side,100,z],[19*side,126,z-15],[22*side+18,129-3*n,z-18],[48,112-6*n,z-36],
   [64-n*6,77,z-56],[71-n*8,50,z-65],[62-7*n,11,z-69]],6)
 }
 // 额角与鬓角之间细短的侧层。
 for(let n=0;n<7;n++){
   const u=n/6
   l('额角',n,13+j(3),[[37,64,84],[57,77+15*u,86-12*u],[74,60+10*u,76-21*u],
   [82,29+12*u,51-18*u],[81,11+14*u+j(7),36-17*u],[76+j(5),-9+u*24+j(7),30-15*u]],4)
 }
}
// 单独设计刘海。每行分别指定起根、拱起、束腹、束梢的位置和厚度。
const fringe=[
 [-25,-51,-63,-67,-9,13,0],[-21,-45,-51,-58,10,19,5],[-24,-37,-43,-31,11,17,-2],
 [-12,-22,-38,-45,17,18,3],[-12,-32,-37,-21,14,11,-6],[-16,-27,-43,-69,-13,14,9],
 [-21,-26,-29,-15,13,6,-5],[-14,-22,-32,-35,4,6,6],[-26,-36,-60,-71,-14,9,-4],
 [-12,15,27,36,11,19,7],[-10,28,39,47,6,19,4],[-5,37,57,64,-7,18,-3],
 [-17,12,18,-3,1,10,4],[-10,9,25,11,8,10,-4],[-10,26,29,36,8,16,9],
 [-12,27,46,66,-8,21,10],[-8,23,47,57,19,12,5],[-14,0,7,-1,1,5.4,2],
 [-4,22,57,69,-14,11,-7],[-15,3,28,30,18,9,3],[-4,37,45,40,10,7,3],
 [-15,2,17,13,12,8,-8],[-13,21,36,31,12,6,13],[-17,-7,13,-5,4,3,-1]]
function frontZ(x){return 118-51*(Math.abs(x)/72)**2.35}
fringe.forEach(([root,arch,belly,X,Y,w,a],i)=>{
 const x=belly,side=arch<0?-1:1
 const b=(arch+belly)/2+side*3
 lock('刘海',i,w,[[root,87+a,53-j(9)],[(root+arch)/2,107+a,78-7*Math.abs(x)/60],
 [arch,107+a,frontZ(arch)-11],[b,86+a,frontZ(b)+6],
 [x,55+a*.8,frontZ(x)+5+j(5)],[(x+X)*.5+side*j(4),30+.48*a,frontZ((x+X)*.5)+3+j(4)],[X,Y,frontZ(X)-4+j(3)]],w>11?5:2.5)
})
// 自发际线微弯向两侧藏入侧束。上方留出偏分的真实层次。
for(let i=0;i<17;i++){
 const t=i/16*2-1,x=t*56,sg=x<-11?-1:1
 lock('发根',i,16,[[x*.66,92,58],[x*.82,94,87-10*t*t],[x,82,102-25*t*t],
 [x*1.02,67,112-28*t*t],[x+sg*6,62-21*t*t+j(4),109-20*t*t],[x+sg*18,55-30*t*t+j(7),107-39*t*t]],4)
}
for(const s of [-1,1]){
 for(let i=0;i<9;i++){
  const u=i/8,y=82-58*u+j(6),z=24-38*u+j(16)
  lock('翘发',s*i,5+j(2),[[s*52,y+7,z+6],[s*73,y+9,z+14],[s*85,y,z+7],[s*95,y-13,z-2],[s*(102+j(5)),y-10+j(8),z-16]],4)
 }
 for(let i=0;i<8;i++){
   const u=i/7,y=55-29*u+j(4)
   lock('过耳',s*i,14+j(4),[[s*54,74,76-37*u],[s*74,y+14,74-31*u],
    [s*86,y-4,52-19*u],[s*91,y-12,29-20*u],[s*90,y-15,0-16*u],[s*86,y-10+j(6),-23-15*u]],5)
 }
}
// 从前额偏分跨入颞部的柔弯长束。将薄层叠在主发流上，露出局部高光。
for(const side of [-1,1]){
 for(let i=0;i<11;i++){
  const u=i/10,a=j(5),b=j(6),y=82-54*u
  lock('额侧扫',i,14+j(4),[[-11,85+a,62-13*u],[-12+side*23,121-18*u+a,83-6*u],
   [side*47,113-31*u+b,88-3*u],[side*75,96-53*u+b,68+4*u],
   [side*(87+j(4)),y-14+a,45],[side*(92+j(2)),y-20,20],[side*(91+j(6)),y-12+b,-10]],7)
 }
 for(let i=0;i<6;i++){
   const t=i/5,x=side*(65+5*t),a=j(5)
   lock('鬓角',i+8,8+j(4),[[side*56,54,68],[side*73,48,62-t*13],[side*80,21,43+14*t],[side*79,2+a,28+24*t],[x+side*4,-22+25*t+j(6),18+30*t]],3)
 }
}
for(let i=0;i<15;i++){
 const t=i/14,a=t*2-1,x=62*a,b=j(10)
 lock('交错',i,16+j(5),[[12+x*.29,97,-49],[4+x*.63,107+b,-79+12*a*a],
   [x*.89,87+b,-103+31*a*a],[x+9,46+b,-115+30*a*a],[x+15,13,-113+29*a*a],
   [x+10,-7+j(5),-107+33*a*a],[x*.8+j(6),-43+j(9),-98+26*a*a]],6)
}
for(const s of [-1,1]){
 for(let n=0;n<6;n++){
   const z=36-12*n,h=100-13*n+j(5)
   lock('飞翘',n,6+j(2),[[s*60,h-15,z+15],[s*74,h+6,z+11],[s*85,h,z+6],[s*(96+j(6)),h-9,z],[s*(99+j(4)),h-7+j(4),z-10]],2.1)
 }
 for(let n=0;n<4;n++){
   const u=n/3
   lock('转折',n,11+j(3),[[s*49,49,65],[s*62,57,83-11*u],[s*77,33,76-9*u],
     [s*78,13,58-13*u],[s*79,1,48-18*u],[s*74,-13-15*u+j(4),44-22*u]],3)
 }
}
// 引导线自身收进枕骨圆弧，使读回的 Blender 曲线保留相同外轮廓。
for(const g of locks){
 for(const p of g.points){
  const [x,y,z]=p
  if(z<0){
   const f=Math.hypot(x/89,z/114,Math.max(0,y-24)/114)
   const k=.86*Math.max(0,1-1.018/Math.max(.01,f))
   p[0]-=k*x;p[2]-=k*z;p[1]-=k*Math.max(0,y-24)
  }
  if(g.layer==='顶层'||g.layer==='发旋')p[1]+=3.75*Math.sin((z+26)*.057)
  p[0]-=step(y,53,117)*4
  if(g.layer==='刘海')p[1]-=4.2*(1-step(y,7,50))
  if(g.layer==='后颈')p[0]+=4.5*Math.sin(y*.066)
  if(g.layer==='鬓角')p[2]+=3
 }
}
// 几束表层弧线打破垂直刘海，靠近偏分的小发束沿额头弯回。
for(const s of [-1,1]){
 for(let i=0;i<8;i++){
   const t=i/7,dx=s===1?0:-3,u=12*t
   lock('卷束',(s>0?'左':'右')+i,11+j(4),[[-15,96,46],[-13+s*12,117+j(6),75-20*t],
    [s*(19+18*t)+dx,120-16*t+j(5),91+7*t],[s*(40+19*t),101-32*t,110-12*t],
    [s*(60+8*t),70-40*t,96-10*t],[s*(79-18*t),46-33*t+j(5),73+11*t],
    [s*(91-35*t),27-25*t+j(6),45+42*t]],5)
 }
 for(let n=0;n<9;n++){
   const a=j(4),t=n/8
   lock('过耳',n+15,9+j(3),[[s*63,51,48-20*t],[s*86,38+j(6),40-34*t],
   [s*90,26-8*t+a,25-22*t],[s*91,15-8*t+a,10-25*t],
   [s*(85+j(4)),9-8*t+a,-8-24*t],[s*(77+j(3)),9-21*t+j(7),-29-32*t]],4)
 }
}
// 从偏分旋入顶层。一侧保留短翻卷，另一侧的长束顺着额角扫下。
for(const side of [-1,1]){
 for(let i=0;i<8;i++){
   const t=i/7,sg=side,off=j(5)
   const top=side===1?131:124
   lock('偏分',i,13+j(3),[[-10,82,59],[-10+sg*6,110+j(4),82-37*t],
    [-14+sg*24,top+off,78-38*t],[-15+sg*46,top-13-9*t,82-31*t],
    [(side>0?57:-74)+j(5),92-27*t,88-35*t],
    [sg*79,68-26*t,65-39*t],[sg*93,39-12*t,30-41*t]],5)
 }
}
for(const g of locks){
 const side=Math.sign(g.points.at(-1)[0])
 for(const p of g.points){
   const [x,y,z]=p
   if(g.layer==='刘海'&&side<0){p[0]-=5.8*step(x,-51,-24)*step(y,88,40);p[1]+=3.3*step(y,85,41)}
   if(g.layer==='发根')p[1]+=3.6*step(x,-40,-21)*(1-step(x,0,34))
   if(g.layer==='飞翘')p[0]*=.966
   if(g.layer==='后颈')p[1]-=4*step(y,0,-77)
   if(g.layer==='过耳'&&y<24)p[1]+=2.8*Math.sin(z*.3)
   if(y>101&&g.layer!=='偏分')p[1]-=Math.max(0,y-110)*.12
 }
}
// 只读人体静息点和 Head-B 修形，射到真实头皮。取最外层交点，跳过耳缘和面部内层。
const array=(name,C=Float32Array)=>{
 const b=readFileSync(new URL(name,base))
 return new C(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength))
}
let scalp
function anchor(){
 const g=array('../g1/G1.bin'),f=array('../g1/faces.bin',Uint32Array),ix=array('index.bin',Uint32Array),fit=array('moves.bin')
 const p=Array.from({length:g.length/30},(_,i)=>vec().fromArray(g,i*3).multiplyScalar(1000).sub(vec(0,1733,0)))
 for(let i=0;i<ix.length;i++)p[ix[i]].addScaledVector(vec().fromArray(fit,i*3),1000)
 const tri=[]
 for(let i=0;i<f.length;i+=3){
   const a=p[f[i]],b=p[f[i+1]],c=p[f[i+2]]
   if(Math.min(a.y,b.y,c.y)>-38&&!(Math.abs(a.x)>73&&a.y<13&&a.z<8))tri.push([a,b,c])
 }
 const center=vec(0,24,-.8),probe=vec(),ray=new T.Ray(center.clone()),gaps=[]
 function cast(from,dir){
   ray.origin.copy(from);ray.direction.copy(dir).normalize()
   let dist=0
   for(const [a,b,c] of tri)if(ray.intersectTriangle(a,b,c,false,probe))dist=Math.max(dist,from.distanceTo(probe))
   return dist
 }
 scalp=p=>{
   const d=cast(center,p.clone().sub(center))
   if(d<50)return p
   return ray.at(d+1.15,vec())
 }
 for(const g of locks){
   const start=vec(...g.points[0]),d=start.distanceTo(center)
   let dist=cast(center,start.clone().sub(center))
   if(dist<50)throw Error('发根未命中 '+g.name)
   gaps.push(d-dist)
   let base=ray.at(dist-1.5,vec())
   if(d<dist-2.5){
      const side=vec(...g.points[1]).sub(start)
      const onPath=cast(start,side)
      if(onPath>2&&onPath<side.length()*.82)base=ray.at(onPath-1.5,vec())
   }
   g.points[0]=base.toArray().map(x=>+x.toFixed(4))
 }
 return {before:[Math.min(...gaps),Math.max(...gaps)],outside:gaps.filter(a=>a>0).length,embed:1.5}
}
let roots=anchor()
if(process.argv.includes('--from-guides')){
 const edited=JSON.parse(readFileSync(new URL('guide-edited.json',base)))
 locks.splice(0,locks.length,...edited)
 roots={manual:true}
}
writeFileSync(new URL('guide.json',base),JSON.stringify(locks))
seed=400039
const P=[],C=[],UV=[],I=[],N=[]
function vertex(p,c,uv,n){
 P.push(p.x*.001,1.733+p.y*.001,p.z*.001)
 C.push(...c);UV.push(...uv);N.push(...n.toArray())
}
function quad(a,b,c,d){I.push(a,b,c,c,b,d)}
// 按手绘的头皮上下边界建立深色覆盖层，不从任何发型取样。
const L=84,H=17
for(let i=0;i<=L;i++){
 const a=2*PI*i/L,x=sin(a),z=cos(a)
 const low=29+33*step(z,.11,.94)-86*step(-z,.22,.96)+2.5*sin(13*a)
 for(let r=0;r<=H;r++){
   const t=r/H
   const h=low+(120-low)*(.998-.998*(1-t)**1.4)
   const k=Math.sqrt(Math.max(.002,1-((h-25)/(h>25?95.5:160))**2))
   const sx=x*76.6*k,sz=z*(z>0?110:94)*k
   const n=vec(sx,h-25,sz*.77).normalize()
   const q=vec(sx,h,sz)
   if(h>12)q.lerp(scalp(q),step(h,12,40))
   vertex(q,[.009,.0078,.008],[.035+.013*sin(a),.44+.16*t],n)
   if(i&&r){const j=P.length/3-1;quad(j-H-2,j-1,j-H-1,j)}
 }
}
// 用三角扇闭合颅顶。切线同时沿环形 UV 变化，不在极点重复一圈顶点。
const apex=P.length/3
vertex(scalp(vec(0,120.3,0)),[.009,.0078,.008],[.035,.64],vec(0,1,0))
for(let i=0;i<L;i++)I.push(apex,i*(H+1)+H,(i+1)*(H+1)+H)
const cap=I.length/3
const lines=[]
let cards=0
for(const lock of locks){
 const {points,width,depth,layer}=lock
 const curve=new T.CatmullRomCurve3(points.map(a=>vec(...a)))
 const front=['刘海','卷束'].includes(layer),short=layer==='鬓角'||layer==='额角'||layer==='发根'
 const inner=['耳后','后颈','发根'].includes(layer)
 const steps=short?11:front?22:17
 const wisps=layer==='飞翘'?3:layer==='卷束'?5:front?8:inner?4:layer==='翘发'?4:6
 lines.push(points)
 for(let i=0;i<wisps;i++){
   const outer=i>2,fly=i===wisps-1&&!inner&&!short
   const col=fly?15:layer==='飞翘'?9+Math.floor(5*U()):layer==='翘发'?10+Math.floor(5*U()):(outer?9:!i?0:5)+Math.floor((outer?6:!i?5:4)*U())
   const w=width*(fly?.24:i===0?1.28:outer?.18+.19*U():.69)
   const shift=i===0?0:i===1?-.22:i===2?.20:j(.54)
   const phase=U()*PI*2
   const level=i===0?-.47:i<3?.12+j(.18):fly?1.11:.42+.38*U()
   const tip=(i===0?.981:fly?1.052:1.015)+j(.062)
   const first=P.length/3
   const tint=(inner?.54:1)*(1+j(.37))*(outer?1.52:1)
   const cold=j(.13)
   let prev
   for(let j0=0;j0<=steps;j0++){
    const t=j0/steps,u=t*tip,f=sin(PI*t),q=Math.min(1,u)
    const p=curve.getPoint(q),tan=curve.getTangent(q)
    if(u>1)p.addScaledVector(tan,(u-1)*curve.getLength())
    const normal=vec(p.x*1.28,p.y-20,p.z*.87).normalize()
    let wide=tan.clone().cross(normal).normalize()
    if(prev){
      if(prev.dot(wide)<0)wide.negate()
      wide=prev.addScaledVector(tan,-tan.dot(prev)).normalize().lerp(wide,.29).normalize()
    }
    prev=wide.clone()
    const lift=wide.clone().cross(tan).normalize()
    if(lift.dot(normal)<0)lift.negate()
    const emerge=step(t,0,.2)
    const taper=(.06+.94*emerge)*(1-(outer?.75:.96)*step(t,front?.29:.39,1))
    const curl=sin(6*t+phase)*t
    const wave=emerge*(shift*(.61+.49*f-.19*t)+curl*(outer?.27:.104))
    for(const k of [-1,0,1]){
       const pt=p.clone().addScaledVector(wide,(width*wave+k*w*.56*taper))
       pt.addScaledVector(lift,depth*emerge*(level*(.43+.6*f)+.27*(1-k*k)*taper+curl*.18))
       // 耳轮附近顺耳后向内收束，避免整片压耳。
       let a=Math.abs(pt.x)
       const ear=step(a,62,78)*step(pt.z,-51,-21)*(1-step(pt.z,2,24))*(1-step(pt.y,-7,29))
       pt.x-=Math.sign(pt.x)*ear*Math.max(0,a-65)
       // 后枕轮廓沿横截面收束，防止过顶束从斜后方挑出。两鬓留出不等长碎发。
       if(pt.z<0&&layer!=='飞翘'){
         const limit=.994+.073*step(pt.y,-33,25)-.118*step(pt.y,43,96)
         const r=Math.hypot(pt.x/88,pt.z/111)
         const f=layer==='翘发'?1:1-.86*Math.max(0,1-limit/Math.max(.001,r))
         pt.x*=f;pt.z*=f
       }
       if(pt.z>72&&pt.y<85&&front){
         const sway=sin(PI*t*1.4-.5)
         pt.x+=sway*(i<3?2:4)*sin(phase)*step(pt.y,0,42)
       }
       pt.z+=6*step(-pt.z,55,100)*step(-pt.y,10,70)
       pt.x*=1-.04*emerge
       pt.y-=step(pt.y,85,139)*3.1*emerge
       pt.lerp(p,.96*(1-emerge))
       const light=tint*(.44+.54*f+.15*t+.087*sin(t*13+phase))*(1-.26*k*k)
       const color=[.022*(1-cold)*light,.0202*light,.0207*(1+cold)*light]
       const n=normal.clone().lerp(lift,.31).addScaledVector(wide,k*.39).addScaledVector(tan,-.18*curl).normalize()
       vertex(pt,color,[(col+.5+.472*k)/16,1-.995*t],n)
       if(k>=0&&j0){const b=P.length/3-1;quad(b-4,b-1,b-3,b)}
    }
   }
   cards++
 }
}
const geo=new T.BufferGeometry()
geo.setAttribute('position',new T.Float32BufferAttribute(P,3));geo.setIndex(I)
geo.setAttribute('normal',new T.Float32BufferAttribute(N,3));geo.setAttribute('uv',new T.Float32BufferAttribute(UV,2))
// 让两面发片朝向与其顶点法线一致，避免翻转高光。
const A=vec(),B=vec(),D=vec()
for(let j0=0;j0<I.length;j0+=3){
 const [a,b,c]=I.slice(j0,j0+3)
 A.fromArray(P,3*a);B.fromArray(P,3*b).sub(A);D.fromArray(P,3*c).sub(A)
 if(B.cross(D).dot(A.fromArray(N,3*a))<0){I[j0+1]=c;I[j0+2]=b}
}
geo.setIndex(I);geo.computeTangents()
const raw={position:new Float32Array(P),index:new Uint32Array(I),color:new Float32Array(C),uv:new Float32Array(UV),normal:new Float32Array(N),tangent:geo.attributes.tangent.array}
const fields={}
for(const [k,a] of Object.entries(raw)){
 if(!a.every(Number.isFinite))throw Error('异常发片数据 '+k)
 fields[k]=a.length
}
const manifest={fields,cap,roots,cards,vertices:P.length/3,triangles:I.length/3,guides:locks.length}
writeFileSync(new URL('hair.bin',base),Buffer.concat(Object.values(raw).map(a=>Buffer.from(a.buffer))))
writeFileSync(new URL('hair.json',base),JSON.stringify(manifest));console.log(manifest)
