import * as T from 'three'
import {nativeSurface} from './surface.mjs'
import {accessories} from './portrait.mjs'
const V=(...p)=>new T.Vector3(...p),rad=T.MathUtils.degToRad
const color=s=>new T.Color(s)
// 基于网格自身的凹度近似局部环境遮蔽，白模跳过此层。
function tint(p,j,geo){
 const n=geo.attributes.normal.array,ix=geo.index.array
 const sums=new Float32Array(p.length),mask=new Float32Array(p.length/3)
 for(let i=0;i<ix.length;i++){
  const a=ix[i],b=ix[i%3===2?i-2:i+1]
  const dx=p[b*3]-p[a*3],dy=p[b*3+1]-p[a*3+1],dz=p[b*3+2]-p[a*3+2]
  const len=Math.max(.00001,Math.hypot(dx,dy,dz))
  sums[a*3]+=(dx*n[a*3]+dy*n[a*3+1]+dz*n[a*3+2])/len
  sums[a*3+1]++
 }
 for(let i=0;i<mask.length;i++)mask[i]=Math.min(.49,Math.max(0,sums[i*3]/Math.max(1,sums[i*3+1])-.012)*0.71)

 const c=new Float32Array(p.length),left=j[4050*3+1],lip=j[6135*3+1],tip=j[2970*3+2]
 const base=color('#ddb197'),rouge=color('#be776d'),mouth=color('#a65851'),shadow=color('#87564a')
 const exp=(x)=>Math.exp(-x*x)
 for(let i=0;i<p.length;i+=3){
  const x=Math.abs(p[i]),y=p[i+1],z=p[i+2]
  const a=base.clone()
  if(y>1.59){
   if(z>.06){
    const d=y-lip-.002-.001*exp((x-.007)/.004)
    a.lerp(rouge,.25*exp((x-.044)/.026)*exp((y-left+.035)/.021))
    a.lerp(shadow,.24*exp((x-.033)/.025)*exp((y-left+.002)/.012))
    a.lerp(mouth,.84*exp((x/.026)**3)*exp((d/(.009-.002*Math.min(1,x/.024)))**2)*T.MathUtils.smoothstep(z,.084,tip-.012))
    a.lerp(shadow,.89*exp((x-.010)/.0049)*exp((y-lip-.027)/.0045)*T.MathUtils.smoothstep(z,.088,.102))
   }
  }else{
   if(z>.075&&y>1.3&&y<1.43){
    let u=exp((x-.101)/.012)*exp((y-1.385)/.009)
    a.lerp(mouth,.72*u)
   }
   if(y<.12||Math.abs(y-.534)<.07||x>.41)a.lerp(rouge,.11)
  }
  if(y>1.63&&z>.09){
   a.multiplyScalar(1-.84*exp((x-.0107)/.0047)*exp((y-lip-.026)/.0047)*T.MathUtils.smoothstep(z,.096,.105))
   a.multiplyScalar(1-.18*exp((y-left-.008)/.012)*exp((x-.032)/.023))
  }
  a.multiplyScalar(1-mask[i/3]*(y>1.65&&x>.07?.31:1));a.toArray(c,i)
 }
 return c
}
function surface(wrap){
 const mat=new T.MeshStandardMaterial({color:0xffffff,roughness:.78,vertexColors:true,side:T.DoubleSide})
 const state={value:0},flat={value:0}
 mat.onBeforeCompile=shader=>{
   shader.uniforms.clay=state
   shader.uniforms.unlit=flat
   // 漫反射作低成本的分色包裹，镜面反射仍按几何法线和粗糙度计算。
   const lighting=T.ShaderChunk.lights_physical_pars_fragment.replace(
    'reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseContribution );',
    `vec3 spread=vec3(.21,.115,.075)*(1.-clay)*(1.-skin.a);
     vec3 incident=max(vec3(0.),dot(geometryNormal,directLight.direction)+spread)/((1.+spread)*(1.+spread));
     reflectedLight.directDiffuse+=incident*directLight.color*BRDF_Lambert(material.diffuseContribution);`)
   shader.fragmentShader=shader.fragmentShader.replace('#include <lights_physical_pars_fragment>',lighting)
     .replace('#include <normal_fragment_maps>',`vec3 beforeNormal=normal;
     #include <normal_fragment_maps>
     normal=normalize(mix(beforeNormal,normal,detailMask*(1.-clay)));`)
     .replace('#include <opaque_fragment>',`outgoingLight=mix(outgoingLight,diffuseColor.rgb,unlit);
     #include <opaque_fragment>`)
     .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
     roughnessFactor=mix(mix(.67,clamp(roughnessFactor+.07,.51,.81),detailMask),.39,skin.a);
     roughnessFactor=mix(roughnessFactor,.81,clay);`)
   shader.vertexShader='attribute vec4 region; varying vec4 skin; attribute vec3 basis; varying vec3 original;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n original=basis;skin=region;')
   shader.fragmentShader='varying vec4 skin; varying vec3 original; uniform float clay; uniform float unlit;\n'+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
     float detailMask=0.;
     #ifdef USE_MAP
       float front=smoothstep(1.61,1.675,original.y)*smoothstep(.058,.093,original.z);
       float ear=smoothstep(.059,.075,abs(original.x))*smoothstep(1.652,1.68,original.y);
       vec3 albedo=sampledDiffuseColor.rgb*vec3(1.03,1.12,1.31);
       float hand=smoothstep(.445,.491,abs(original.x))*(1.-smoothstep(1.056,1.097,original.y));
       detailMask=max(front,hand);
       diffuseColor.rgb=mix(skin.rgb,albedo,detailMask*(.23+.32*front)*(1.-ear)*(1.-skin.a));
       float plate=(1.-smoothstep(.417,.523,texture2D(roughnessMap,vRoughnessMapUv).g))*hand;
       vec3 nail=vec3(.766,.390,.338)+max(skin.rgb-vec3(.766,.390,.338),vec3(.0));
       diffuseColor.rgb=mix(diffuseColor.rgb,nail,.88*plate);
       diffuseColor.rgb*=mix(vec3(1.),clamp(vColor.rgb/vec3(.723,.440,.31),.65,1.05),.19*(1.-ear)*(1.-unlit));
     #endif
     diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.685,.672,.655),clay);
     float waist=1.068+.013*smoothstep(.03,.145,abs(original.x))-.05*original.z;
     float hem=.816-.045*abs(original.x);
     if(abs(original.x)<.241 && original.y<waist-${wrap?'.019':'0.'} && original.y>hem+${wrap?'.026':'0.'}){
      float band=step(waist-.033,original.y)+step(original.y,hem+.005);
      float seam=1.-smoothstep(.00045,.0015,abs(abs(original.x)-.14+.32*original.z));
      diffuseColor.rgb=vec3(.055,.058,.071)*(1.-.19*band-.105*seam);
     }`)
 }
 mat.customProgramCacheKey=()=>wrap?"wrap":"study"
 mat.userData={state,flat}
 return mat
}
const dataUrl='/experiments/character-deformation/views/g1/'
async function bin(path){const r=await fetch(dataUrl+path,{cache:'no-store'});if(!r.ok)throw Error(path+' '+r.status);return r.arrayBuffer()}
function lamp(scene,x,y,z,power,tone){
 const l=new T.DirectionalLight(tone,power);l.position.set(x,y,z);scene.add(l)
}
async function model(id,indices){
 const [meta,bytes]=await Promise.all([fetch(dataUrl+id+'.json',{cache:'no-store'}).then(r=>r.json()),bin(id+'.bin')])
 const scene=new T.Scene(),geo=new T.BufferGeometry(),mat=surface(['F','G1','Trial'].includes(id)),mesh=new T.Mesh(geo,mat)
 const len=meta.len,all=new Float32Array(bytes),rest=all.subarray(0,len)
 const attr=(k,a)=>geo.setAttribute(k,new T.BufferAttribute(a,3))
 attr('basis',rest);attr('position',rest.slice());geo.setIndex(indices)
 geo.computeVertexNormals();attr('color',tint(rest,rest,geo));geo.setAttribute('region',new T.BufferAttribute(new Float32Array(len/3*4),4));mesh.frustumCulled=false;scene.add(mesh)
 const wire=new T.Mesh(geo,new T.MeshBasicMaterial({color:0x152e35,wireframe:true,transparent:true,opacity:.35}))
 wire.frustumCulled=false;scene.add(wire)
 let kit
 if(['F','G1','Trial'].includes(id)){
  const data=await bin(id+'.kit.bin'),[nv,nf]=new Uint32Array(data,0,2)
  const g=new T.BufferGeometry()
  g.setIndex(new T.BufferAttribute(new Uint32Array(data,8,nf*3),1))
  g.setAttribute('color',new T.BufferAttribute(new Float32Array(data,8+nf*12,nv*3),3))
  g.setAttribute('position',new T.BufferAttribute(new Float32Array(nv*3),3))
  const material=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.89})
  const garment=new T.Mesh(g,material)
  garment.frustumCulled=false;scene.add(garment)
  const pos=new Float32Array(data,8+12*(nf+nv))
  kit=i=>{g.attributes.position.array.set(pos.subarray(i*nv*3,(i+1)*nv*3));g.attributes.position.needsUpdate=true;g.computeVertexNormals()}
 }
 const style=await accessories(meta,mesh,id)
 scene.add(style)
 const native=['F','G1','Trial'].includes(id)?await nativeSurface(id==='Trial'?'G1':id,dataUrl,mesh):null
 if(native)style.add(native.group)
 scene.add(new T.HemisphereLight(0xf5f7ff,0xe2dbdb,1.39))
 lamp(scene,-3,5,3.3,2.18,0xfffaf5);lamp(scene,3.2,1,2,.55,0xe1eeff)
 lamp(scene,1,2,-4,1.56,0xf9f5f2)
 const lines=new T.LineSegments(new T.BufferGeometry(),new T.LineBasicMaterial({color:0x0a535a,transparent:true,opacity:.88,depthTest:false}))
 lines.renderOrder=3;lines.frustumCulled=false;scene.add(lines)
 const canvas=document.createElement('canvas');canvas.width=canvas.height=96
 const ctx=canvas.getContext('2d'),gradient=ctx.createRadialGradient(48,48,0,48,48,48)
 gradient.addColorStop(0,'#3d3236aa');gradient.addColorStop(.56,'#44394050');gradient.addColorStop(1,'#44394000')
 ctx.fillStyle=gradient;ctx.fillRect(0,0,96,96)
 const shadow=new T.MeshBasicMaterial({map:new T.CanvasTexture(canvas),transparent:true,depthWrite:false})
 const feet=[1,-1].map(()=>{const a=new T.Mesh(new T.PlaneGeometry(.247,.445),shadow);a.rotation.x=-Math.PI/2;scene.add(a);return a})
 const seat=new T.Mesh(new T.BoxGeometry(.485,.029,.43),new T.MeshStandardMaterial({color:0x69767a,roughness:.72}))
 scene.add(seat)
 let current=''
 const show=s=>{
   const key=meta.poses[s.pose]?s.pose:'study',p=meta.poses[key]
   if(current!==key){
    current=key;kit?.(p.i)
    const array=geo.attributes.position.array
    array.set(all.subarray(p.i*len,(p.i+1)*len));geo.attributes.position.needsUpdate=true;geo.computeVertexNormals();native?.copy()
    const i=meta.names.indexOf('head')*12
    style.matrixAutoUpdate=false;style.matrix.identity()
    if(p.m.length)style.matrix.set(...p.m.slice(i,i+12),0,0,0,1)
    style.matrixWorldNeedsUpdate=true
    const xyz=[]
    meta.names.forEach((k,i)=>{
      if(/^(pelvis|root|spine_0|neck|head|clavicle_[lr]$|upperarm_[lr]$|lowerarm_[lr]$|hand_[lr]$|thigh_[lr]$|calf_[lr]$|foot_[lr]$|ball_[lr]$|(?:thumb|index|middle|pinky|ring)_0)/.test(k)){
       const parent=meta.names[meta.parents[i]]
       if(parent&&parent!=='root')xyz.push(...p.j[parent],...p.j[k])
      }
    })
    lines.geometry.dispose();lines.geometry=new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(xyz,3))
    feet.forEach((f,i)=>{const a=p.j[i?'foot_r':'foot_l'];f.position.set(a[0],-.0005,a[2]+.049)})
    let bottom=1
    if(key==='sit')for(let i=0;i<len;i+=3)if(rest[i+1]>.82&&rest[i+1]<1.06&&Math.abs(rest[i])<.2&&array[i+2]<.135)bottom=Math.min(bottom,array[i+1])
    seat.position.set(0,bottom-.014,.055)
    p.seatHeight=bottom
   }
   seat.visible=key==='sit'&&s.seat!==false
   lines.visible=!!s.bones;wire.visible=!!s.wire
   mat.userData.state.value=s.clay===true?1:0;mat.userData.flat.value=s.clay==='flat'?1:0
   style.userData.update(s);native?.update({...s,clay:s.clay===true})
   return p
 }
 return {scene,show,meta,mesh,style}
}
export async function createStudio(){
 const idx=new Uint32Array(await bin('faces.bin'))
 const indices=new T.BufferAttribute(idx,1),models={}
 const ensure=async id=>models[id]??(models[id]=await model(id,indices))
 await Promise.all(['F','G1'].map(ensure))
 const render=new T.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true})
 render.setClearColor(0,0);render.autoClear=false
 const orbit=new T.OrthographicCamera(-1,1,1,-1,.001,20),perspective=new T.PerspectiveCamera(26,1,.001,20)
 const camera=s=>s.perspective?perspective:orbit
 function frame(s,w,h){
   const pose=models.G1.show(s),j=pose.j,sit=s.pose==='sit',head=V(...j.head),hand=V(...j.hand_l)
   const target=V(0,sit?.69:.935,sit?.24:0),part=s.part
   let size=sit?1.52:2
   const aim=(v,height)=>{target.copy(v);size=height}
   if(part==='head')aim(head.add(V(0,.062,.014)),.334)
   if(s.refHair&&s.mode==='ref'&&part==='head'&&!s.span){
     target.set(0,s.tilt===86?1.736:1.684,s.pose==='read'?.041:.002)
     size=(s.tilt===86?.364:.441)*Math.max(1,h/w)
   }
   if(part==='chest')aim(V(0,j.upperarm_l[1]-.06,j.upperarm_l[2]+.027),.604)
   if(part==='bust')aim(head.add(V(0,-.141,.016)),.736)
   if(part==='waist')aim(V(0,j.thigh_l[1]-.043,j.thigh_l[2]),.57)
   if(part==='knee')aim(V(0,j.calf_l[1]+.062,j.calf_l[2]),.59)
   if(part==='foot')aim(V(0,.126,j.foot_l[2]+.052),.344)
   if(part==='calf')aim(V(0,.291,j.foot_l[2]+.043),.633)
   if(part==='arm')aim(V(...j.lowerarm_r).lerp(V(...j.upperarm_r),.08),.548)
   if(part==='hand')aim(hand.lerp(V(...j.middle_03_l),.48),.266)
   if(part==='thumb')aim(V(...j.thumb_01_l).lerp(V(...j.middle_01_l),.32),.166)
   if(s.center)target.fromArray(s.center)
   if(s.span)size=s.span
   if(!s.span)size=Math.max(size,({body:s.pose==='bind'?1.41:s.pose==='lateral'?1.53:.918,chest:.724,head:.274,arm:.39,waist:.463,bust:.65,calf:.4,foot:.412,knee:.46,hand:.174,thumb:.126}[part]??.8)*h/w)
   const cam=camera(s),dist=s.perspective?size/(2*Math.tan(rad(cam.fov)/2)):3
   cam.zoom=1;cam.position.copy(target).add(V().setFromSphericalCoords(dist,rad(90-(s.tilt??0)),rad(s.angle??0)))
   cam.lookAt(target);cam.top=size/2;cam.bottom=-size/2;cam.updateProjectionMatrix()
   return target
 }
 function draw(s,w,h){
   const cam=camera(s),ids=s.ids
   const ww=w/ids.length
   if(render.domElement.width!==w||render.domElement.height!==h)render.setSize(w,h,false)
   cam.aspect=ww/h
   if(!s.perspective){cam.left=-cam.top*cam.aspect;cam.right=-cam.left}
   cam.updateProjectionMatrix();render.setScissorTest(false);render.clear();render.setScissorTest(true)
   for(const [i,id] of ids.entries()){
     const model=models[id];model.show(s)
     render.setViewport(i*ww,0,ww,h);render.setScissor(i*ww,0,ww,h);render.render(model.scene,cam)
   }
 }
 return {camera,frame,draw,render,ensure,models}
}
