import * as T from 'three'
// 原创条带纹理。几何提供大曲率，纹理控制毛尖长度、根部覆盖和相邻发丝的断续。
function paint(){
 const c=document.createElement('canvas');c.width=2048;c.height=1024
 const d=c.getContext('2d')
 let seed=40551
 const r=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
 const jitter=a=>(r()*2-1)*a
 for(let col=0;col<16;col++){
   const dense=col<5,fine=col>=9
   const count=col===15?8:dense?332:fine?55:114
   d.save();d.beginPath();d.rect(col*128+2,0,124,1024);d.clip()
   for(let i=0;i<count;i++){
    const x=jitter(1),a=r()*6.28,off=jitter(14),s=col*128+64
    const light=~~(96+158*r()),length=1.022-r()*(dense?.294:.22)-.166*x*x
    const color='rgb('+light+','+light+','+light+')'
    const fade=d.createLinearGradient(0,0,0,length*1024)
    fade.addColorStop(0,color);fade.addColorStop(.72,color);fade.addColorStop(1,'rgba('+light+','+light+','+light+',0)')
    d.strokeStyle=fade;d.lineWidth=(dense?1.66:fine?1.24:1.42)*(.6+.86*r())
    d.beginPath()
    for(let k=0;k<=46;k++){
      const t=k/46,z=s+x*(49-12*t)+off*t+Math.sin(t*5+a)*4+Math.sin(t*19+a)*t*1.1
      if(k)d.lineTo(z,length*t*1024);else d.moveTo(z,0)
    }
    d.stroke()
   }
   d.restore()
 }
 const map=new T.CanvasTexture(c)
 map.colorSpace=T.NoColorSpace;map.anisotropy=4
 return map
}
export async function install(load,json,group){
 const cfg=await json('gr/hair.json')
 const data=await (await load('gr/hair.bin')).arrayBuffer()
 let offset=0
 const geo=new T.BufferGeometry()
 for(const [k,n] of Object.entries(cfg.fields)){
  const a=k==='index'?new Uint32Array(data,offset,n):new Float32Array(data,offset,n)
  if(k==='index')geo.setIndex(new T.BufferAttribute(a,1))
  else geo.setAttribute(k,new T.BufferAttribute(a,k==='uv'?2:k==='tangent'?4:3))
  offset+=a.byteLength
 }
 const map=paint()
 const m=new T.MeshPhysicalMaterial({map,alphaTest:.19,alphaToCoverage:true,vertexColors:true,roughness:.475,specularIntensity:.66,anisotropy:.63,anisotropyRotation:Math.PI/2,side:T.DoubleSide})
 // 发丝的条状高光沿发梢切线变化，用深度写入和采样覆盖处理交错边缘。
 m.onBeforeCompile=s=>{
   s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>', `#if NUM_DIR_LIGHTS > 0
   vec3 halfway=normalize(geometryViewDir + directionalLights[0].direction);
   float q=dot(halfway, normalize(vBitangent))+.13;
   float strand=pow(clamp(1.-q*q,0.,1.),21.)*max(.0,dot(normal,halfway));
   outgoingLight+=strand*diffuseColor.rgb*vec3(1.07,1.11,1.19)*directionalLights[0].color;
   outgoingLight=max(outgoingLight,.29*diffuseColor.rgb);
   #endif
   #include <opaque_fragment>`)
 }
 const hair=new T.Mesh(geo,m);hair.name='GR.Hair';group.add(hair)
 const guides=await json('gr/guide.json'),P=[],C=[]
 for(const [i,g] of guides.entries()){
   const path=new T.CatmullRomCurve3(g.points.map(([x,y,z])=>new T.Vector3(x*.001,1.733+y*.001,z*.001)))
   const c=new T.Color().setHSL((i*.423)%1,.68,.68)
   const samples=path.getPoints(27)
   for(let j=1;j<samples.length;j++){P.push(...samples[j-1].toArray(),...samples[j].toArray());C.push(...c.toArray(),...c.toArray())}
 }
 const gg=new T.BufferGeometry()
 gg.setAttribute('position',new T.Float32BufferAttribute(P,3));gg.setAttribute('color',new T.Float32BufferAttribute(C,3))
 const lines=new T.LineSegments(gg,new T.LineBasicMaterial({vertexColors:true}));group.add(lines)
 group.userData.atlas=map
 group.userData.hair=(s,seen)=>{
    const inspect=s.style==='头皮与发束'
    hair.visible=s.hair&&s.design!=='旧版'
    lines.visible=inspect&&hair.visible
    geo.setDrawRange(0,inspect?cfg.cap*3:Infinity)
    seen(hair,m,s)
 }
}
