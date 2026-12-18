"""只在独立的浏览器诊断轮中记录 WebGL 分配与 GPU 时间，不改变正式包。"""

import json

from cabin_bench import browser, out, page, sync_playwright

instrument = """(()=>{
 const proto=WebGL2RenderingContext.prototype,alloc=new Map(),bindings=new Map()
 let unit=0
 const patch=(key,fn)=>{
   const orig=proto[key]
   proto[key]=function(...args){const result=orig.apply(this,args);fn.apply(this,args);return result}
 }
 const target=t=>unit+':'+(t>=34069&&t<=34074?34067:t)
 const formats={6408:4,6407:3,6403:1,32856:4,35907:4,34842:8,34836:16,33321:1,33323:2,33325:2,33327:4,33189:2,33190:4,36012:4,35056:4,32849:3}
 const save=(id,kind,fmt,w,h,l=1,n=1)=>{
    l=Math.floor(l)
    let pixels=0
    for(let i=0;i<l;i++)pixels+=Math.max(1,w>>i)*Math.max(1,h>>i)
    if(id)alloc.set(id,{kind,fmt,w,h,l,n,bytes:pixels*n*(formats[fmt]||4)})
 }
 for(const type of ['Buffer','Texture','Renderbuffer'])patch('delete'+type,id=>alloc.delete(id))
 patch('bindBuffer',(t,id)=>bindings.set(t,id))
 patch('bufferData',(t,data,usage,offset,length)=>{
   const bytes=typeof data==='number'?data:length?length*data.BYTES_PER_ELEMENT:data.byteLength
   alloc.set(bindings.get(t),{kind:t===34963?'index':'vertex',bytes})
 })
 patch('activeTexture',t=>unit=t-33984)
 patch('bindTexture',(t,id)=>bindings.set(target(t),id))
 patch('texStorage2D',(t,l,f,w,h)=>save(bindings.get(target(t)),'texture',f,w,h,l,t===34067?6:1))
 patch('texImage2D',(t,l,f,w,h,source)=>{if(!l)save(bindings.get(target(t)),'texture',f,source?.width||w,source?.height||h,1,t>=34069&&t<=34074?6:1)})
 patch('bindRenderbuffer',(t,id)=>bindings.set(t,id))
 patch('renderbufferStorage',(t,f,w,h)=>save(bindings.get(t),'renderbuffer',f,w,h))
 patch('renderbufferStorageMultisample',(t,n,f,w,h)=>save(bindings.get(t),'renderbuffer',f,w,h,1,Math.max(1,n)))
 window.inventory=()=>{
   const {scene,r}=cabin.inspect(),g=r.getContext(),buffers=new Set(),textures=new Map(),geos=new Set(),materials=new Set()
   const cpu={vertex:0,index:0,instance:0}
   const buffer=(a,k)=>{if(a){const arr=a.data?.array||a.array;if(arr&&!buffers.has(arr)){buffers.add(arr);cpu[k]+=arr.byteLength}}}
   const tex=t=>{if(!t?.isTexture||textures.has(t)||t.isRenderTargetTexture)return
     const im=t.image,gl=alloc.get(r.properties.get(t).__webglTexture)
     textures.set(t,{name:t.name||im?.tagName||t.type,w:im?.width,h:im?.height,mips:t.generateMipmaps,allocated:gl?.bytes||0})
     if(gl)gl.name=t.name||im?.tagName
   }
   const {arm,grip}=cabin.watch.inspect()
   for(const root of [scene,arm.root,grip.held])root.traverse(o=>{
     if(!o.geometry)return
     geos.add(o.geometry)
     for(const a of Object.values(o.geometry.attributes))buffer(a,'vertex')
     buffer(o.geometry.index,'index')
     buffer(o.instanceMatrix,'instance');buffer(o.instanceColor,'instance')
     for(const m of [o.material].flat()){
       if(!m||materials.has(m))continue
       materials.add(m)
       for(const t of Object.values(m))tex(t)
       for(const u of Object.values(m.uniforms||r.properties.get(m)?.uniforms||{}))tex(u.value)
     }
   })
   for(const t of cabin.watch.paperMaps)tex(t)
   return {metrics:cabin.metrics(),cpu,geometries:geos.size,materials:materials.size,textures:[...textures.values()],allocations:[...alloc.values()],flags:g.getContextAttributes(),samples:g.getParameter(g.SAMPLES),timers:window.gpuReport?.()}
 }
})()"""
# 只在开发版单次采样修改返回源，分割嵌套阶段以免重复统计同一 GPU 区间。
timer = """
const ext=gl.getExtension('EXT_disjoint_timer_query_webgl2')
const stack=[],queries=[]
const resume=()=>{
  if(!stack.length)return
  const q=gl.createQuery()
  gl.beginQuery(ext.TIME_ELAPSED_EXT,q)
  queries.push([stack.at(-1),q])
}
const split=()=>{
  if(stack.length)gl.endQuery(ext.TIME_ELAPSED_EXT)
}
window.section=name=>{
  if(!ext||!['main','probe','pmrem','post','water','shadow'].includes(name))return ()=>{}
  split();stack.push(name);resume()
  return ()=>{split();stack.pop();resume()}
}
window.gpuReport=()=>({
  supported:!!ext,disjoint:ext&&gl.getParameter(ext.GPU_DISJOINT_EXT),
  values:queries.map(([k,q])=>[k,gl.getQueryParameter(q,gl.QUERY_RESULT_AVAILABLE)?gl.getQueryParameter(q,gl.QUERY_RESULT)/1e6:null])
})
const shadowRender=r.shadowMap.render
r.shadowMap.render=function(...args){
  if(!r.shadowMap.needsUpdate||queries.length>14)return shadowRender.apply(this,args)
  const close=section('shadow')
  try{return shadowRender.apply(this,args)}finally{close()}
}
"""


def hook(route):
    response = route.fetch()
    code = response.text().replace(
        "const gl = r.getContext();", "const gl = r.getContext();" + timer
    )
    code = code.replace(
        "spans.push([name, t, now()]);", "close();spans.push([name, t, now()]);"
    )
    code = code.replace(
        "export function begin(name) {",
        "export function begin(name) { const close=window.section?.(name)||noop;",
    )
    route.fulfill(response=response, body=code)


with sync_playwright() as pw:
    b = browser(pw, "mx")
    for port in [5295, 5293]:
        for q in ["high", "low"] if port == 5295 else ["high"]:
            p = page(b)
            if port == 5293:
                p.route("**/src/startup/trace.ts*", hook)
            p.add_init_script(instrument)
            p.goto(f"http://127.0.0.1:{port}/?profile&q={q}")
            p.wait_for_function("window.cabin?.metrics().full", timeout=90000)
            p.wait_for_timeout(2000)
            data = p.evaluate("inventory()")
            data.update(errors=p.errors, trace=p.evaluate("startup.report()"))
            if port == 5295:
                p.evaluate("cabin.view(7)")
                p.wait_for_timeout(1500)
                data["yard"] = p.evaluate("inventory()")
            (out / f"gpu-{port}-{q}.json").write_text(json.dumps(data), encoding="utf8")
            print(
                q,
                port,
                data["cpu"],
                sum(a["bytes"] for a in data["allocations"]) / 2**20,
                data.get("timers", ""),
                flush=True,
            )
            assert not p.errors, p.errors
            p.close()
    b.close()
