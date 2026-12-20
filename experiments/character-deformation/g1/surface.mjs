// 按需读取用户在本机通过编辑器导出的 GLB。保留 UV 拆点，法线从焊接拓扑回填。
import * as T from 'three'
const sources=new Map()
async function loadSource(id,base){
 const meta=await fetch(base+id+'.surface.json').then(r=>r.json())
 const file=new URL(meta.source,new URL(base,location.origin))
 let full
 async function get([start,size,mode],color=true){
   let buf
   if(full)buf=full.slice(start,start+size)
   else{
    const r=await fetch(file,{cache:'no-store',headers:{Range:'bytes='+start+'-'+(start+size-1)}})
    if(!r.ok)throw Error('缺少本地官方绑定 '+id)
    buf=await r.arrayBuffer()
    if(r.status===200){full=buf;buf=buf.slice(start,start+size)}
   }
   if(buf.byteLength!==size)throw Error(id+' 绑定分段长度错误 '+start)
   if(mode)return new ({5126:Float32Array,5123:Uint16Array,5125:Uint32Array}[mode])(buf)
   const tex=new T.Texture(await createImageBitmap(new Blob([buf],{type:'image/png'}),{colorSpaceConversion:'none'}))
   tex.flipY=false;tex.colorSpace=color?T.SRGBColorSpace:T.NoColorSpace;tex.needsUpdate=true;return tex
 }
 const imap=new Uint16Array(await fetch(base+id+'.uv.bin').then(r=>r.arrayBuffer()))
 const all=await Promise.all(meta.textures.map((t,i)=>get(t,i<3)))
 const skin=new Float32Array(await fetch(base+id+'.skin.bin',{cache:'no-store'}).then(r=>r.arrayBuffer()))
 const parts=await Promise.all(meta.parts.map(async part=>{
    const g=new T.BufferGeometry()
    await Promise.all(Object.keys(part).map(async key=>{
     const a=await get(part[key])
     if(key==='indices')g.setIndex(new T.BufferAttribute(a,1))
     else g.setAttribute(({POSITION:'position',NORMAL:'normal',COLOR_0:'color',TEXCOORD_0:'uv'})[key],new T.BufferAttribute(a,Number(part[key][3].slice(-1))))
    }))
    return g
 }))
 return {imap,all,parts,skin}
}
export async function nativeSurface(id,base,mesh){
 const key=base+id
 if(!sources.has(key))sources.set(key,loadSource(id,base))
 const {imap,all,parts,skin}=await sources.get(key)
 // 原生与精修共用只读纹理和 UV，位移、法线及转眼中心分别处理。
 const origin=mesh.geometry,display=parts[0].clone()
 mesh.geometry=display
 Object.assign(mesh.material,{map:all[0],roughnessMap:all[3],normalMap:all[4],roughness:1,needsUpdate:true})
 mesh.material.normalScale.setScalar(.5)
 const region=new Float32Array(imap.length*4)
 for(let i=0;i<imap.length;i++)region.set(skin.subarray(imap[i]*4,imap[i]*4+4),i*4)
 display.setAttribute('region',new T.BufferAttribute(region,4))
 function copy(k){
   const raw=origin.getAttribute(k).array
   if(!display.hasAttribute(k))display.setAttribute(k,new T.BufferAttribute(new Float32Array(imap.length*3),3))
   const dst=display.getAttribute(k)
   for(let i=0;i<imap.length;i++){
     const j=imap[i]*3
     dst.array[i*3]=raw[j];dst.array[i*3+1]=raw[j+1];dst.array[i*3+2]=raw[j+2]
   }
   dst.needsUpdate=true
 }
 copy('color');copy('basis')
 const eyes=[],detail=[]
 const group=new T.Group(),white=new T.MeshStandardMaterial({color:0xcfcac1,roughness:.75})
 for(let i=1;i<=4;i++){
   const mat=i<3?new T.MeshStandardMaterial({map:all[i],roughness:.35,color:0xfffcfb}):
     new T.MeshStandardMaterial({color:i===3?0x412e2a:0x4b3837,roughness:.8,side:T.DoubleSide,vertexColors:true,transparent:true,opacity:i===3?.91:.58})
   const geometry=i<3?parts[i].clone():parts[i]
   geometry.computeBoundingBox()
   const o=new T.Mesh(geometry,mat)
   if(i<3){
    const center=geometry.boundingBox.getCenter(new T.Vector3())
    geometry.translate(-center.x,-center.y,-center.z)
    mat.onBeforeCompile=s=>{
      s.vertexShader='varying vec3 eyePoint;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\neyePoint=position;')
      s.fragmentShader='varying vec3 eyePoint;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
        float spot=1.-smoothstep(.00028,.00089,length(eyePoint.xy-vec2(-.0024,.0015)));
        outgoingLight+=vec3(.86)*spot;
        #include <opaque_fragment>`)
    }
    o.position.copy(center)
    eyes.push([o,mat])
   }else detail.push(o)
   group.add(o)
 }
 function update(s){
  for(const [o,mat] of eyes){
   o.material=s.clay?white:mat
   o.rotation.x=s.pose==='read'?.18:-.075
  }
  for(const o of detail)o.visible=!s.clay
 }
 return {group,update,copy:()=>{copy('position');copy('normal')}}
}
