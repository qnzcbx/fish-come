import * as T from 'three'
const {sin,cos,PI}=Math
const v=(x,y,z)=>new T.Vector3(x,y,z)
const smooth=T.MathUtils.smoothstep
// 本地研究预览。输入是工作室导线测量值和原创发束尺寸，发片与透明图集在此独立生成。
// 官方的 Game Hair 包经应用内确认后单独验证。此处不读取毛发存档中的底层二进制数据。
export async function shortHair(body){
 const base='/experiments/character-deformation/views/g1/'
 const data=await fetch(base+'guides.json',{cache:'no-store'}).then(x=>x.json())
 const world=new T.Matrix4().fromArray(data.matrix)
 const pivot=v(0,1.61,.01)
 const positions=[],colors=[],uv=[],indices=[]
 let seed=55294
 const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
 const noise=()=>2*rand()-1
 // 八列透明度图集。根部紧密，越靠末梢越有长短差和分叉。
 const image=document.createElement('canvas')
 image.width=1024;image.height=512
 const ctx=image.getContext('2d')
 for(let col=0;col<8;col++){
   for(let i=0;i<(col<4?475:125);i++){
     const x=noise(),a=rand()*2*PI,dx=noise()*9
     const lum=110+Math.round(143*rand())
     const length=.835+.165*rand()-.054*x*x
     ctx.strokeStyle='rgb('+[lum,lum,lum].join(',')+')'
     ctx.lineWidth=(col<4?1.66:1.09)*(.54+.85*rand())
     ctx.beginPath()
     for(let j=0;j<=36;j++){
       const t=j/36,q=t*length
       const X=col*128+64+49*x*(1-.24*t)+dx*t+2.6*sin(6*t+a)+sin(21*t+a)*t
       if(j===0)ctx.moveTo(X,0);else ctx.lineTo(X,q*512)
     }
     ctx.stroke()
   }
 }
 const map=new T.CanvasTexture(image);map.colorSpace=T.NoColorSpace;map.anisotropy=4
 const origin=pivot.clone().applyMatrix4(world)
 const shell=new T.Vector3(1.3,1,1)
 for(const lock of data.locks){
   const path=lock.points.map(x=>v(...x).multiplyScalar(.001).add(pivot).applyMatrix4(world))
   const line=new T.CatmullRomCurve3(path)
   const short=/鬓角|额角碎发/.test(lock.name)
   const fringe=/前额|额角碎发/.test(lock.name)
   const size=lock.width*.001,depth=lock.depth*.001
   for(let layer=0;layer<7;layer++){
     const fine=layer>2
     const crown=/发旋|顶层波浪|中缝打底/.test(lock.name)
     const w=(layer===0?(crown?1.9:1.49):layer<3?.86:.24+.32*rand())*size
     const offset=layer===0?0:layer===1?-.28:layer===2?.28:.53*noise()
     const wiggle=rand()*6
     const elev=layer===0?-.26:layer===1?.018:layer===2?.22:.36+.48*rand()
     const col=(fine?4:0)+Math.floor(4*rand())
     const tone=(.75+.49*rand())*(fine?1.68:1)
     const steps=short?11:16
     const top=(fringe?.979:1.014)+.64*noise()*lock.stagger*.001/Math.max(.065,line.getLength())
     const begin=positions.length/3
     let across
     for(let j=0;j<=steps;j++){
       const t=j/steps,b=t*top,u=Math.min(1,b)
       const P=line.getPoint(u),Tg=line.getTangent(u)
       if(b>1)P.addScaledVector(Tg,line.getLength()*(b-1))
       const normal=P.clone().sub(origin).multiply(shell).normalize()
       const next=Tg.clone().cross(normal).normalize()
       if(!across)across=next
       else{
         if(next.dot(across)<0)next.negate()
         across.addScaledVector(Tg,-across.dot(Tg)).normalize().lerp(next,.46).normalize()
       }
       const H=across.clone().cross(Tg).normalize()
       if(H.dot(normal)<0)H.negate()
       const f=sin(PI*t),drift=t*t*sin(wiggle+5*t)
       const swell=.64+.38*sin(t*PI)
       const taper=(.59+.41*smooth(t,0,.3))*(1-(fine?.65:.86)*smooth(t,fringe?.5:.62,1))
       for(let k=0;k<3;k++){
         const q=k-1
         const pt=P.clone().addScaledVector(across,size*(offset*swell+.11*drift)+q*w*.57*taper)
           .addScaledVector(H,depth*((elev+.10*cos(wiggle+7*t))*swell+.26*taper*(1-q*q)))
         // 在鬓角与耳后留空间，发梢不进入耳廓。
         if(crown&&layer===0){
           // 深层发束沿分缝交错，避免低头时从发根之间看到背景。
           pt.x-=Math.sign(pt.x)*.0045*(1-smooth(t,.1,.43))
           pt.y+=.005*sin(PI*Math.min(1,3*t))
         }
         const a=Math.abs(pt.x),z=pt.z,y=pt.y
         const ear=smooth(a,.061,.075)*smooth(z,-.043,-.024)*(1-smooth(z,.002,.017))*(1-smooth(y,1.732,1.749))
         pt.x-=Math.sign(pt.x)*ear*Math.max(0,a-.064)
         const back=smooth(-pt.z,.036,.072)*(1-smooth(pt.y,1.626,1.694))
         pt.z+=.008*back
         pt.y+=back*.003
         const bright=(.43+.48*f+.21*sin(wiggle+7*t))*tone*(1-.29*Math.abs(q))
         positions.push(...pt.toArray())
         colors.push(.0245*bright,.0215*bright,.023*bright)
         uv.push((col+.5+q*.467)/8,1-t*.985)
         if(j&&k){
           const i=begin+j*3+k
           indices.push(i-4,i-1,i-3,i-3,i-1,i)
         }
       }
     }
   }
 }
 // 头皮内层沿本人头型收口，分缝下方不透出背景。耳廓及额头不参与。
 const g=body.geometry,skin=g.attributes.position,lookup=new Map()
 const roots=i=>{
   if(lookup.has(i))return lookup.get(i)
   const x=skin.getX(i),z=skin.getZ(i),y=skin.getY(i)
   const boundary=1.75+.052*smooth(z,.014,.094)-.092*smooth(-z,.026,.071)+.002*sin(350*x)
   if(y<boundary||Math.abs(x)>.079&&z>-.03)return -1
   const j=positions.length/3
   const crown=smooth(y,1.792,1.84)*(1-smooth(Math.abs(z+.019),.038,.097))
   positions.push(x*(1.078+crown*.037),y+.005+.009*smooth(y,1.79,1.841)+.004*crown,z*1.07)
   // 头皮沿横向与前后方向展开。单点 UV 会令各向异性高光的切线退化。
   colors.push(.011,.009,.012);uv.push(.0625+x*.32,.59+z*1.47)
   lookup.set(i,j)
   return j
 }
 for(let i=0;i<g.index.count;i+=3){
   const a=roots(g.index.array[i]);if(a<0)continue
   const b=roots(g.index.array[i+1]),c=roots(g.index.array[i+2])
   if(b>=0&&c>=0)indices.push(a,b,c)
 }
 const geometry=new T.BufferGeometry()
 for(const [name,array,components] of [['position',positions,3],['color',colors,3],['uv',uv,2]])geometry.setAttribute(name,new T.Float32BufferAttribute(array,components))
 geometry.setIndex(indices);geometry.computeVertexNormals()
 const material=new T.MeshPhysicalMaterial({map,vertexColors:true,roughness:.56,anisotropy:.56,anisotropyRotation:PI/2,specularIntensity:.34,side:T.DoubleSide,alphaTest:.24})
 const obj=new T.Mesh(geometry,material)
 obj.name='G1 · 短发 · 原生导线的独立发片预览'
 return obj
}
