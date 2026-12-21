import * as T from 'three'
import {install} from './fiber.mjs'
import {createStudio} from '../g1/studio.mjs'
import {recipe,pose} from './motion.mjs'
const V=(...a)=>new T.Vector3(...a),rad=T.MathUtils.degToRad
const path='/experiments/character-deformation/views/'
const file=async rel=>{const r=await fetch(path+rel);if(!r.ok)throw Error('缺少本机研究输入 '+rel);return r}
const bin=async(rel,C=Float32Array)=>new C(await (await file(rel)).arrayBuffer())
const json=async rel=>(await file(rel)).json()
const mat=(o={})=>new T.MeshStandardMaterial(o)
const white=mat({color:0xd6d2cd,roughness:.78,side:T.DoubleSide})
const normals=new T.MeshNormalMaterial({side:T.DoubleSide})
const edge=new T.MeshBasicMaterial({wireframe:true,color:0x25413d,side:T.DoubleSide})
const dark=new T.MeshBasicMaterial({color:0x1d2227,side:T.DoubleSide})
const plain=new T.MeshBasicMaterial({color:0x99918a})
export const lights={
 '参考柔光':[1.16,[-.37,2.07,5,1.17,0xfff9f7],[-3,4,2,1.54,0xfff6ef],[3,1,2,.72,0xf1f5ff],[1,2,-4,1.3,0xfff6ee],0xdcdcdb],
 '柔光棚':[1.41,[-3,4,5,1.55,0xfff7ee],[3,1,2,.6,0xf1f5ff],[-1.7,1.1,5,.47,0xfffbef],[1,2,-4,1.16,0xfff6e9],0xdbdcdb],
 '结构光':[.82,[-3,4,2,2.56,0xffffff],[3,2,-1,1.24,0xffffff],0xadaeaf],
 '左侧光':[.87,[5,2,1,2.7,0xfff4ed],[-4,1,2,.5,0xdceaff],0xb9babe],
 '右侧光':[.87,[-5,2,1,2.7,0xfff4ed],[4,1,2,.5,0xdceaff],0xb9babe],
 '窗边日光':[1.13,[-3,3,2,2.4,0xe6f2ff],[4,1,-1,1.15,0xffebc4],0xc5cdcf],
 '室内暖灯':[.84,[2,3,4,2.16,0xffc894],[-3,0,1,.69,0xffdebe],[-3,4,-3,.83,0xa2b5d4],0x8e7e73],
 '户外阴天':[1.96,[-1,6,3,1.36,0xdfeafa],[2,2,-3,.69,0xe1f1ff],0xc9d2d7],
 '傍晚逆光':[.86,[2,2,-4,4.15,0xffcb90],[-3,2,3,.89,0xdceafa],0xb09a8d]
}
export const views={'正面':[0,0],'左前 45°':[45,0],'左侧':[90,0],'右前 45°':[-45,0],'右侧':[-90,0],'背面':[180,0],'正上方':[0,89.98],'前上方':[18,23],'后上方':[145,26],'轻仰视':[0,-13],'轻俯视':[0,13]}
export const parts={'头部':[0,1.705,.009,.405],'单眼微距':[.03345,1.735,.091,.061],'眼睛':[0,1.733,.09,.141],'鼻唇':[0,1.684,.093,.128],'耳朵':[.075,1.71,-.014,.136],'刘海':[0,1.784,.066,.242],'发顶':[0,1.759,-.006,.307],'半身':[0,1.504,0,.813],'全身':[0,.941,0,2.01]}
export const init={view:'正面',part:'头部',style:'完整材质',light:'参考柔光',preset:0,hair:true,brow:true,lash:true,eyes:true,skin:true,fit:true,linked:true,express:true,body:'stand',design:'新版',set:'all',ref:'40a',zoom:1}
function illumination(scene,name){
 const [fill,...keys]=lights[name]
 scene.background=new T.Color(keys.pop())
 const hemi=new T.HemisphereLight(0xfafaff,0xffeadd,fill)
 scene.add(hemi)
 for(const [x,y,z,p,c] of keys){
    const l=new T.DirectionalLight(c,p);l.position.set(x,y,z);scene.add(l)
 }
}
function pupil(inset=false){
 const m=mat({vertexColors:true,roughness:.19,side:T.DoubleSide})
 const orientation={value:new T.Matrix3()},shut={value:0}
 m.onBeforeCompile=shader=>{
    shader.uniforms.eyeRot=orientation;shader.uniforms.shut=shut
    shader.vertexShader='varying vec3 localEye; uniform mat3 eyeRot;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n localEye=eyeRot*position;')
    shader.fragmentShader='uniform float shut; varying vec3 localEye;\n'+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
    float corner=smoothstep(.0059,.012,abs(localEye.x));
    float lidShadow=smoothstep(-.0018,.0052,localEye.y+.002*corner+.008*shut);
    diffuseColor.rgb*=1.-.78*lidShadow;
    diffuseColor.rgb*=mix(vec3(1.),vec3(.42,.269,.217),corner);`)
    .replace('#include <opaque_fragment>',`// 以真实主灯和视向的半程向量近似柔光箱的角宽。眼睑遮挡也作用于反射。
    #if NUM_DIR_LIGHTS > 0
    vec3 H=normalize(directionalLights[0].direction+geometryViewDir);
    float coverage=1.-smoothstep(.003,.0052,localEye.y+.003*corner+.008*shut);
    float gloss=pow(max(dot(H,normal),0.),285.);
    outgoingLight-=reflectedLight.directSpecular*(1.-.015*coverage);
    outgoingLight+=gloss*directionalLights[0].color*vec3(.78,.86,.96)*coverage;
    #endif
    #include <opaque_fragment>`)
 }
 const compile=m.onBeforeCompile
 if(inset)m.onBeforeCompile=shader=>{
   compile(shader)
   shader.fragmentShader=shader.fragmentShader.replace('vec3(.42,.269,.217)','vec3(.72,.50,.456)').replace('.78*lidShadow','.62*lidShadow').replace('float corner=smoothstep(.0059,.012,abs(localEye.x));','float corner=smoothstep(.006,.0118,abs(localEye.x)); diffuseColor.rgb*=mix(vec3(1.),vec3(.89,.61,.55),smoothstep(.0089,.0114,abs(localEye.x)));').replace('gloss*directionalLights[0]','gloss*smoothstep(.006,.0074,length(localEye.xy))*directionalLights[0]')
 }
 m.customProgramCacheKey=()=>inset?'deep-b':'round-a'
 m.userData.orientation=orientation;m.userData.shut=shut
 return m
}
function coat(geo,eye){
 const m=mat({color:0x000000,roughness:.18,transparent:true,opacity:1,blending:T.AdditiveBlending,depthWrite:false})
 const state=eye.material.userData
 m.onBeforeCompile=s=>{
   s.uniforms.eyeRot=state.orientation;s.uniforms.shut=state.shut
   s.vertexShader='varying vec3 dome;uniform mat3 eyeRot;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n dome=eyeRot*position;')
   s.fragmentShader='uniform float shut; varying vec3 dome;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
    outgoingLight=vec3(0.);
    #if NUM_DIR_LIGHTS > 0
    vec3 h=normalize(directionalLights[0].direction+geometryViewDir);
    float r=max(dot(normal,h),0.);
    float mask=1.-smoothstep(.00265,.00483,dome.y+.008*shut);
    float lobe=.58*pow(r,670.)+.009*pow(r,96.);
    outgoingLight=mask*directionalLights[0].color*lobe*vec3(.86,.94,1.);
    #endif
    #include <opaque_fragment>`)
 }
 const cap=new T.Mesh(geo,m);cap.renderOrder=1;eye.add(cap)
 return cap
}
function skinMaterial(material,fine){
 const m=material.clone(),prev=material.onBeforeCompile
 m.onBeforeCompile=shader=>{
  prev(shader)
  shader.fragmentShader=shader.fragmentShader
   .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
    float headMask=smoothstep(1.529,1.619,original.y);
    vec3 grBase=skin.rgb;
    float pore=texture2D(normalMap,vNormalMapUv).r-.5;
    float marble=fract(sin(dot(floor(original*2800.),vec3(2.16,7.12,17.331)))*54221.62);
    grBase*=.963+.074*marble;
    grBase=mix(grBase,diffuseColor.rgb,.12);
    grBase*=1.+clamp(pore,-.16,.16)*.16;
    diffuseColor.rgb=mix(diffuseColor.rgb,grBase,headMask);
    `)
   .replace('#include <opaque_fragment>',`
    vec3 spec=reflectedLight.directSpecular;
    outgoingLight+=headMask*(spec/(1.+14.*spec)-spec);
    #include <opaque_fragment>`)
   .replace('normal=normalize(mix(beforeNormal,normal,detailMask*(1.-clay)));','normal=normalize(mix(beforeNormal,normal,detailMask*(1.-clay)*(1.-.36*headMask)));')
   .replace('roughnessFactor=mix(roughnessFactor,.81,clay);',`
    float lip=1.-smoothstep(.008,.015,length(vec2(original.x*.42,original.y-1.661)));
    roughnessFactor=mix(roughnessFactor,clamp(.54-.12*lip+pore*.54,.37,.76),headMask);
   `)
 }
 if(fine){
   const setup=m.onBeforeCompile
   m.onBeforeCompile=s=>{
     setup(s)
     s.vertexShader='attribute float roughZone; varying float zone;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n zone=roughZone;')
     s.fragmentShader='varying float zone;\n'+s.fragmentShader.replace('.54-.12*lip+pore*.54,.37,.76','zone+pore*.42,.207,.75')
   }
 }
 m.customProgramCacheKey=()=>fine?'skin-b':'grSkin' 
 return m
}
// 视图中的网格均为已三角化的连续浮点数组。按 Three.js 相同的顶点顺序累加面积法线，减少逐帧对象操作。
function recompute(g){
 const p=g.attributes.position.array,f=g.index?.array
 if(!f||!g.attributes.normal){g.computeVertexNormals();return}
 const n=g.attributes.normal.array
 n.fill(0)
 for(let k=0;k<f.length;k+=3){
   const a=3*f[k],b=3*f[k+1],c=3*f[k+2]
   const x=p[c]-p[b],y=p[c+1]-p[b+1],z=p[c+2]-p[b+2]
   const u=p[a]-p[b],v=p[a+1]-p[b+1],w=p[a+2]-p[b+2]
   const i=y*w-z*v,j=z*u-x*w,l=x*v-y*u
   n[a]+=i;n[a+1]+=j;n[a+2]+=l
   n[b]+=i;n[b+1]+=j;n[b+2]+=l
   n[c]+=i;n[c+1]+=j;n[c+2]+=l
 }
 for(let k=0;k<n.length;k+=3){
   const x=n[k],y=n[k+1],z=n[k+2],m=1/(Math.sqrt(x*x+y*y+z*z)||1)
   n[k]=x*m;n[k+1]=y*m;n[k+2]=z*m
 }
 g.attributes.normal.needsUpdate=true
}
async function piece(name,fields,path,trial,inset=false){
 const raw=await (await file(path+name+'.bin')).arrayBuffer(),geo=new T.BufferGeometry(),shapes={}
 let at=0
 for(const [k,n] of Object.entries(fields)){
    const a=k==='index'?new Uint32Array(raw,at,n):new Float32Array(raw,at,n)
    if(k==='index')geo.setIndex(new T.BufferAttribute(a,1))
    else if(['position','uv','color'].includes(k))geo.setAttribute(k,new T.BufferAttribute(a,k==='uv'?2:3))
    else shapes[k]=a
    at+=4*n
 }
 if(name==='lashes'&&trial)Object.assign(shapes,trial)
 const mm=name.startsWith('eye')?pupil(inset):mat({side:T.DoubleSide,vertexColors:true,roughness:.84})
 const o=new T.Mesh(geo,mm);o.name=name;o.frustumCulled=false
 if(name.startsWith('eye')){
   const side=name==='eyeL'?1:-1
   o.position.set(side*.03345,1.73294,.08091)
   geo.translate(-o.position.x,-o.position.y,-o.position.z)
 }
 geo.computeVertexNormals()
 const pos=geo.attributes.position,base=pos.array.slice()
 o.userData.change=weights=>{
   pos.array.set(base)
   for(const [k,w] of Object.entries(weights)){
     if(!w||!shapes[k])continue
     const d=shapes[k]
     for(let i=0;i<d.length;i++)pos.array[i]+=w*d[i]
   }
   pos.needsUpdate=true;recompute(geo)
 }
 return o
}
function seen(o,mat0,state){
 if(!o.visible)return
 const k=state.style
 if(k==='统一白模'||state.light==='结构光')o.material=white
 else if(k==='线框')o.material=edge
 else if(k==='法线')o.material=normals
 else if(k==='轮廓')o.material=dark
 else if(k==='无光底色'){
  if(!o.userData.flat){
   const m=new T.MeshBasicMaterial({vertexColors:mat0.vertexColors,map:mat0.map,side:T.DoubleSide,alphaTest:mat0.alphaTest,color:mat0.color})
   if(o.geometry.attributes.region){
    m.vertexColors=false;m.map=null
    m.onBeforeCompile=s=>{
     s.vertexShader='attribute vec4 region;varying vec3 unlitSkin;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nunlitSkin=region.rgb;')
     s.fragmentShader='varying vec3 unlitSkin;\n'+s.fragmentShader.replace('#include <color_fragment>','diffuseColor.rgb=unlitSkin;')
    }
    m.customProgramCacheKey=()=> 'grUnlit'
   }
   o.userData.flat=m
  }
  o.material=o.userData.flat
 }else o.material=mat0
}
export async function create(){
 const old=await createStudio(),base=old.models.G1
 const render=old.render
 base.show({...init,pose:'stand'})
 const trials=await bin('gr/trials.bin')
 const [pos,ix,imap,tri]=await Promise.all([bin('g1/G1.bin'),bin('gr/index.bin',Uint32Array),bin('g1/G1.uv.bin',Uint16Array),bin('g1/faces.bin',Uint32Array)])
 const neck=await bin('gr/neck.bin')
 const oldHair=base.style.children.find(o=>o.name.includes('短发'))
 const original=base.style.children.find(o=>o.isGroup).children
 const baselineDetails=await Promise.all(['brows','lashes'].map(k=>bin('gr/old-'+k+'.bin')))
 const kit=base.scene.children.find(o=>o.isMesh&&o.geometry.attributes.position.count===6491)
 const lens=new T.OrthographicCamera(-.2,.2,.2,-.2,.005,18),persp=new T.PerspectiveCamera(27,1,.005,18)
 const bodies={}
 for(const id of ['G1','A','GR']){
   const gr=id!=='G1',scene=new T.Scene(),group=new T.Group()
   const path=id==='GR'?'gr/':'G1.1-Head-A/views/gr/'
   const [config,raw,skin,unfold]=await Promise.all([json(path+'model.json'),bin(path+'moves.bin'),bin(path+'skin.bin'),bin(path+'lid-tint.bin')])
   const shapes={},m=ix.length*3,aux={},lash={}
   config.keys.forEach((n,i)=>shapes[n]=raw.subarray(m*i,m*(i+1)))
   if(id==='A'){
     const stride=m+config.pieces.lashes.position
     for(const [i,k] of ['Width','Height','Curve','Cover','Tilt'].entries()){
       shapes[k]=trials.subarray(i*stride,i*stride+m)
       lash[k]=trials.subarray(i*stride+m,(i+1)*stride)
     }
   }
   if(gr)for(const [key,fields] of Object.entries(config.pieces))aux[key]=await piece(key,fields,path,lash,!!config.caps)

   const caps=[]
   if(gr&&config.caps)for(const [key,fields] of Object.entries(config.caps)){
     const mesh=await piece(key,fields,path)
     mesh.material.dispose()
     caps.push(coat(mesh.geometry,aux['eye'+key.at(-1)]))
   }
   const body=base.mesh.clone();body.geometry=base.mesh.geometry.clone()
   if(gr){
     const a=body.geometry.attributes.region
     for(let i=0;i<imap.length;i++)a.array.set(skin.subarray(imap[i]*4,imap[i]*4+4),i*4)
     if(config.caps){
       const rough=await bin(path+'rough.bin')
       body.geometry.setAttribute('roughZone',new T.BufferAttribute(Float32Array.from(imap,i=>rough[i]),1))
     }
     a.needsUpdate=true;body.material=skinMaterial(base.mesh.material,!!config.caps)
   }
   const own=body.material
   const geo=new T.BufferGeometry()
   const size=base.meta.len,arr=new Float32Array(size)
   geo.setAttribute('position',new T.BufferAttribute(arr,3));geo.setIndex(new T.BufferAttribute(tri,1))
   const shorts=kit.clone();shorts.frustumCulled=false
   const parts=gr?Object.values(aux):original.map(o=>o.clone())
   if(!gr)for(const [index,raw] of baselineDetails.entries()){
     const ob=parts[index+2]
     ob.geometry=ob.geometry.clone()
     const attr=ob.geometry.attributes.position,source=attr.array.slice()
     const keys=['Blink','Up','Down','Smile','Focus','Lift','Ease']
     if(raw.length!==keys.length*source.length)throw Error('原生眉睫形态尺寸不一致')
     ob.userData.change=weights=>{
       attr.array.set(source)
       for(const [k,key] of keys.entries()){
         const weight=weights[key]
         if(weight)for(let i=0;i<source.length;i++)attr.array[i]+=weight*raw[k*source.length+i]
       }
       attr.needsUpdate=true
       recompute(ob.geometry)
     }
   }
   const list=parts.map(o=>o.material)
   const oldStyle=oldHair.clone()
   group.add(...parts,oldStyle);scene.add(body,group,shorts)
   const rest=pos.subarray(0,size)
   const same=new T.Matrix4(),R=new T.Matrix4(),combined=new T.Matrix4(),pivot=V(0,1.61299,-.01704)
   const point=V(),eyeR=new T.Euler()
   let prev='',light
   function update(s){
     if(light!==s.light){for(const o of [...scene.children])if(o.isLight)scene.remove(o);illumination(scene,s.light);light=s.light}
     const t=base.meta.poses[s.body],h=base.meta.names.indexOf('head')*12
     same.identity();if(t.m.length)same.set(...t.m.slice(h,h+12),0,0,0,1)
     const q=recipe(s.express?(s.input||pose(s.preset)):pose(0),gr&&s.fit,s.linked)
     const {pitch,yaw,tilt,weights,down,side,converge}=q
     if(id==='A'&&s.trial!=null&&s.fit){
       const f=1-weights.Blink
       Object.assign(weights,{Width:s.trial/10,Height:f*(s.Height||0),Curve:f*(s.Curve||0),Cover:f*(s.Cover||0),Tilt:s.Tilt||0})
     }
     const signature=JSON.stringify([q,s.body,s.noUp])
     if(signature!==prev){
       R.makeTranslation(...pivot).multiply(new T.Matrix4().makeRotationFromEuler(new T.Euler(rad(pitch),rad(yaw),rad(tilt),'YXZ'))).multiply(new T.Matrix4().makeTranslation(-pivot.x,-pivot.y,-pivot.z))
       combined.multiplyMatrices(same,R)
       group.matrixAutoUpdate=false;group.matrix.copy(combined);group.matrixWorldNeedsUpdate=true
       arr.set(pos.subarray(t.i*size,(t.i+1)*size))
       const active=[]
       for(const [key,w] of Object.entries(weights)){
         const a=shapes[gr?key:'old'+key]
         if(w&&a)active.push([a,w])
       }
       const change=combined.elements,ref=same.elements
       // 下巴随头骨整体运动，颈根使用源文件的多组蒙皮权重。
       if(pitch||yaw||tilt)for(let i=0;i<neck.length;i++){
         const w=neck[i],j=3*i
         if(w<1e-6)continue
         for(let l=0;l<3;l++)arr[j+l]+=w*((change[l]-ref[l])*rest[j]+(change[l+4]-ref[l+4])*rest[j+1]+
           (change[l+8]-ref[l+8])*rest[j+2]+change[l+12]-ref[l+12])
       }
       for(let i=0;i<ix.length;i++){
         const j=ix[i]*3,k=i*3
         let x=0,y=0,z=0
         for(let l=0;l<active.length;l++){const a=active[l][0],w=active[l][1];x+=a[k]*w;y+=a[k+1]*w;z+=a[k+2]*w}
         for(let l=0;l<3;l++)arr[j+l]+=change[l]*x+change[l+4]*y+change[l+8]*z
       }
       if(gr){
         const a=body.geometry.attributes.region
         const blink=Math.min(1,weights.Blink+weights.Down*.4)
         for(let i=0;i<imap.length;i++){
           const j=imap[i]
           if(rest[j*3+1]<1.69)continue
           for(let c=0;c<3;c++)a.array[4*i+c]=skin[4*j+c]+unfold[3*j+c]*blink
         }
         a.needsUpdate=true
       }
       recompute(geo)
       for(const key of ['position','normal']){
        const src=geo.attributes[key].array,dst=body.geometry.attributes[key]
        for(let i=0;i<imap.length;i++){
          const j=imap[i]*3;dst.array[i*3]=src[j];dst.array[i*3+1]=src[j+1];dst.array[i*3+2]=src[j+2]
        }
        dst.needsUpdate=true
       }
       parts.forEach((o,i)=>{
          if(i<2){
            const sign=o.position.x<0?-1:1
            o.rotation.set(rad(down)+(gr||s.noUp?0:-.075),rad(side-sign*(gr?converge:0)),0,'YXZ')
            if(gr){
              list[i].userData.orientation.value.setFromMatrix4(new T.Matrix4().makeRotationFromEuler(o.rotation))
              list[i].userData.shut.value=weights.Blink+.3*weights.Down-.17*weights.Up
            }
          }else o.userData.change(weights)
       })
       prev=signature
     }
     const only=['发型单独','头皮与发束'].includes(s.style)
     for(const cap of caps)cap.visible=s.eyes&&s.light!=='结构光'&&s.style==='完整材质'
     body.visible=shorts.visible=!only
     seen(body,s.skin?own:white,s)
     seen(shorts,kit.material,s)
     parts.forEach((o,i)=>{o.visible=!only&&(i<2||i===2&&s.brow||i===3&&s.lash);seen(o,i<2&&!s.eyes?white:list[i],s)})
     oldStyle.visible=!!(s.hair&&(!gr||s.design==='旧版'))
     seen(oldStyle,oldHair.material,s)
     if(group.userData.hair)group.userData.hair(s,seen)
   }
   bodies[id]={scene,body,group,update,parts,geo}
 }
 function draw(s,w,h,ids=['G1','GR'],camera=null){
   if(render.domElement.width!==w||render.domElement.height!==h)render.setSize(w,h,false)
   render.info.autoReset=false;render.info.reset()
   render.setScissorTest(false);render.clear();render.setScissorTest(true)
   base.show({pose:s.body,hair:true})
   const ww=w/ids.length
   const cam=camera||frame(s,ww/h)
   for(let i=0;i<ids.length;i++){
     const id=ids[i],test=id.startsWith('W')
     const b=bodies[test?'A':id]
     b.update(test?{...s,trial:id==='W'?s.width:Number(id.slice(1)),hair:false}:s)
     render.setViewport(i*ww,0,ww,h);render.setScissor(i*ww,0,ww,h)
     render.render(b.scene,cam)
   }
   render.setScissorTest(false)
   // 本页有实色背景。仅将覆盖采样写出的透明度复位，避免浏览器再次和页面白底混合。
   if(s.hair){
     const gl=render.getContext()
     gl.colorMask(false,false,false,true);gl.clear(gl.COLOR_BUFFER_BIT)
     gl.colorMask(true,true,true,true)
   }
 }
 function target(s){
   if(s.center)return V(...s.center)
   const [x,y,z]=parts[s.part]
   const t=V(x,y,z)
   if(s.part!=='全身'&&s.body!=='stand'){
     const a=base.meta.poses[s.body].j.head,b=base.meta.poses.stand.j.head;t.add(V(a[0]-b[0],a[1]-b[1],a[2]-b[2]))
   }
   return t
 }
 function frame(s,aspect){
   const t=target(s),[az,el]=s.angles||views[s.view],angle=s.perspective
   const span=(s.span||parts[s.part][3])/s.zoom*Math.max(1,1/aspect)
   const cam=angle?persp:lens,r=angle?span/(2*Math.tan(rad(cam.fov/2))):3
   cam.position.setFromSphericalCoords(r,rad(90-el),rad(az)).add(t);cam.lookAt(t)
   cam.zoom=1;cam.aspect=aspect;cam.left=-span*aspect/2;cam.right=span*aspect/2;cam.top=span/2;cam.bottom=-span/2
   cam.updateProjectionMatrix();return cam
 }
 if(!new URLSearchParams(location.search).has('qa')||new URLSearchParams(location.search).has('groom'))await install(file,json,bodies.GR.group)
 function dispose(){
    const all=new Set([white,normals,edge,dark,plain])
    for(const b of [...Object.values(bodies),...Object.values(old.models)]){
      b.scene.traverse(o=>{
        if(o.geometry)all.add(o.geometry)
        if(o.material)all.add(o.material)
        if(o.userData.flat)all.add(o.userData.flat)
      })
      if(b.geo)all.add(b.geo)
    }
    for(const v of all){
      if(v.isMaterial)for(const m of Object.values(v))if(m?.isTexture)all.add(m)
      v.dispose()
    }
    render.dispose()
 }
 return {render,bodies,draw,frame,target,base,dispose}
}
